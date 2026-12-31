import { useCallback, useEffect, useState } from 'react'

type Resource = { code: string; name: string; amount: number }
type Plot = { id: number; x: number; y: number; unlocked: boolean }
type Building = { id: number; code: string; name: string; category: string; description: string }
type Rule = { source_type: 'habit' | 'youtube_tag'; source_key: string; resource_code: string; amount: number; calculation: 'fixed' | 'per_unit'; unit_size: number; enabled: boolean }
type Settings = { version: number; resources: { code: string; name: string }[]; habits: { id: number; name: string; active: boolean }[]; rules: Rule[] }
type State = { player: { name: string; level: number; experience: number }; resources: Resource[]; plots: Plot[]; buildings: Building[]; placed_buildings: { plot_id: number; code: string; level: number }[] }
const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiBase + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers || {}) } })
  const body = await response.json()
  if (!response.ok || body.error) throw new Error(body.error || `APIエラー (${response.status})`)
  return body.data as T
}
export default function GamePage() {
  const [state, setState] = useState<State | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [tab, setTab] = useState<'town' | 'settings'>('town')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setError('')
    try {
      const [game, config] = await Promise.all([request<State>('/api/my-progress/game'), request<Settings>('/api/my-progress/game/reward-settings')])
      setState(game); setSettings(config)
    } catch (e) { setError(e instanceof Error ? e.message : 'ゲームデータを取得できませんでした') }
  }, [])
  useEffect(() => { void load() }, [load])
  const collect = async () => {
    setBusy(true); setMessage(''); setError('')
    try { const result = await request<{ processed_habit_records: number }>('/api/my-progress/game/collect', { method: 'POST' }); setMessage(`習慣記録 ${result.processed_habit_records} 件の報酬を反映しました。`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '報酬の反映に失敗しました') } finally { setBusy(false) }
  }
  const build = async (plotId: number, code: string) => {
    setBusy(true); setError(''); setMessage('')
    try { await request('/api/my-progress/game/build', { method: 'POST', body: JSON.stringify({ plot_id: plotId, building_code: code }) }); setMessage('建物を建設しました。'); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '建設に失敗しました') } finally { setBusy(false) }
  }
  const save = async () => {
    if (!settings) return
    setBusy(true); setError(''); setMessage('')
    try { const result = await request<{ version: number; effective_from: string }>('/api/my-progress/game/reward-settings', { method: 'PUT', body: JSON.stringify({ rules: settings.rules }) }); setMessage(`設定を保存しました。バージョン ${result.version} は ${result.effective_from} から有効です。`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '設定の保存に失敗しました') } finally { setBusy(false) }
  }
  const addRule = (type: 'habit' | 'youtube_tag', key: string) => {
    if (!settings || settings.rules.some(r => r.source_type === type && r.source_key === key && r.resource_code === 'wood')) return
    setSettings({ ...settings, rules: [...settings.rules, { source_type: type, source_key: key, resource_code: 'wood', amount: 1, calculation: 'fixed', unit_size: 1, enabled: true }] })
  }
  const updateRule = (index: number, patch: Partial<Rule>) => setSettings(s => s ? { ...s, rules: s.rules.map((r, i) => i === index ? { ...r, ...patch } : r) } : s)
  const removeRule = (index: number) => setSettings(s => s ? { ...s, rules: s.rules.filter((_, i) => i !== index) } : s)
  return <div className="content game-page">
    <div className="heading"><div><p>ACTIVITY TOWN</p><h1>主人公と街の育成</h1><small>日々の活動を資源と経験に変えて、街を発展させましょう。</small></div></div>
    <div className="tabs"><button className={tab === 'town' ? 'chosen' : ''} onClick={() => setTab('town')}>街・育成</button><button className={tab === 'settings' ? 'chosen' : ''} onClick={() => setTab('settings')}>報酬設定</button></div>
    {error && <div className="error">{error}</div>}{message && <div className="note">{message}</div>}
    {!state || !settings ? <div className="loading">ゲームデータを読み込んでいます…</div> : tab === 'town' ? <>
      <section className="panel"><div className="panel-title"><div><h2>主人公</h2><small>{state.player.name}</small></div><b>Lv. {state.player.level}</b></div><p>経験値 {state.player.experience} XP</p><button disabled={busy} onClick={collect}>活動記録の報酬を反映</button></section>
      <section className="metrics">{state.resources.map(r => <article className="metric" key={r.code}><div className="metric-head"><span>{r.name}</span></div><strong>{r.amount.toLocaleString('ja-JP')}</strong><small>保有数</small></article>)}</section>
      <section className="panel"><div className="panel-title"><div><h2>街の土地</h2><small>中央の土地から開拓を始めます。</small></div></div><div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(44px,1fr))',gap:8,maxWidth:560}}>{state.plots.map(plot => { const placed = state.placed_buildings.find(b => b.plot_id === plot.id); return <div key={plot.id} style={{aspectRatio:'1',border:'1px solid var(--border, #ccc)',borderRadius:8,display:'grid',placeItems:'center',background:placed?'#dcebd8':plot.unlocked?'#e8e4d9':'#aaa',color:'#263326',fontSize:12}}>{placed ? <span>{placed.code === 'house' ? '🏠' : placed.code === 'farm' ? '🌾' : '📚'}<br/>Lv.{placed.level}</span> : plot.unlocked ? <span>空き地</span> : <span>未開拓</span>}</div> })}</div></section>
      <section className="panel"><h2>建設できる建物</h2><div className="videos">{state.buildings.map(b => <article className="metric" key={b.code}><b>{b.name}</b><small>{b.description}</small><button disabled={busy || !state.plots.some(p => p.unlocked && !state.placed_buildings.some(x => x.plot_id === p.id))} onClick={() => { const plot = state.plots.find(p => p.unlocked && !state.placed_buildings.some(x => x.plot_id === p.id)); if (plot) void build(plot.id, b.code) }}>空き地に建設</button></article>)}</div></section>
    </> : <section className="panel"><div className="panel-title"><div><h2>活動記録と報酬の対応</h2><small>記録項目ごとに複数の資源報酬を設定できます。保存した設定は翌日から適用されます。</small></div></div>
      <h3>習慣</h3><div className="videos">{settings.habits.map(h => <button key={h.id} onClick={() => addRule('habit', String(h.id))} disabled={!h.active}>＋ {h.name} を報酬対象に追加</button>)}</div>
      <h3>報酬ルール</h3>{settings.rules.length === 0 && <p className="empty">まだルールがありません。上の習慣から追加してください。</p>}
      {settings.rules.map((r, i) => <div key={i} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',padding:'12px 0',borderBottom:'1px solid var(--border,#ddd)'}}>
        <span>{r.source_type === 'habit' ? settings.habits.find(h => String(h.id) === r.source_key)?.name || `習慣 #${r.source_key}` : `YouTubeタグ: ${r.source_key}`}</span>
        <select value={r.resource_code} onChange={e => updateRule(i, { resource_code: e.target.value })}>{settings.resources.map(x => <option key={x.code} value={x.code}>{x.name}</option>)}</select>
        <input type="number" min="0" value={r.amount} onChange={e => updateRule(i, { amount: Math.max(0, Number(e.target.value)) })} style={{width:80}}/>
        <select value={r.calculation} onChange={e => updateRule(i, { calculation: e.target.value as Rule['calculation'] })}><option value="fixed">記録1件ごと</option><option value="per_unit">単位ごと</option></select>
        {r.calculation === 'per_unit' && <input aria-label="単位量" type="number" min="1" value={r.unit_size} onChange={e => updateRule(i, { unit_size: Math.max(1, Number(e.target.value)) })} style={{width:80}}/>}
        <label><input type="checkbox" checked={r.enabled} onChange={e => updateRule(i, { enabled: e.target.checked })}/> 有効</label>
        <button onClick={() => removeRule(i)}>削除</button>
      </div>)}
      <p><button disabled={busy} onClick={save}>報酬設定を保存</button></p>
    </section>}
  </div>
}
