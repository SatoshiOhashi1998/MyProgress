import { useCallback, useEffect, useState } from 'react'
import './game.css'

type Resource = { code: string; name: string; description?: string; amount: number; sort_order?: number }
type Plot = { id: number; plot_code: string; x: number; y: number; unlocked: boolean }
type Building = { id: number; code: string; name: string; category: string; description?: string }
type GameState = { player_id: number; resources: Resource[]; plots: Plot[]; buildings: Building[]; placed_buildings: { id: number; building_code: string; x: number; y: number; level: number }[]; reward_rule_version: number | null }
type Rule = { source_type: 'youtube_tag' | 'habit'; source_key: string; resource_code: string; amount: number; calculation: 'fixed' | 'per_unit'; unit_size: number; enabled: boolean }
type Settings = { version: number | null; effective_from: string | null; resources: { code: string; name: string }[]; habits: { id: number; name: string; active: boolean }[]; youtube_tags: string[]; rules: Rule[] }
type Api<T> = { data?: T; error?: string; message?: string }
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(API_BASE + path, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
  })
  const body = await response.json() as Api<T>
  if (!response.ok || !body.data) throw new Error(body.error || `APIエラー (${response.status})`)
  return body.data
}

const resourceIcons: Record<string, string> = { wood: '🪵', stone: '🪨', food: '🌾', knowledge: '📚', coin: '🪙' }
const buildingIcons: Record<string, string> = { house: '🏠', farm: '🌱', library: '📖' }

