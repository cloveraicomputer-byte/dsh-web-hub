/**
 * dsh-web-hub 宿主半边。
 *
 * 网页入口面板：侧栏面板展示各厂家网页版入口（预设 + 自定义），
 * 点击标签在系统默认浏览器中打开对应官网。本文件提供 REST 接口管理网页列表。
 *
 * 路由表：
 *   GET  /api/webchat-providers   返回全部网页版提供商列表
 *   PUT  /api/webchat-providers   保存网页版提供商列表（整体替换）
 */
import os from 'node:os'
import path from 'node:path'
import { Store, WEBCHAT_PROVIDERS } from './src/store.js'
import { readJsonBody, sendJson, sendJsonError } from './src/upstream.js'

export const name = 'dsh-web-hub'
export const inject = ['webServer']

const PREFIX = '/dsh-web-hub'

/**
 * 信任栅栏：插件路由不在 DSH 的 /api 信任栅栏内，必须自己校验 Host/Origin。
 * 桌面 App 自身窗口（dsh-app:）不走浏览器 Cookie，直接放行。
 * @returns {number | undefined} 拒绝状态码，放行时为 undefined
 */
function untrustedRejection(ctx, req) {
  const origin = String(req.headers?.origin ?? '')
  if (origin.startsWith('dsh-app:')) return undefined
  let connection
  try {
    connection = ctx.get('connection')
  } catch {
    return undefined
  }
  if (connection === undefined || typeof connection.requestRejection !== 'function') return undefined
  try {
    return connection.requestRejection(req)
  } catch {
    return 401
  }
}

export function apply(ctx, config = {}) {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const store = new Store(home)

  async function handle(req, res) {
    // 信任栅栏：所有 /api/* 路由都校验 Host/Origin
    const rejection = untrustedRejection(ctx, req)
    if (rejection !== undefined) {
      sendJsonError(res, rejection, rejection === 403 ? '请求来源不受信任' : '需要 DSH 登录')
      return
    }

    const url = new URL(req.url ?? '', 'http://localhost')
    const route = url.pathname.slice(PREFIX.length) || '/'
    try {
      if (route === '/api/webchat-providers' && req.method === 'GET') {
        sendJson(res, { webchatProviders: store.webchatProviders() })
        return
      }

      if (route === '/api/webchat-providers' && req.method === 'PUT') {
        const body = await readJsonBody(req)
        const current = store.getConfig()
        const next = { ...current }
        if (Array.isArray(body.webchatProviders)) {
          const seen = new Set()
          const cleaned = []
          for (const raw of body.webchatProviders) {
            if (!raw || typeof raw !== 'object') continue
            const p = {
              id: String(raw.id ?? '').trim(),
              name: String(raw.name ?? raw.id ?? '').trim(),
              url: String(raw.url ?? '').trim(),
              icon: String(raw.icon ?? '').trim(),
            }
            if (!p.id || !/^[A-Za-z0-9_-]{1,64}$/.test(p.id)) continue
            if (!/^https?:\/\/\S+$/.test(p.url)) continue
            if (seen.has(p.id)) continue
            seen.add(p.id)
            cleaned.push(p)
          }
          // 记录被删除的预设 id（在 current 里但不在 cleaned 里的预设），防止 normalizeConfig 自动补回。
          const presetIds = new Set(WEBCHAT_PROVIDERS.map((p) => p.id))
          const cleanedIds = new Set(cleaned.map((p) => p.id))
          const removed = new Set(current.webchatRemovedPresets ?? [])
          for (const pid of presetIds) {
            if (!cleanedIds.has(pid)) removed.add(pid)
          }
          next.webchatProviders = cleaned
          next.webchatRemovedPresets = [...removed]
        }
        const saved = store.saveConfig(next)
        sendJson(res, { ok: true, webchatProviders: saved.webchatProviders })
        return
      }

      sendJsonError(res, 404, `未找到路由：${req.method} ${route}`)
    } catch (error) {
      const msg = String(error?.message ?? '')
      // 请求体解析/校验类错误返回 400，其余 500
      const status = (msg.includes('请求体') || msg.includes('JSON')) ? 400 : 500
      sendJsonError(res, status, msg || String(error))
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: (req, res) => handle(req, res),
  }), 'dsh-web-hub.routes')
}