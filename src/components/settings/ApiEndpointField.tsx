import { useState } from 'react'
import { ApiError, fetchModels } from '../../services/api/client.js'
import {
  DEFAULT_MAX_TOKENS,
  getApiOrigin,
  setApiOrigin,
  setMaxTokens,
  setModel,
  useSettings,
} from '../../services/settings.js'
import { useTranslate } from '../../i18n/index.js'
import styles from './Settings.module.css'

/** 去掉末尾斜杠，并把误填的 /messages 尾缀去掉，得到基址 */
const normalizeEndpoint = (value: string) =>
  value
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/messages$/, '')

/**
 * 接口地址与模型：聊天请求按 `${origin}/messages` 拼接，因此这里填到版本前缀为止。
 * 输入框本地暂存，失焦或回车才写回设置，避免每敲一个字都触发全局重渲染。
 */
export const ApiEndpointField = () => {
  const t = useTranslate()
  const apiOrigin = useSettings((state) => state.apiOrigin)
  const model = useSettings((state) => state.model)
  const apiKey = useSettings((state) => state.apiKey)
  const [originDraft, setOriginDraft] = useState(apiOrigin)
  const [modelDraft, setModelDraft] = useState(model)
  const maxTokens = useSettings((state) => state.maxTokens)
  const [maxTokensDraft, setMaxTokensDraft] = useState(String(maxTokens))
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [fetching, setFetching] = useState(false)

  const saveEndpoint = () => {
    const value = normalizeEndpoint(originDraft)
    if (!value) {
      setApiOrigin(getApiOrigin())
      setOriginDraft(getApiOrigin())
      setError(null)
      return true
    }
    if (!/^https?:\/\//i.test(value)) {
      setError(t('apiEndpointInvalid'))
      return false
    }
    setError(null)
    setApiOrigin(value)
    setOriginDraft(value)
    return true
  }

  const saveModel = () => {
    const value = modelDraft.trim()
    setModel(value)
    setModelDraft(value)
  }

  const saveMaxTokens = () => {
    const parsed = Number.parseInt(maxTokensDraft, 10)
    const value = Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_MAX_TOKENS
    setMaxTokens(value)
    setMaxTokensDraft(String(value))
  }

  const loadModels = async () => {
    if (fetching || !saveEndpoint()) {
      return
    }
    const key = useSettings.getState().apiKey
    if (!key) {
      setStatus(t('fetchModelsFailed', { message: t('apiKeyPlaceholder') }))
      return
    }
    setFetching(true)
    setStatus(null)
    try {
      const list = await fetchModels(key)
      setModels(list)
      if (list.length === 0) {
        setStatus(t('fetchModelsFailed', { message: '—' }))
      } else {
        setStatus(t('fetchModelsOk', { count: list.length }))
      }
    } catch (e) {
      setStatus(
        t('fetchModelsFailed', {
          message: e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e),
        })
      )
    } finally {
      setFetching(false)
    }
  }

  return (
    <div className={styles.endpointGroup}>
      <div className={styles.endpointTitle}>{t('apiEndpointGroup')}</div>
      <label className={styles.endpointLabel} htmlFor="api-endpoint">
        {t('apiEndpointLabel')}
      </label>
      <div className={styles.endpointInput}>
        <input
          id="api-endpoint"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('apiEndpointPlaceholder')}
          value={originDraft}
          onChange={(event) => setOriginDraft(event.target.value)}
          onBlur={saveEndpoint}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              saveEndpoint()
              event.currentTarget.blur()
            }
          }}
        />
        <button
          type="button"
          className={styles.endpointAction}
          disabled={fetching}
          // 保持输入框焦点，避免先触发 blur 再丢失草稿
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void loadModels()}
        >
          {fetching ? t('fetchModelsLoading') : t('fetchModels')}
        </button>
      </div>
      {error ? (
        <div className={styles.endpointError}>{error}</div>
      ) : (
        <div className={styles.endpointHint}>{t('apiEndpointHint', { origin: apiOrigin })}</div>
      )}
      <label className={styles.endpointLabel} htmlFor="api-model">
        {t('apiModelLabel')}
      </label>
      <div className={styles.endpointInput}>
        <input
          id="api-model"
          list="api-model-options"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('apiModelPlaceholder')}
          value={modelDraft}
          onChange={(event) => setModelDraft(event.target.value)}
          onBlur={saveModel}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              saveModel()
              event.currentTarget.blur()
            }
          }}
        />
        <datalist id="api-model-options">
          {models.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </div>
      <div className={styles.endpointHint}>
        {status ?? (models.length > 0 ? t('apiModelHint', { count: models.length }) : t('apiModelHintEmpty'))}
      </div>
      <label className={styles.endpointLabel} htmlFor="api-max-tokens">
        {t('apiMaxTokensLabel')}
      </label>
      <div className={styles.endpointInput}>
        <input
          id="api-max-tokens"
          type="number"
          inputMode="numeric"
          min={0}
          step={256}
          value={maxTokensDraft}
          onChange={(event) => setMaxTokensDraft(event.target.value)}
          onBlur={saveMaxTokens}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              saveMaxTokens()
              event.currentTarget.blur()
            }
          }}
        />
      </div>
      <div className={styles.endpointHint}>{t('apiMaxTokensHint')}</div>
      {!apiKey ? <div className={styles.endpointHint}>{t('apiKeyStart')}</div> : null}
    </div>
  )
}