export default function GamePage() {
  const [game, setGame] = useState<GameState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [rules, setRules] = useState<Rule[]>([])
  const [tab, setTab] = useState<'world' | 'settings'>('world')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // Accessing the world collects newly recorded activities once; the API is idempotent.
      await request('/api/my-progress/game/collect', { method: 'POST', body: '{}' })
      const [state, config] = await Promise.all([
        request<GameState>('/api/my-progress/game'),
        request<Settings>('/api/my-progress/game/reward-settings'),
      ])
      setGame(state)
      setSettings(config)
      setRules(config.rules)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ゲームデータを読み込めませんでした。')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const collect = async () => {
    setCollecting(true)
    setNotice('')
    try {
      const result = await request<{ processed_habit_records: number; processed_youtube_view_units: number }>('/api/my-progress/game/collect', { method: 'POST', body: '{}' })
      setNotice(`新たに処理した記録：習慣 ${result.processed_habit_records}件 / YouTube ${result.processed_youtube_view_units}回`)
      const state = await request<GameState>('/api/my-progress/game')
      setGame(state)
    } catch (e) {
      setError(e instanceof Error ? e.message : '報酬を反映できませんでした。')
    } finally {
      setCollecting(false)
    }
  }

  const saveSettings = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await request<{ version: number; effective_from: string }>('/api/my-progress/game/reward-settings', {
        method: 'PUT', body: JSON.stringify({ rules }),
      })
      setNotice(`設定バージョン ${result.version} を保存しました。${result.effective_from}（JST）から有効になります。`)
      const config = await request<Settings>('/api/my-progress/game/reward-settings')
      setSettings(config)
      setRules(config.rules)
    } catch (e) {
      setError(e instanceof Error ? e.message : '設定を保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  const addRule = () => setRules(current => [...current, {
    source_type: 'habit', source_key: settings?.habits.find(h => h.active)?.id.toString() ?? '',
    resource_code: settings?.resources[0]?.code ?? 'wood', amount: 1,
    calculation: 'fixed', unit_size: 10, enabled: true,
  }])
  const updateRule = (index: number, patch: Partial<Rule>) => setRules(current => current.map((rule, i) => i === index ? { ...rule, ...patch } : rule))
  const removeRule = (index: number) => setRules(current => current.filter((_, i) => i !== index))

  if (loading) return <div className="game-page"><div className="game-loading">街のデータを準備しています…</div></div>

  return <div className="game-page">
    <div className="game-heading">
      <div><p>MYPROGRESS WORLD</p><h1>活動が育てる、あなたの街。</h1><span>日々の記録を資源に変えて、少しずつ街を発展させましょう。</span></div>
      <button className="game-collect" onClick={collect} disabled={collecting}>{collecting ? '反映中…' : '↻ 活動記録を反映'}</button>
    </div>
    {error && <div className="game-error">{error}<button onClick={() => void load()}>再読み込み</button></div>}
    {notice && <div className="game-notice">{notice}</div>}
    <section className="game-resources">
      {(game?.resources ?? []).map(resource => <article className="game-resource" key={resource.code}>
        <span>{resourceIcons[resource.code] ?? '◆'}</span><div><small>{resource.name}</small><b>{resource.amount.toLocaleString('ja-JP')}</b></div>
      </article>)}
    </section>
    <div className="game-tabs">
      <button className={tab === 'world' ? 'selected' : ''} onClick={() => setTab('world')}>街を眺める</button>
      <button className={tab === 'settings' ? 'selected' : ''} onClick={() => setTab('settings')}>報酬設定</button>
    </div>
    {tab === 'world' ? <div className="world-layout">
      <section className="world-card">
        <div className="world-card-heading"><div><h2>あなたの街</h2><p>土地は活動とゲーム内の進行に応じて広げていきます。</p></div><span>WORLD 01</span></div>
        <div className="world-grid" role="img" aria-label="街の土地マップ">
          {(game?.plots ?? []).map(plot => <div key={plot.id} className={`world-plot ${plot.unlocked ? 'unlocked' : 'locked'}`}>
            {plot.unlocked ? <><span className="plot-decoration">{plot.x === 2 && plot.y === 2 ? '🏡' : '🌳'}</span><small>{plot.x === 2 && plot.y === 2 ? 'はじまりの土地' : '空き地'}</small></> : <span className="plot-lock">🔒</span>}
          </div>)}
        </div>
        <p className="world-caption">現在は中央の土地からスタートします。土地解放・建物配置は次の開発段階で追加します。</p>
      </section>
      <aside className="world-card world-guide">
        <h2>街づくりの進め方</h2>
        <ol><li><b>活動を記録する</b><span>YouTubeの視聴や習慣記録が街の資源になります。</span></li><li><b>報酬を設定する</b><span>どのタグ・習慣から何を得るか決められます。</span></li><li><b>資源を集める</b><span>ゲームを開くと未処理の活動を反映します。</span></li><li><b>街を発展させる</b><span>資源を使った建築や土地拡張を追加予定です。</span></li></ol>
        <div className="game-building-list"><h3>建物図鑑</h3>{(game?.buildings ?? []).map(building => <div key={building.code}><span>{buildingIcons[building.code] ?? '🏛️'}</span><div><b>{building.name}</b><small>{building.description}</small></div></div>)}</div>
      </aside>
    </div> : <section className="game-card reward-settings">
      <div className="game-card-heading"><div><h2>活動と資源の対応</h2><p>タグ・習慣ごとに、獲得する資源と量を設定します。</p></div><span>{settings?.effective_from ? `現行 v${settings.version} / ${settings.effective_from}適用` : '未設定'}</span></div>
      <div className="reward-rules">
        {rules.map((rule, index) => {
          const options = rule.source_type === 'habit'
            ? (settings?.habits ?? []).map(h => ({ value: String(h.id), label: h.name }))
            : (settings?.youtube_tags ?? []).map(tag => ({ value: tag, label: tag }))
          return <div className="reward-rule" key={index}>
            <label>活動の種類<select value={rule.source_type} onChange={e => updateRule(index, { source_type: e.target.value as Rule['source_type'], source_key: '' })}><option value="habit">習慣</option><option value="youtube_tag">YouTubeタグ</option></select></label>
            <label>対象<select value={rule.source_key} onChange={e => updateRule(index, { source_key: e.target.value })}><option value="">選択してください</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            <label>資源<select value={rule.resource_code} onChange={e => updateRule(index, { resource_code: e.target.value })}>{(settings?.resources ?? []).map(resource => <option key={resource.code} value={resource.code}>{resource.name}</option>)}</select></label>
            <label>報酬量<input type="number" min="0" step="1" value={rule.amount} onChange={e => updateRule(index, { amount: Math.max(0, Number(e.target.value)) })}/></label>
            <label>計算方法<select value={rule.calculation} onChange={e => updateRule(index, { calculation: e.target.value as Rule['calculation'] })}><option value="fixed">記録1件につき固定</option><option value="per_unit">記録量に応じる</option></select></label>
            {rule.calculation === 'per_unit' && <label>何分・何回ごと<input type="number" min="1" step="1" value={rule.unit_size} onChange={e => updateRule(index, { unit_size: Math.max(1, Number(e.target.value)) })}/></label>}
            <label className="rule-enabled"><input type="checkbox" checked={rule.enabled} onChange={e => updateRule(index, { enabled: e.target.checked })}/> 有効</label>
            <button className="rule-remove" onClick={() => removeRule(index)}>削除</button>
          </div>
        })}
        {rules.length === 0 && <div className="game-empty">報酬ルールはまだありません。ルールを追加して活動を資源に変えましょう。</div>}
      </div>
      <div className="reward-actions"><button className="game-add-rule" onClick={addRule}>＋ ルールを追加</button><button className="game-save" onClick={saveSettings} disabled={saving}>{saving ? '保存中…' : '設定を保存'}</button></div>
      <p className="game-help">設定変更は翌日（日本時間）から適用されます。変更前の日付の活動には、その日に有効だった設定が使われます。処理済みの報酬は変更されません。</p>
    </section>}
  </div>
}
