/**
 * 配置与历史存储（$DSH_HOME/dsh-web-hub/）。
 *
 * - config.json：网页版提供商列表（webchatProviders）、被删除的预设 id 列表（webchatRemovedPresets）。
 *   文件 0o600。
 */
import fs from 'node:fs'
import path from 'node:path'

const DIR_NAME = 'dsh-web-hub'
const CONFIG_FILE = 'config.json'

/** 预设网页版（首次启动时作为初始列表写入 config，之后用户可自由增删改）。 */
export const WEBCHAT_PROVIDERS = [
  { id: 'kimi', name: 'Kimi', url: 'https://www.kimi.com/', icon: '🌙' },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com/', icon: '🐳' },
  { id: 'glm', name: 'GLM', url: 'https://chatglm.cn/', icon: '💬' },
  { id: 'qwen', name: 'Qwen', url: 'https://www.qianwen.com/', icon: '✨' },
  { id: 'doubao', name: '豆包', url: 'https://www.doubao.com/chat/', icon: '🫘' },
]

/** 默认配置：预设网页版列表（首次启动写入，之后用户可自由增删改）。 */
export function defaultConfig() {
  return {
    webchatProviders: WEBCHAT_PROVIDERS.map((p) => ({ ...p })),
    webchatRemovedPresets: [],
  }
}

/** 归一化一个网页版提供商条目。 */
function normalizeWebchatProvider(raw) {
  const id = String(raw?.id ?? '').trim()
  return {
    id,
    name: String(raw?.name ?? id).trim().slice(0, 64) || id,
    url: String(raw?.url ?? '').trim().slice(0, 2048),
    icon: String(raw?.icon ?? '').trim().slice(0, 16),
  }
}

function normalizeConfig(raw) {
  const base = defaultConfig()
  if (!raw || typeof raw !== 'object') return base
  let webchatProviders = Array.isArray(raw.webchatProviders)
    ? raw.webchatProviders.map((p) => normalizeWebchatProvider(p)).filter((p) => p.id)
    : []
  // 合并预设网页：config 里缺少某个预设 id 时自动补回；但用户主动删除过的（记录在 webchatRemovedPresets）不再补回。
  const existingIds = new Set(webchatProviders.map((p) => p.id))
  const removedPresets = new Set(
    Array.isArray(raw.webchatRemovedPresets) ? raw.webchatRemovedPresets.map((id) => String(id)) : []
  )
  for (const preset of WEBCHAT_PROVIDERS) {
    if (!existingIds.has(preset.id) && !removedPresets.has(preset.id)) {
      webchatProviders.unshift({ ...preset })
    }
  }
  // 去重（保留先出现的）。
  const seen = new Set()
  webchatProviders = webchatProviders.filter((p) => {
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
  return {
    webchatProviders,
    webchatRemovedPresets: Array.isArray(raw.webchatRemovedPresets)
      ? raw.webchatRemovedPresets.map((id) => String(id)).filter(Boolean)
      : [],
  }
}

export class Store {
  constructor(home) {
    this.root = path.join(home, DIR_NAME)
    this.file = path.join(this.root, CONFIG_FILE)
    this.cache = null
  }

  #readJson(file, fallback) {
    try {
      if (!fs.existsSync(file)) return fallback
      return JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      return fallback
    }
  }

  #writeJson(file, value) {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    // Windows 上 renameSync 对已存在目标可能抛 EPERM（防病毒/索引服务占用）。
    // 取舍：unlink 目标与 rename 完成之间有一个短暂窗口，若进程此时崩溃，
    // 目标文件已消失且 tmp 未就位（数据丢失）。为可用性优先接受该窗口——
    // 会话/配置文件丢失可由用户重新创建，而持续 EPERM 会导致功能完全不可用。
    // rename 失败时回退为 copyFile（仍失败则直接写目标）。
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
    try {
      fs.chmodSync(tmp, 0o600)
    } catch {
      // Windows 或受限文件系统：chmod 失败容忍，文件内容仍然落盘。
    }
    try {
      if (fs.existsSync(file)) {
        try { fs.unlinkSync(file) } catch { /* 目标被占用：让 rename 自己报错 */ }
      }
      fs.renameSync(tmp, file)
    } catch {
      try {
        fs.copyFileSync(tmp, file)
        try { fs.chmodSync(file, 0o600) } catch { /* 兜底分支 chmod 容忍 */ }
        fs.unlinkSync(tmp)
      } catch {
        // 最后手段：直接写目标文件（非原子，但总比丢数据好）。
        fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8')
        try { fs.unlinkSync(tmp) } catch { /* 忽略 */ }
      }
    }
  }

  getConfig() {
    if (this.cache === null) this.cache = normalizeConfig(this.#readJson(this.file, null))
    return this.cache
  }

  saveConfig(next) {
    this.cache = normalizeConfig(next)
    this.#writeJson(this.file, this.cache)
    return this.cache
  }

  /** 网页版提供商列表（config 中存储的就是最终列表，用户可自由增删改）。 */
  webchatProviders() {
    const config = this.getConfig()
    return config.webchatProviders
  }

}