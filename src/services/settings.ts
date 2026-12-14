import { create } from 'zustand'
import type { TtsVoice } from './api/speech.js'
import { normalizeLocation, type UserLocation } from './location.js'

export type Locale = 'zh-CN' | 'en-US'

/** 主题偏好；默认跟随系统 */
export type ThemePreference = 'light' | 'dark' | 'system'

/** 默认接口地址：DeepSeek 官方 Anthropic 兼容端点（基址含版本前缀，见 services/api/client.ts） */
export const DEFAULT_API_ORIGIN = 'https://api.deepseek.com/anthropic/v1'

/** 默认模型名；可在设置里改成任意上游支持的模型 */
export const DEFAULT_MODEL = 'deepseek-flash'

/** 默认最大输出 tokens；部分自建网关要求必填 */
export const DEFAULT_MAX_TOKENS = 8192

/** 本机设置，存 localStorage：API 地址、模型、API Key、语言、主题、位置、朗读音色、深度思考与智能搜索开关、侧边栏收起状态 */
type Settings = {
  apiOrigin: string
  model: string
  maxTokens: number
  apiKey: string | null
  locale: Locale
  themePreference: ThemePreference
  location: UserLocation | null
  ttsVoice: TtsVoice
  thinking: boolean
  search: boolean
  siderCollapsed: boolean
}

const KEYS = {
  apiOrigin: 'chat-demo:api-origin',
  model: 'chat-demo:model',
  maxTokens: 'chat-demo:max-tokens',
  apiKey: 'chat-demo:api-key',
  locale: 'chat-demo:locale',
  location: 'chat-demo:location',
  themePreference: 'chat-demo:theme-preference',
  ttsVoice: 'chat-demo:tts-voice',
  thinking: 'chat-demo:thinking',
  search: 'chat-demo:search',
  siderCollapsed: 'chat-demo:sider-collapsed',
} as const

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // 存储不可用时只在内存中生效
  }
}

/** 位置选择模式跟随浏览器语言，与应用内选择的界面语言无关。 */
export const isChineseBrowser = (): boolean =>
  (typeof navigator === 'undefined' ? 'zh' : navigator.language).toLowerCase().startsWith('zh')

const initialLocale = (): Locale => {
  const saved = read(KEYS.locale)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return isChineseBrowser() ? 'zh-CN' : 'en-US'
}

const initialLocation = (): UserLocation | null => {
  try {
    const location = normalizeLocation(JSON.parse(read(KEYS.location) ?? 'null'))
    if (!location) {
      return null
    }
    return isChineseBrowser()
      ? location.region === 'CN' && location.province
        ? location
        : null
      : { region: location.region }
  } catch {
    return null
  }
}

/** 未保存过时跟随系统 */
const initialThemePreference = (): ThemePreference => {
  const saved = read(KEYS.themePreference)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** 未保存过时使用服务端默认音色 stella（海星） */
const initialTtsVoice = (): TtsVoice => (read(KEYS.ttsVoice) === 'tide' ? 'tide' : 'stella')

/** 读取 max_tokens；非法值回落到默认值 */
const readMaxTokens = (value: string | null): number => {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_MAX_TOKENS
}

/** 去掉末尾斜杠，避免拼接出 //messages */
const normalizeOrigin = (value: string | null): string => {
  const origin = value?.trim().replace(/\/+$/, '') ?? ''
  return origin || DEFAULT_API_ORIGIN
}

export const useSettings = create<Settings>(() => ({
  apiOrigin: normalizeOrigin(read(KEYS.apiOrigin)),
  model: read(KEYS.model)?.trim() || DEFAULT_MODEL,
  maxTokens: readMaxTokens(read(KEYS.maxTokens)),
  apiKey: read(KEYS.apiKey),
  locale: initialLocale(),
  location: initialLocation(),
  themePreference: initialThemePreference(),
  ttsVoice: initialTtsVoice(),
  thinking: read(KEYS.thinking) === 'true',
  search: read(KEYS.search) === 'true',
  siderCollapsed: read(KEYS.siderCollapsed) === 'true',
}))

export const setLocale = (locale: Locale) => {
  write(KEYS.locale, locale)
  useSettings.setState({ locale })
}

export const setLocation = (value: UserLocation | null) => {
  const location = normalizeLocation(value)
  write(KEYS.location, location ? JSON.stringify(location) : null)
  useSettings.setState({ location })
}

export const setThemePreference = (themePreference: ThemePreference) => {
  write(KEYS.themePreference, themePreference)
  useSettings.setState({ themePreference })
}

export const setTtsVoice = (ttsVoice: TtsVoice) => {
  write(KEYS.ttsVoice, ttsVoice)
  useSettings.setState({ ttsVoice })
}

export const setApiKey = (apiKey: string | null) => {
  write(KEYS.apiKey, apiKey)
  useSettings.setState({ apiKey })
}

/** 读取当前生效的 API 基址（含版本前缀）；请求时调用，保证取到最新设置 */
export const getApiOrigin = (): string => {
  const origin = useSettings.getState().apiOrigin.trim().replace(/\/+$/, '')
  return origin || DEFAULT_API_ORIGIN
}

export const setApiOrigin = (apiOrigin: string) => {
  const value = apiOrigin.trim().replace(/\/+$/, '') || DEFAULT_API_ORIGIN
  write(KEYS.apiOrigin, value)
  useSettings.setState({ apiOrigin: value })
}

/** 读取当前生效的模型名；空值回落到默认模型 */
export const getModel = (): string => useSettings.getState().model.trim() || DEFAULT_MODEL

export const setModel = (model: string) => {
  const value = model.trim() || DEFAULT_MODEL
  write(KEYS.model, value)
  useSettings.setState({ model: value })
}

/** 读取当前生效的最大输出 tokens；0 表示不限制（不下发该字段） */
export const getMaxTokens = (): number => {
  const value = useSettings.getState().maxTokens
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_MAX_TOKENS
}

export const setMaxTokens = (maxTokens: number) => {
  const value = Number.isFinite(maxTokens) && maxTokens >= 0 ? Math.floor(maxTokens) : DEFAULT_MAX_TOKENS
  write(KEYS.maxTokens, String(value))
  useSettings.setState({ maxTokens: value })
}

export const setThinking = (thinking: boolean) => {
  write(KEYS.thinking, String(thinking))
  useSettings.setState({ thinking })
}

export const setSearch = (search: boolean) => {
  write(KEYS.search, String(search))
  useSettings.setState({ search })
}

export const setSiderCollapsed = (siderCollapsed: boolean) => {
  write(KEYS.siderCollapsed, String(siderCollapsed))
  useSettings.setState({ siderCollapsed })
}
