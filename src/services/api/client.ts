import { getApiOrigin } from '../settings.js'
import { translate, type TranslationMessage } from '../../i18n/index.js'
import { resizeUploadImage } from '../../utils/resizeUploadImage.js'
import { readMessageEvent } from './parseEvent.js'
import { readServerSentEvents } from './sse.js'
import type { ApiErrorBody, CreateMessageRequest, MessageStreamEvent } from './types.js'

/**
 * 接口基址在设置里配置（含版本前缀），默认 https://api.deepseek.com/anthropic/v1。
 * 请求发起时读取，改设置后无需刷新页面。
 */
const apiOrigin = (): string => getApiOrigin()
/** 兼容写法：部分调用方仍按 `${API_ORIGIN}/files` 拼接 */
export const API_ORIGIN = apiOrigin

/** 图片内联进请求，不经过任何文件上传接口；体积上限按 base64 后估算 */
const INLINE_IMAGE_MAX_BYTES = 12 * 1024 * 1024


export type ApiErrorKind =
  /** 非 2xx 响应 */
  | 'http'
  /** 流中返回的错误帧（如等待生成超时），随后连接关闭 */
  | 'stream'
  /** 请求没有到达服务端（断网、跨域被拦截等） */
  | 'network'
  /** 流在 message_stop 之前结束 */
  | 'interrupted'
  /** 响应不符合协议（如非 SSE 响应） */
  | 'protocol'

export class ApiError extends Error {
  readonly localMessage?: TranslationMessage

  constructor(
    readonly kind: ApiErrorKind,
    message: string | TranslationMessage,
    readonly status?: number
  ) {
    super(typeof message === 'string' ? message : translate(message.key, message.params))
    this.name = 'ApiError'
    this.localMessage = typeof message === 'string' ? undefined : message
  }
}

const isErrorBody = (value: unknown): value is ApiErrorBody =>
  typeof value === 'object' &&
  value !== null &&
  'error' in value &&
  typeof (value as ApiErrorBody).error?.message === 'string'

const readErrorResponse = async (
  response: Response,
  kind: 'http' | 'protocol' = 'http',
  fallback = response.statusText
): Promise<ApiError> => {
  const text = await response.text().catch(() => '')
  let message = text || fallback
  try {
    const body: unknown = JSON.parse(text)
    if (isErrorBody(body)) {
      message = body.error.message
    }
  } catch {
    // 非 JSON 响应体直接展示原文
  }
  return new ApiError(kind, message, response.status)
}

export const request = async (url: string, init: RequestInit): Promise<Response> => {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    if (init.signal?.aborted) {
      throw error
    }
    throw new ApiError('network', error instanceof Error ? error.message : String(error))
  }
  if (!response.ok) {
    throw await readErrorResponse(response)
  }
  return response
}

const anthropicHeaders = (apiKey: string): Record<string, string> => ({
  // DeepSeek 兼容接口的鉴权方式，也可使用 Authorization: Bearer。
  'x-api-key': apiKey,
})

/** 用 GET /models 校验 API Key（不产生费用）；基址需指向带版本前缀的端点 */
export const verifyApiKey = async (apiKey: string, signal?: AbortSignal): Promise<void> => {
  await request(`${apiOrigin()}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
    signal,
  })
}

/** GET /models 返回的模型列表，用于设置里选择模型 */
export const fetchModels = async (apiKey: string, signal?: AbortSignal): Promise<string[]> => {
  const response = await request(`${apiOrigin()}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
    signal,
  })
  const body: unknown = await response.json()
  const list = (body as { data?: unknown }).data
  if (!Array.isArray(list)) {
    return []
  }
  return list.flatMap((item) =>
    typeof item === 'object' && item !== null && typeof (item as { id?: unknown }).id === 'string'
      ? [(item as { id: string }).id]
      : []
  )
}

const base64FromBlob = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  // 分块拼接，避免大图一次性展开成超长字符串参数
  const chunks: string[] = []
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)))
  }
  return btoa(chunks.join(''))
}

/**
 * 附件不再经过服务端文件接口，直接转成 `data:` URL 内联进请求。
 * 返回值放在附件的 serverId 字段里，toFileBlocks 识别到 `data:` 前缀时改用 base64 图片块。
 */
export const uploadFile = async (
  _apiKey: string,
  file: File,
  _purpose: unknown,
  signal?: AbortSignal
): Promise<{ id: string }> => {
  if (!file.type.startsWith('image/')) {
    throw new ApiError('network', translate('uploadImageOnly'))
  }
  const image = await resizeUploadImage(file, signal)
  if (image.size > INLINE_IMAGE_MAX_BYTES) {
    throw new ApiError('network', translate('uploadImageTooLarge'))
  }
  const data = await base64FromBlob(image)
  if (signal?.aborted) {
    throw new Error('aborted')
  }
  return { id: `data:${image.type || 'image/png'};base64,${data}` }
}

/**
 * POST {apiOrigin}/messages（stream: true），逐个产出流式事件，收到 message_stop 时结束。
 * ping、保活注释与无法解析的内容不产出；中止请求时抛出 signal 的 AbortError。
 */
export async function* streamMessage(
  apiKey: string,
  body: CreateMessageRequest,
  signal: AbortSignal
): AsyncGenerator<MessageStreamEvent> {
  const response = await request(`${apiOrigin()}/messages`, {
    method: 'POST',
    headers: {
      ...anthropicHeaders(apiKey),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  })
  const contentType = response.headers.get('Content-Type') ?? ''
  if (!response.body || !contentType.includes('text/event-stream')) {
    throw await readErrorResponse(response, 'protocol', '')
  }
  for await (const { event: eventName, data } of readServerSentEvents(response.body, signal)) {
    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch {
      if (eventName !== 'error') {
        continue
      }
    }
    if (isErrorBody(payload)) {
      throw new ApiError('stream', payload.error.message)
    }
    if (eventName === 'error') {
      throw new ApiError('stream', data)
    }
    const event = readMessageEvent(payload)
    if (!event) {
      continue
    }
    yield event
    if (event.type === 'message_stop') {
      return
    }
  }
  // 服务端没有提供错误内容时保持为空，不推测断流原因。
  throw new ApiError('interrupted', '')
}
