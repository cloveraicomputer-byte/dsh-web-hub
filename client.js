/**
 * 浏览器半边：侧栏「网页」面板（网页版入口）。
 *
 * - 侧栏 panellist 图标入口 + main slot 面板；
 * - 面板 = 网页标签（预设 Kimi/DeepSeek/GLM/Qwen/豆包 + 自定义）；
 * - 点击标签 → 在系统默认浏览器中打开对应官网；
 * - 设置页管理全部网页（增删改，预设可删除）。
 */
window.__ModuleLoader__.load({
  id: 'dsh-web-hub',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const API = '/dsh-web-hub/api'
    const STORE_KEY = 'dsh-web-hub:state:v2'

    // ---------- 小工具 ----------

    function readState(key, fallback) {
      try {
        const raw = window.localStorage.getItem(`${STORE_KEY}:${key}`)
        return raw === null ? fallback : JSON.parse(raw)
      } catch {
        return fallback
      }
    }

    function writeState(key, value) {
      try {
        window.localStorage.setItem(`${STORE_KEY}:${key}`, JSON.stringify(value))
      } catch {
        // 存储不可用时仅内存保存。
      }
    }

    async function api(path, init) {
      const response = await fetch(`${API}${path}`, init)
      const text = await response.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = null
      }
      if (!response.ok) throw new Error(data?.error ?? `请求失败：${response.status}`)
      return data
    }

    // ---------- 图标 ----------

    // 注意：不能用 btoa/unescape 现拼 data URI（浏览器对 base64 严格解码，且 btoa 只吃 latin1）。
    // 直接内联 SVG（UTF-8 原文）最稳。
    const PANEL_ICON = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>')}`

    function PanelIcon(props) {
      const size = typeof props?.size === 'number' ? props.size : 16
      return h('img', {
        src: PANEL_ICON,
        alt: '网页',
        style: { height: size, width: size, objectFit: 'contain', display: 'block' },
      })
    }

    // ---------- 通用控件（自绘，不依赖宿主组件库） ----------

    function Button({ onClick, children, kind = 'ghost', style, title, disabled }) {
      const palette = {
        ghost: { background: 'transparent', border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.35))', color: 'var(--dsw-alias-label-primary, inherit)' },
        primary: { background: 'var(--dsw-alias-button-primary-fill, #3964fe)', border: '1px solid transparent', color: '#fff' },
        danger: { background: 'transparent', border: '1px solid var(--dsw-alias-state-error-primary, #e5484d)', color: 'var(--dsw-alias-state-error-primary, #e5484d)' },
      }
      return h('button', {
        type: 'button',
        onClick,
        title,
        disabled,
        style: {
          ...palette[kind],
          borderRadius: 6,
          padding: '4px 10px',
          fontSize: 12,
          cursor: disabled ? 'not-allowed' : 'pointer',
          lineHeight: 1.5,
          whiteSpace: 'nowrap',
          ...style,
        },
      }, children)
    }

    function Field({ label, children }) {
      return h('label', { style: { display: 'block', marginBottom: 10 } },
        h('div', { style: { fontSize: 12, opacity: 0.75, marginBottom: 4 } }, label),
        children,
      )
    }

    function TextInput({ value, onChange, placeholder, style }) {
      return h('input', {
        value,
        placeholder,
        onChange: (e) => onChange(e.target.value),
        style: {
          width: '100%',
          boxSizing: 'border-box',
          padding: '5px 8px',
          fontSize: 12,
          borderRadius: 6,
          border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.35))',
          background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08))',
          color: 'var(--dsw-alias-label-primary, inherit)',
          ...style,
        },
      })
    }

    // ---------- 网页面板（provider 标签 + 系统浏览器跳转） ----------

    function WebPanel({ providers, onOpenSettings }) {
      // 点标签：在系统默认浏览器（Edge/Chrome 等）中打开对应网页。
      const handleSelect = (id) => {
        const p = providers.find((x) => x.id === id)
        if (!p) return
        window.open(p.url, '_blank', 'noopener,noreferrer')
      }

      return h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', color: 'var(--dsw-alias-label-primary, inherit)' } },
        // 顶栏：网页标签 + 设置
        h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '8px 10px',
            borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.35))',
            flexWrap: 'wrap',
          },
        },
          h('strong', { style: { fontSize: 14, marginRight: 4 } }, '网页'),
          ...providers.map((p) => h(Button, {
            key: p.id,
            kind: 'ghost',
            onClick: () => handleSelect(p.id),
            title: p.url,
          }, `${p.icon ? `${p.icon} ` : ''}${p.name}`)),
          h('div', { style: { flex: 1 } }),
          h(Button, { onClick: onOpenSettings, title: '设置' }, '⚙ 设置'),
        ),
        // 主区域：引导页（实际网页在系统浏览器中打开）
        h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontSize: 14, opacity: 0.7, padding: 20, textAlign: 'center' } },
          h('div', { style: { marginBottom: 12 } }, '点击上方标签，在系统浏览器中打开网页'),
        ),
      )
    }

    // ---------- 设置页 ----------

    function WebchatProviderEditor({ provider, onChange, onRemove }) {
      return h('div', {
        style: {
          border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.35))',
          borderRadius: 8,
          padding: 12,
          marginBottom: 12,
        },
      },
        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 } },
          h('strong', { style: { fontSize: 13, flex: 1 } }, provider.name || '新网页'),
          h(Button, { kind: 'danger', onClick: onRemove }, '删除'),
        ),
        h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
          h(Field, { label: '显示名称' }, h(TextInput, { value: provider.name, onChange: (v) => onChange({ ...provider, name: v }) })),
          h(Field, { label: '图标（emoji，可选）' }, h(TextInput, { value: provider.icon ?? '', onChange: (v) => onChange({ ...provider, icon: v }), placeholder: '✨' })),
        ),
        h('div', { style: { marginTop: 8 } },
          h(Field, { label: '网页地址' }, h(TextInput, { value: provider.url, onChange: (v) => onChange({ ...provider, url: v }), placeholder: 'https://example.com' })),
        ),
      )
    }

    function SettingsPage({ providers, onSave, onClose }) {
      // 全部网页可编辑/删除；保存时整体替换 webchatProviders。
      const [draft, setDraft] = React.useState(() => ({
        items: providers.map((p) => ({ ...p })),
      }))
      const [error, setError] = React.useState('')

      const setItem = (index, next) => {
        setDraft({ ...draft, items: draft.items.map((p, i) => (i === index ? next : p)) })
      }

      const addItem = () => {
        setDraft({
          ...draft,
          items: [
            ...draft.items,
            { id: `custom-${Date.now().toString(36)}`, name: '新网页', url: '', icon: '🌐' },
          ],
        })
      }

      const save = async () => {
        setError('')
        // 自动补 id：用户不感知标识，按名称 slug 生成，冲突加序号。
        const used = new Set()
        const items = []
        for (const p of draft.items) {
          let id = String(p.id ?? '').trim()
          if (!id || used.has(id)) {
            id = (p.name || 'web')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 48) || `web-${items.length + 1}`
            let n = 2
            while (used.has(id)) id = `${id}-${n++}`
          }
          used.add(id)
          if (!/^https?:\/\//.test(p.url)) {
            setError(`「${p.name || id}」的网页地址必须以 http:// 或 https:// 开头`)
            return
          }
          items.push({ ...p, id })
        }
        try {
          await onSave({ webchatProviders: items })
          onClose()
        } catch (e) {
          setError(e.message ?? String(e))
        }
      }

      return h('div', { style: { height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' } },
        h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 14px',
            borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.35))',
          },
        },
          h('strong', { style: { fontSize: 14, flex: 1 } }, '设置'),
          h(Button, { onClick: onClose }, '关闭'),
          h(Button, { kind: 'primary', onClick: save }, '保存'),
        ),
        h('div', { style: { flex: 1, overflowY: 'auto', padding: 14 } },
          error && h('div', { style: { color: 'var(--dsw-alias-state-error-primary, #e5484d)', fontSize: 12, marginBottom: 10 } }, error),
          h('p', { style: { fontSize: 12, opacity: 0.7, marginTop: 0 } },
            '点击面板中的标签会在系统默认浏览器中打开对应网页。'),
          ...draft.items.map((p, i) => h(WebchatProviderEditor, {
            key: `${p.id}-${i}`,
            provider: p,
            onChange: (next) => setItem(i, next),
            onRemove: () => setDraft({ ...draft, items: draft.items.filter((_, j) => j !== i) }),
          })),
          h(Button, { onClick: addItem }, '+ 添加网页'),
        ),
      )
    }

    // ---------- 面板容器 ----------

    function Panel() {
      const [state, setState] = React.useState(null)
      const [view, setView] = React.useState(() => readState('view', 'hub'))
      const [error, setError] = React.useState('')

      const refresh = React.useCallback(async (patch) => {
        try {
          if (patch) {
            await api('/webchat-providers', {
              method: 'PUT',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(patch),
            })
          }
          const fresh = await api('/webchat-providers')
          setState({
            providers: Array.isArray(fresh?.webchatProviders) ? fresh.webchatProviders : [],
          })
        } catch (e) {
          setError(e.message ?? String(e))
        }
      }, [])

      React.useEffect(() => {
        refresh()
      }, [refresh])

      React.useEffect(() => {
        writeState('view', view)
      }, [view])

      if (!state) {
        return h('div', { style: { height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 } },
          error || '加载中…',
        )
      }

      if (view === 'settings') {
        return h(SettingsPage, {
          providers: state.providers,
          onClose: () => setView('hub'),
          onSave: refresh,
        })
      }

      return h(WebPanel, {
        providers: state.providers,
        onOpenSettings: () => setView('settings'),
      })
    }

    function PanelEntry() {
      return h(Panel)
    }

    return {
      inject: ['slots', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'dsh-web-hub',
        }, () => h(PanelEntry))), 'web-hub.panel')

        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'dsh-web-hub',
          order: 21,
          label: '网页管理',
        }, PanelIcon)), 'web-hub.panellist')
      },
    }
  },
})