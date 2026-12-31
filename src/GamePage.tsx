import { useCallback, useEffect, useState } from 'react'

type Resource = { code: string; name: string; amount: number }
type Plot = { id: number; x: number; y: number; unlocked: boolean; can_unlock?: boolean; unlock_cost?: Record<string, number> | null }
type Building = { id: number; code: string; name: string; category: string; description: string; cost: Record<string, number>; required_level: number; unlocked: boolean; production?: { resource_code: string; amount_per_level: number } | null }
type Rule = { source_type: 'habit' | 'youtube_tag'; source_key: string; resource_code: string; amount: number; calculation: 'fixed' | 'per_unit'; unit_size: number; enabled: boolean }
type Settings = { version: number; resources: { code: string; name: string }[]; habits: { id: number; name: string; active: boolean }[]; youtube_tags: string[]; youtube_tags_warning?: string | null; rules: Rule[] }
type PlacedBuilding = { id: number; plot_id: number; code: string; level: number; max_level: number; upgrade_cost: Record<string, number> | null }
type Transaction = { id: number; resource_code: string; resource_name: string; amount: number; transaction_type: string; created_at: string | null }
type Milestone = { code: string; name: string; description: string; progress: number; target: number; unlocked: boolean }
type State = { player: { name: string; level: number; experience: number; xp_to_next_level: number }; resources: Resource[]; plots: Plot[]; buildings: Building[]; placed_buildings: PlacedBuilding[]; transactions: Transaction[]; milestones: Milestone[] }
const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const resourceIcons: Record<string, string> = { wood: '🪵', stone: '🪨', food: '🌾', knowledge: '📘', coin: '🪙' }
const buildingIcons: Record<string, string> = { house: '🏠', farm: '🌱', library: '📚', workshop: '🔨', market: '🏪', observatory: '🔭' }
const transactionLabels: Record<string, string> = { activity_reward: '活動報酬', building_cost: '建物の建設', building_upgrade: '建物の強化', land_expansion: '土地の開拓', building_production: '建物の生産', debug_grant: '開発用追加' }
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
  const [selectedPlotId, setSelectedPlotId] = useState<number | null>(null)
  const load = useCallback(async () => {
    setError('')
    try {
      const [game, config] = await Promise.all([request<State>('/api/my-progress/game'), request<Settings>('/api/my-progress/game/reward-settings')])
      setState(game); setSettings(config)
    } catch (e) { setError(e instanceof Error ? e.message : 'ゲームデータを取得できませんでした') }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (state && selectedPlotId === null) setSelectedPlotId(state.plots.find(p => p.unlocked)?.id ?? null) }, [state, selectedPlotId])
  const collect = async () => {
    setBusy(true); setMessage(''); setError('')
    try { const result = await request<{ processed_habit_records: number; processed_youtube_tag_events: number; youtube_tag_warning?: string | null; produced_buildings: number; xp_gained: number; level_ups: number }>('/api/my-progress/game/collect', { method: 'POST' }); setMessage(`習慣 ${result.processed_habit_records} 件・YouTubeタグ ${result.processed_youtube_tag_events} 件を処理し、経験値 ${result.xp_gained} XP・建物 ${result.produced_buildings} 棟の生産を反映しました。${result.level_ups > 0 ? ` レベルアップ！ ${result.level_ups} 回` : ''}${result.youtube_tag_warning ? `（注意：${result.youtube_tag_warning}）` : ''}`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '報酬の反映に失敗しました') } finally { setBusy(false) }
  }
  const build = async (plotId: number, code: string) => {
    setBusy(true); setError(''); setMessage('')
    try { await request('/api/my-progress/game/build', { method: 'POST', body: JSON.stringify({ plot_id: plotId, building_code: code }) }); setMessage('建物を建設しました。'); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '建設に失敗しました') } finally { setBusy(false) }
  }
  const expand = async (plotId: number) => {
    setBusy(true); setError(''); setMessage('')
    try { await request('/api/my-progress/game/expand', { method: 'POST', body: JSON.stringify({ plot_id: plotId }) }); setMessage('新しい土地を開拓しました。'); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '土地の開拓に失敗しました') } finally { setBusy(false) }
  }
  const upgrade = async (placedBuildingId: number) => {
    setBusy(true); setError(''); setMessage('')
    try { const result = await request<{ level: number }>('/api/my-progress/game/upgrade', { method: 'POST', body: JSON.stringify({ placed_building_id: placedBuildingId }) }); setMessage(`建物をレベル${result.level}に強化しました。`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '建物の強化に失敗しました') } finally { setBusy(false) }
  }
  const save = async () => {
    if (!settings) return
    setBusy(true); setError(''); setMessage('')
    try { const result = await request<{ version: number; effective_from: string }>('/api/my-progress/game/reward-settings', { method: 'PUT', body: JSON.stringify({ rules: settings.rules }) }); setMessage(`設定バージョン ${result.version} を保存しました。翌日以降の活動記録に適用されます。`); await load() }
    catch (e) { setError(e instanceof Error ? e.message : '設定の保存に失敗しました') } finally { setBusy(false) }
  }
  const addRule = (type: 'habit' | 'youtube_tag', key: string) => {
    if (!settings || settings.rules.some(r => r.source_type === type && r.source_key === key)) return
    setSettings({ ...settings, rules: [...settings.rules, { source_type: type, source_key: key, resource_code: 'wood', amount: 1, calculation: 'fixed', unit_size: 1, enabled: true }] })
  }
  const addResourceRule = (sourceType: Rule['source_type'], sourceKey: string) => {
    setSettings(s => {
      if (!s) return s
      const used = new Set(s.rules.filter(r => r.source_type === sourceType && r.source_key === sourceKey).map(r => r.resource_code))
      const resource = s.resources.find(r => !used.has(r.code))
      if (!resource) return s
      return { ...s, rules: [...s.rules, { source_type: sourceType, source_key: sourceKey, resource_code: resource.code, amount: 1, calculation: 'fixed', unit_size: 1, enabled: true }] }
    })
  }
  const updateRule = (index: number, patch: Partial<Rule>) => setSettings(s => s ? { ...s, rules: s.rules.map((r, i) => i === index ? { ...r, ...patch } : r) } : s)
  const removeRule = (index: number) => setSettings(s => s ? { ...s, rules: s.rules.filter((_, i) => i !== index) } : s)
  const unlocked = state?.plots.filter(p => p.unlocked).length ?? 0
  const built = state?.placed_buildings.length ?? 0
  const selectedPlot = state?.plots.find(p => p.id === selectedPlotId)
  const selectedBuilding = state?.placed_buildings.find(b => b.plot_id === selectedPlotId)
  const buildTarget = state ? (selectedPlot?.unlocked && !selectedBuilding ? selectedPlot : state.plots.find(p => p.unlocked && !state.placed_buildings.some(b => b.plot_id === p.id))) : undefined
  const canAfford = (cost?: Record<string, number> | null) => !cost || Object.entries(cost).every(([code, amount]) => (state?.resources.find(resource => resource.code === code)?.amount ?? 0) >= amount)
  return <div className="content game-page">
    <div className="heading game-heading"><div><p>ACTIVITY TOWN / DEVELOPMENT</p><h1>主人公と街の育成</h1><small>日々の活動を資源に変えて、自分だけの街を育てましょう。</small></div><span className="game-version">RULE v{settings?.version ?? '—'}</span></div>
    <div className="game-tabs"><button className={tab === 'town' ? 'chosen' : ''} onClick={() => setTab('town')}>🏡 街・育成</button><button className={tab === 'settings' ? 'chosen' : ''} onClick={() => setTab('settings')}>⚙️ 報酬設定</button></div>
    {error && <div className="game-alert game-alert-error">{error}</div>}{message && <div className="game-alert game-alert-success">{message}</div>}
    {!state || !settings ? <div className="loading">ゲームデータを読み込んでいます…</div> : tab === 'town' ? <>
      <section className="game-hero">
        <div className="game-avatar">🧑‍🌾</div><div className="game-player-info"><span className="game-eyebrow">YOUR ADVENTURER</span><h2>{state.player.name}</h2><div className="game-level">LEVEL <b>{state.player.level}</b><span>{state.player.experience.toLocaleString('ja-JP')} / {state.player.xp_to_next_level.toLocaleString('ja-JP')} XP</span></div><div className="game-xp-track"><i style={{ width: `${Math.min(100, state.player.experience / Math.max(1, state.player.xp_to_next_level) * 100)}%` }} /></div></div>
        <button className="game-primary" disabled={busy} onClick={collect}>{busy ? '処理中…' : '✦ 活動記録の報酬を反映'}</button><small className="game-collection-hint">毎日の建物生産も、この操作で1日1回反映されます。</small>
      </section>
      <div className="game-section-title"><div><span>INVENTORY</span><h2>保有資源</h2></div></div>
      <section className="game-resource-grid">{state.resources.map(r => <article className="game-resource-card" key={r.code}><span className="game-resource-icon">{resourceIcons[r.code] || '📦'}</span><div><small>{r.name}</small><strong>{r.amount.toLocaleString('ja-JP')}</strong></div></article>)}</section>
      <section className="panel game-history-panel"><div className="game-history-heading"><div><span>RECENT ACTIVITY</span><h2>最近の資源履歴</h2></div><small>直近20件</small></div>{state.transactions.length === 0 ? <p className="game-history-empty">活動報酬や建設などの履歴がここに表示されます。</p> : <div className="game-history-list">{state.transactions.map(item => <div className="game-history-row" key={item.id}><span className="game-history-icon">{resourceIcons[item.resource_code] || '📦'}</span><div className="game-history-copy"><b>{transactionLabels[item.transaction_type] || item.transaction_type}</b><small>{item.resource_name}{item.created_at ? ` ・ ${new Date(item.created_at).toLocaleString('ja-JP', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}</small></div><strong className={item.amount < 0 ? 'is-negative' : 'is-positive'}>{item.amount > 0 ? '+' : ''}{item.amount.toLocaleString('ja-JP')}</strong></div>)}</div>}</section>
      <section className="panel game-milestones-panel"><div className="game-history-heading"><div><span>YOUR JOURNEY</span><h2>街の発展目標</h2></div><small>{state.milestones.filter(item => item.unlocked).length} / {state.milestones.length} 達成</small></div><div className="game-milestone-grid">{state.milestones.map(item => <article className={`game-milestone ${item.unlocked ? 'is-unlocked' : ''}`} key={item.code}><div className="game-milestone-top"><b>{item.unlocked ? '🏆' : '🎯'} {item.name}</b><span>{item.unlocked ? '達成' : `${item.progress} / ${item.target}`}</span></div><p>{item.description}</p><div className="game-milestone-track"><i style={{ width: `${Math.min(100, item.progress / Math.max(1, item.target) * 100)}%` }} /></div></article>)}</div></section>
      <div className="game-section-title"><div><span>YOUR SETTLEMENT</span><h2>街の土地</h2><small>開拓済み {unlocked} / {state.plots.length} 区画　・　建設済み {built} 棟</small></div></div>
      <section className="panel game-town-panel"><div className="game-town-grid">{state.plots.map(plot => { const placed = state.placed_buildings.find(b => b.plot_id === plot.id); return <button type="button" key={plot.id} onClick={() => setSelectedPlotId(plot.id)} className={`game-tile ${placed ? 'is-built' : plot.unlocked ? 'is-open' : 'is-locked'} ${selectedPlotId === plot.id ? 'is-selected' : ''}`}>{placed ? <><span>{buildingIcons[placed.code] || '🏘️'}</span><small>Lv.{placed.level}</small></> : plot.unlocked ? <><span>＋</span><small>空き地</small></> : <><span>{plot.can_unlock ? '🔓' : '·'}</span><small>{plot.can_unlock ? '開拓可能' : '未開拓'}</small></>}</button> })}</div>
        <div className="game-plot-actions">{selectedPlot ? <><div><b>区画 ({selectedPlot.x + 1}, {selectedPlot.y + 1})</b><small>{selectedBuilding ? `${state.buildings.find(b => b.code === selectedBuilding.code)?.name ?? selectedBuilding.code} ・ Lv.${selectedBuilding.level}` : selectedPlot.unlocked ? '開拓済みの空き地' : selectedPlot.can_unlock ? '開拓可能な土地' : 'まだ開拓できない土地'}</small></div>
          {!selectedPlot.unlocked && selectedPlot.can_unlock && <button className="game-primary" disabled={busy || !canAfford(selectedPlot.unlock_cost)} onClick={() => void expand(selectedPlot.id)}>土地を開拓する ({Object.entries(selectedPlot.unlock_cost ?? {}).map(([code, amount]) => `${resourceIcons[code] ?? ''}${amount}`).join(' / ')})</button>}
          {selectedPlot.unlocked && selectedBuilding && <button className="game-primary" disabled={busy || !selectedBuilding.upgrade_cost || !canAfford(selectedBuilding.upgrade_cost)} onClick={() => void upgrade(selectedBuilding.id)}>{selectedBuilding.upgrade_cost ? `Lv.${selectedBuilding.level} → Lv.${selectedBuilding.level + 1} に強化 (${Object.entries(selectedBuilding.upgrade_cost).map(([code, amount]) => `${resourceIcons[code] ?? ''}${amount}`).join(' / ')})` : '最大レベル'}</button>}
          {selectedPlot.unlocked && !selectedBuilding && <span className="game-plot-help">下の建物を選んで、この区画に建設できます。</span>}
        </> : <span className="game-plot-help">区画を選択してください。</span>}</div>
        <p className="game-hint">開拓は開拓済み区画に隣接する土地から行えます。区画を選択すると実行できる操作が表示されます。</p></section>
      <div className="game-section-title"><div><span>CONSTRUCTION</span><h2>建設できる建物</h2></div></div>
      <section className="game-building-grid">{state.buildings.map(b => { const canBuild = b.unlocked && canAfford(b.cost) && state.plots.some(p => p.unlocked && !state.placed_buildings.some(x => x.plot_id === p.id)); return <article className={`game-building-card ${b.unlocked ? '' : 'is-locked'}`} key={b.code}><div className="game-building-art">{buildingIcons[b.code] || '🏘️'}</div><div className="game-building-copy"><h3>{b.name}</h3><p>{b.description}</p><small className="game-building-cost">建設費：{Object.entries(b.cost).map(([code, amount]) => `${resourceIcons[code] ?? '📦'} ${amount}`).join(' / ')}</small>{b.production && <small className="game-production-note">毎日の報酬反映時：{resourceIcons[b.production.resource_code] ?? '📦'} {b.production.amount_per_level} × 建物レベル</small>}{!b.unlocked && <small className="game-building-cost">解放条件：主人公 Lv.{b.required_level}</small>}<button className="game-secondary" disabled={busy || !canBuild} onClick={() => { if (buildTarget) void build(buildTarget.id, b.code) }}>{!b.unlocked ? `Lv.${b.required_level}で解放` : !canAfford(b.cost) ? '資源が足りません' : canBuild ? (buildTarget?.id === selectedPlotId ? '選択中の区画に建設' : '空き地に建設') : '建設できる土地がありません'}</button></div></article> })}</section>
    </> : <section className="panel game-settings-panel">
      <div className="game-settings-intro"><div><span>REWARD CONFIGURATION</span><h2>活動記録と報酬の対応</h2><p>習慣ごとに獲得する資源と数量を設定します。変更は翌日以降の活動記録に適用されます。</p></div><div className="game-rule-count"><b>{settings.rules.length}</b><small>登録ルール</small></div></div>
      <div className="game-debug-note">設定を保存した翌日以降の活動記録に適用されます。保存前の活動記録には遡って適用されません。</div>
      <div className="game-section-title game-subtitle"><div><span>ACTIVITY SOURCES</span><h2>報酬対象に追加</h2></div></div>
      <div className="game-habit-grid">{settings.habits.map(h => { const added = settings.rules.some(r => r.source_type === 'habit' && r.source_key === String(h.id)); return <button className={`game-habit-chip ${added ? 'is-added' : ''}`} key={h.id} onClick={() => addRule('habit', String(h.id))} disabled={!h.active || added}><span>{added ? '✓' : '+'}</span><b>{h.name}</b><small>{!h.active ? '停止中' : added ? '追加済み' : '報酬を設定'}</small></button> })}</div>
      <div className="game-section-title game-subtitle"><div><span>YOUTUBE CHANNEL TAGS</span><h2>YouTubeチャンネルタグ</h2><small>視聴履歴に記録された動画のチャンネルタグを報酬対象にできます。</small></div></div>
      {settings.youtube_tags.length === 0 ? <div className="game-empty"><span>▶</span><b>{settings.youtube_tags_warning ? 'YouTubeキャッシュに接続できません' : 'YouTubeタグが見つかりません'}</b><p>{settings.youtube_tags_warning || 'PersonalHubのYouTubeチャンネル管理でタグを登録すると、ここに表示されます。'}</p></div> : <div className="game-habit-grid">{settings.youtube_tags.map(tag => { const added = settings.rules.some(r => r.source_type === 'youtube_tag' && r.source_key === tag); return <button className={`game-habit-chip ${added ? 'is-added' : ''}`} key={tag} onClick={() => addRule('youtube_tag', tag)} disabled={added}><span>{added ? '✓' : '+'}</span><b>{tag}</b><small>{added ? '追加済み' : '報酬を設定'}</small></button> })}</div>}
      <div className="game-section-title game-subtitle"><div><span>REWARD RULES</span><h2>報酬ルール</h2></div></div>
      {settings.rules.length === 0 ? <div className="game-empty"><span>🎁</span><b>報酬ルールはまだありません</b><p>上の習慣を選択して、報酬を追加してください。</p></div> : <div className="game-rule-list">{settings.rules.map((r, i) => <article className={`game-rule-row ${r.enabled ? '' : 'is-disabled'}`} key={i}><div className="game-rule-source"><span>{r.source_type === 'habit' ? '✦' : '▶'}</span><div><b>{r.source_type === 'habit' ? settings.habits.find(h => String(h.id) === r.source_key)?.name || `習慣 #${r.source_key}` : `YouTubeタグ: ${r.source_key}`}</b><small>{r.source_type === 'habit' ? '習慣の記録' : 'YouTubeのタグ'}</small></div></div><label className="game-field"><small>獲得資源</small><select value={r.resource_code} onChange={e => updateRule(i, { resource_code: e.target.value })}>{settings.resources.map(x => <option key={x.code} value={x.code}>{resourceIcons[x.code] || '📦'} {x.name}</option>)}</select></label><label className="game-field game-amount-field"><small>獲得量</small><input type="number" min="0" value={r.amount} onChange={e => updateRule(i, { amount: Math.max(0, Number(e.target.value)) })}/></label><label className="game-field"><small>計算方法</small><select value={r.calculation} onChange={e => updateRule(i, { calculation: e.target.value as Rule['calculation'] })}><option value="fixed">{r.source_type === 'youtube_tag' ? '動画1件ごと' : '記録1件ごと'}</option>{r.source_type === 'habit' && <option value="per_unit">単位ごと</option>}</select></label>{r.calculation === 'per_unit' && <label className="game-field game-amount-field"><small>1単位</small><input type="number" min="1" value={r.unit_size} onChange={e => updateRule(i, { unit_size: Math.max(1, Number(e.target.value)) })}/></label>}<label className="game-enabled"><input type="checkbox" checked={r.enabled} onChange={e => updateRule(i, { enabled: e.target.checked })}/> 有効</label><button className="game-remove" onClick={() => removeRule(i)} aria-label="ルールを削除">削除</button><button className="game-add-resource" disabled={!settings.resources.some(x => !settings.rules.some(rule => rule.source_type === r.source_type && rule.source_key === r.source_key && rule.resource_code === x.code))} onClick={() => addResourceRule(r.source_type, r.source_key)}>＋ 資源を追加</button></article>)}</div>}
      <div className="game-save-bar"><span>設定バージョン {settings.version}</span><button className="game-primary" disabled={busy} onClick={save}>{busy ? '保存中…' : '設定を保存する'}</button></div>
    </section>}
  </div>
}
