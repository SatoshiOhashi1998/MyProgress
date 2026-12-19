import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type Habit = { id: number; name: string; is_active: boolean }
type HabitRecord = {
  id: number; habit_id: number; habit_name: string; date: string
  duration_minutes: number; record_type?: 'duration' | 'count'; count_value?: number | null
  value?: number; memo?: string
}
type ApiBody<T> = { data?: T; error?: string; message?: string }

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
type PeriodMode = 'week' | 'month' | 'custom'
const dateText = (value: Date) => [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-')
const dateOf = (value: string) => { const [year, month, day] = value.split('-').map(Number); return new Date(year, month - 1, day) }
const weekStart = (value: Date) => { const date = new Date(value); date.setDate(date.getDate() - (date.getDay() + 6) % 7); return date }
const weekEnd = (value: Date) => { const date = weekStart(value); date.setDate(date.getDate() + 6); return date }
const monthStart = (value: Date) => new Date(value.getFullYear(), value.getMonth(), 1)
const monthEnd = (value: Date) => new Date(value.getFullYear(), value.getMonth() + 1, 0)
const periodLabel = (start: string, end: string) => {
  const from = dateOf(start), to = dateOf(end)
  return `${from.getFullYear()}年${from.getMonth() + 1}月${from.getDate()}日 — ${to.getFullYear() === from.getFullYear() ? '' : to.getFullYear() + '年'}${to.getMonth() + 1}月${to.getDate()}日`
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  })
  const body = await response.json() as ApiBody<T>
  if (!response.ok || body.data === undefined) throw new Error(body.error || 'APIエラー (' + response.status + ')')
  return body.data
}

export default function HabitPage() {
  const today = useMemo(() => new Date(), [])
  const [mode, setMode] = useState<PeriodMode>('week')
  const [start, setStart] = useState(dateText(weekStart(today)))
  const [end, setEnd] = useState(dateText(weekEnd(today)))
  const [habits, setHabits] = useState<Habit[]>([])
  const [records, setRecords] = useState<HabitRecord[]>([])
  const [habitName, setHabitName] = useState('')
  const [editingHabitId, setEditingHabitId] = useState<number | null>(null)
  const [habitId, setHabitId] = useState('')
  const [recordDate, setRecordDate] = useState(dateText(new Date()))
  const [recordType, setRecordType] = useState<'duration' | 'count'>('duration')
  const [recordValue, setRecordValue] = useState('30')
  const [memo, setMemo] = useState('')
  const [editingRecordId, setEditingRecordId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [collapsedHabits, setCollapsedHabits] = useState<Set<string>>(() => new Set())
  const [selectedHabitId, setSelectedHabitId] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [habitData, recordData] = await Promise.all([
        request<{ habits: Habit[] }>('/api/my-progress/habits?include_inactive=true'),
        request<{ records: HabitRecord[] }>('/api/my-progress/habit-records?start=' + start + '&end=' + end),
      ])
      setHabits(habitData.habits)
      setRecords(recordData.records)
      setHabitId(current => current && habitData.habits.some(h => String(h.id) === current && h.is_active)
        ? current
        : String(habitData.habits.find(h => h.is_active)?.id ?? ''))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'データ取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [start, end])

  useEffect(() => { void load() }, [load])

  const submitHabit = async (event: FormEvent) => {
    event.preventDefault()
    if (!habitName.trim()) return
    try {
      if (editingHabitId === null) {
        await request('/api/my-progress/habits', { method: 'POST', body: JSON.stringify({ name: habitName }) })
        setNotice('習慣を登録しました')
      } else {
        await request('/api/my-progress/habits/' + editingHabitId, { method: 'PUT', body: JSON.stringify({ name: habitName }) })
        setNotice('習慣名を変更しました')
      }
      setHabitName('')
      setEditingHabitId(null)
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '習慣を保存できませんでした') }
  }

  const editHabit = (habit: Habit) => {
    setEditingHabitId(habit.id)
    setHabitName(habit.name)
  }

  const deleteHabit = async (habit: Habit) => {
    if (!window.confirm('「' + habit.name + '」を削除しますか？過去の記録は保持されます。')) return
    try {
      await request('/api/my-progress/habits/' + habit.id, { method: 'DELETE' })
      setNotice('習慣を削除しました')
      if (editingHabitId === habit.id) { setEditingHabitId(null); setHabitName('') }
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '習慣を削除できませんでした') }
  }

  const resetRecordForm = () => {
    setEditingRecordId(null)
    setRecordType('duration')
    setRecordValue('30')
    setMemo('')
  }

  const submitRecord = async (event: FormEvent) => {
    event.preventDefault()
    if (!habitId || !recordDate || !recordValue || Number(recordValue) <= 0) return
    const payload = { habit_id: Number(habitId), date: recordDate, record_type: recordType, value: Number(recordValue), memo }
    try {
      if (editingRecordId === null) {
        await request('/api/my-progress/habit-records', { method: 'POST', body: JSON.stringify(payload) })
        setNotice('習慣記録を登録しました')
      } else {
        await request('/api/my-progress/habit-records/' + editingRecordId, { method: 'PUT', body: JSON.stringify(payload) })
        setNotice('習慣記録を更新しました')
      }
      resetRecordForm()
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '記録を保存できませんでした') }
  }

  const editRecord = (record: HabitRecord) => {
    const type = record.record_type ?? 'duration'
    setEditingRecordId(record.id)
    setHabitId(String(record.habit_id))
    setRecordDate(record.date)
    setRecordType(type)
    setRecordValue(String(record.value ?? (type === 'count' ? record.count_value : record.duration_minutes) ?? 1))
    setMemo(record.memo ?? '')
  }

  const deleteRecord = async (record: HabitRecord) => {
    if (!window.confirm('この習慣記録を削除しますか？')) return
    try {
      await request('/api/my-progress/habit-records/' + record.id, { method: 'DELETE' })
      setNotice('習慣記録を削除しました')
      if (editingRecordId === record.id) resetRecordForm()
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '記録を削除できませんでした') }
  }

  const exportWeek = async () => {
    try {
      const result = await request<{ file_name: string }>('/api/my-progress/habits/export', {
        method: 'POST', body: JSON.stringify({ date: start }),
      })
      setNotice(result.file_name + ' を更新しました')
    } catch (e) { setError(e instanceof Error ? e.message : 'Weekly Noteを更新できませんでした') }
  }

  const activeHabits = habits.filter(h => h.is_active)

  const recordsByHabit = useMemo(() => {
    const grouped = new Map<string, HabitRecord[]>()
    records.forEach(record => {
      const group = grouped.get(record.habit_name) ?? []
      group.push(record)
      grouped.set(record.habit_name, group)
    })
    return [...grouped.entries()].sort(([nameA], [nameB]) => nameA.localeCompare(nameB, 'ja'))
  }, [records])

  const habitOptions = useMemo(() => {
    const unique = new Map<number, string>()
    records.forEach(record => unique.set(record.habit_id, record.habit_name))
    return [...unique.entries()].sort((a, b) => a[1].localeCompare(b[1], 'ja'))
  }, [records])
  const activeChartHabitId = habitOptions.some(([id]) => String(id) === selectedHabitId)
    ? Number(selectedHabitId)
    : habitOptions[0]?.[0]
  const chartRecords = records.filter(record => record.habit_id === activeChartHabitId)
  const chartType = chartRecords[0]?.record_type ?? 'duration'
  const chartDaily = (() => {
    const totals = chartRecords.reduce((daily, record) => {
      const value = record.value ?? (chartType === 'count' ? record.count_value : record.duration_minutes) ?? 0
      daily.set(record.date, (daily.get(record.date) ?? 0) + value)
      return daily
    }, new Map<string, number>())
    const days: [string, number][] = []
    const cursor = dateOf(start)
    const last = dateOf(end)
    while (cursor <= last) {
      const date = dateText(cursor)
      days.push([date, totals.get(date) ?? 0])
      cursor.setDate(cursor.getDate() + 1)
    }
    return days
  })()
  const chartTotal = chartDaily.reduce((sum, [, value]) => sum + value, 0)
  const chartDays = chartDaily.filter(([, value]) => value > 0).length
  const chartMax = Math.max(1, ...chartDaily.map(([, value]) => value))

  const changeMode = (nextMode: PeriodMode) => {
    setMode(nextMode)
    const date = dateOf(start)
    if (nextMode === 'week') { setStart(dateText(weekStart(date))); setEnd(dateText(weekEnd(date))) }
    else if (nextMode === 'month') { setStart(dateText(monthStart(date))); setEnd(dateText(monthEnd(date))) }
  }

  const shiftPeriod = (amount: number) => {
    const date = dateOf(start)
    if (mode === 'week') { date.setDate(date.getDate() + amount * 7); setStart(dateText(weekStart(date))); setEnd(dateText(weekEnd(date))) }
    else if (mode === 'month') { date.setMonth(date.getMonth() + amount); setStart(dateText(monthStart(date))); setEnd(dateText(monthEnd(date))) }
  }

  const changeRange = (nextStart: string, nextEnd: string) => {
    if (nextStart && nextEnd && nextStart <= nextEnd) { setStart(nextStart); setEnd(nextEnd) }
  }

  const toggleHabitRecords = (habitName: string) => {
    setCollapsedHabits(current => {
      const next = new Set(current)
      if (next.has(habitName)) next.delete(habitName)
      else next.add(habitName)
      return next
    })
  }

  return <div className="content habit-content">
    <div className="heading">
      <div><p>DAILY ROUTINE</p><h1>習慣記録</h1><small>習慣と日々の取り組みを管理します。</small></div>
    </div>
    <section className="period habit-period">
      <div className="tabs">{(['week', 'month', 'custom'] as PeriodMode[]).map((item, index) => <button key={item} className={mode === item ? 'chosen' : ''} onClick={() => changeMode(item)}>{['週', '月', '日付指定'][index]}</button>)}</div>
      {mode === 'custom' ? <div className="date-range"><label>開始日<input type="date" value={start} max={end} onChange={e => changeRange(e.target.value, end)} /></label><span>〜</span><label>終了日<input type="date" value={end} min={start} onChange={e => changeRange(start, e.target.value)} /></label></div> : <div className="period-nav"><button onClick={() => shiftPeriod(-1)}>‹</button><b>{periodLabel(start, end)}</b><button onClick={() => shiftPeriod(1)}>›</button></div>}
      <button className="primary-button" onClick={() => void exportWeek()}>Weekly Noteへ出力</button>
    </section>
    {error && <div className="habit-alert">{error}</div>}
    {notice && <div className="habit-notice">{notice}</div>}
    <div className="habit-columns">
      <section className="panel habit-management-panel">
        <div className="panel-title"><div><h2>習慣の管理</h2><small>習慣名を登録・変更・削除できます</small></div><span>{activeHabits.length} HABITS</span></div>
        <form className="habit-form" onSubmit={submitHabit}>
          <label>習慣名<input value={habitName} maxLength={100} onChange={e => setHabitName(e.target.value)} placeholder="例：筋トレ" /></label>
          <div className="habit-actions">
            <button className="primary-button" type="submit">{editingHabitId === null ? '登録' : '変更を保存'}</button>
            {editingHabitId !== null && <button type="button" onClick={() => { setEditingHabitId(null); setHabitName('') }}>キャンセル</button>}
          </div>
        </form>
        <aside className="habit-management-sidebar" aria-label="登録済み習慣一覧">
          <div className="habit-list">
            {activeHabits.length === 0 ? <p className="empty">習慣はまだ登録されていません。</p> : activeHabits.map(habit => <div className={'habit-row' + (editingHabitId === habit.id ? ' selected' : '')} key={habit.id}>
              <span><b>{habit.name}</b></span>
              <div><button type="button" onClick={() => editHabit(habit)}>編集</button><button type="button" className="danger-text" onClick={() => void deleteHabit(habit)}>削除</button></div>
            </div>)}
          </div>
        </aside>
      </section>
      <section className="panel">
        <div className="panel-title"><div><h2>習慣を記録</h2><small>同じ習慣・同じ日付に複数回登録できます</small></div></div>
        <form className="habit-form" onSubmit={submitRecord}>
          <label>習慣<select value={habitId} onChange={e => setHabitId(e.target.value)} required>
            <option value="">習慣を選択</option>
            {habits.filter(h => h.is_active || (editingRecordId !== null && h.id === Number(habitId))).map(h => <option value={h.id} key={h.id}>{h.name}</option>)}
          </select></label>
          <label>日付<input type="date" value={recordDate} onChange={e => setRecordDate(e.target.value)} required /></label>
          <label>記録方法<select value={recordType} onChange={e => { setRecordType(e.target.value as 'duration' | 'count'); setRecordValue(e.target.value === 'count' ? '1' : '30') }}>
            <option value="duration">所要時間</option><option value="count">回数</option>
          </select></label>
          <label>{recordType === 'duration' ? '所要時間（分）' : '回数'}<input type="number" min="1" step="1" value={recordValue} onChange={e => setRecordValue(e.target.value)} required /></label>
          <label>メモ（任意）<textarea value={memo} maxLength={2000} rows={3} onChange={e => setMemo(e.target.value)} placeholder="取り組み内容や気づいたことなど" /></label>
          <div className="habit-actions">
            <button className="primary-button" type="submit" disabled={!activeHabits.length}>{editingRecordId === null ? '記録する' : '記録を更新'}</button>
            {editingRecordId !== null && <button type="button" onClick={resetRecordForm}>キャンセル</button>}
          </div>
        </form>
      </section>
    </div>
    <section className="panel habit-analytics">
      <div className="panel-title">
        <div><h2>習慣の取り組み推移</h2><small>習慣ごとの日別実績をグラフで確認できます</small></div>
        <label className="habit-chart-select">表示する習慣
          <select value={activeChartHabitId === undefined ? '' : String(activeChartHabitId)} onChange={event => setSelectedHabitId(event.target.value)} disabled={!habitOptions.length}>
            {habitOptions.length === 0 ? <option value="">記録なし</option> : habitOptions.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>
      </div>
      {chartRecords.length === 0 ? <div className="empty">この期間の習慣記録はありません。</div> : <>
        <div className="metrics habit-chart-metrics">
          <article className="metric"><div className="metric-head"><span>記録回数</span><i>▣</i></div><strong>{chartRecords.length.toLocaleString('ja-JP')} 回</strong><small>指定期間内の記録件数</small></article>
          <article className="metric"><div className="metric-head"><span>{chartType === 'count' ? '合計回数' : '合計時間'}</span><i>{chartType === 'count' ? '✓' : '◷'}</i></div><strong>{chartTotal.toLocaleString('ja-JP')} {chartType === 'count' ? '回' : '分'}</strong><small>{chartType === 'duration' ? '取り組み時間の合計' : '取り組み回数の合計'}</small></article>
          <article className="metric"><div className="metric-head"><span>取り組んだ日数</span><i>▦</i></div><strong>{chartDays.toLocaleString('ja-JP')} 日</strong><small>記録がある日</small></article>
        </div>
        <div className="panel-title habit-chart-heading"><div><h3>日別の{chartType === 'count' ? '回数' : '取り組み時間'}</h3><small>{periodLabel(start, end)}</small></div><span>{chartType === 'count' ? '回 / 日' : '分 / 日'}</span></div>
        <div className="habit-chart">
          {chartDaily.map(([date, value]) => <div className="habit-chart-col" key={date} title={`${date}: ${value}${chartType === 'count' ? '回' : '分'}`}>
            <span>{value.toLocaleString('ja-JP')}</span>
            <div className="habit-chart-track"><i style={{ height: `${Math.max(4, value / chartMax * 100)}%` }} /></div>
            <small>{date.slice(5).replace('-', '/')}</small>
          </div>)}
        </div>
      </>}
    </section>
    <section className="panel">
      <div className="panel-title"><div><h2>記録一覧</h2><small>{start} 〜 {end}</small></div><span>{records.length} RECORDS</span></div>
      {loading ? <div className="loading">読み込み中…</div> : records.length === 0 ? <div className="empty">この期間の習慣記録はありません。</div> : <div className="habit-record-groups">
        {recordsByHabit.map(([habitName, habitRecords]) => {
          const collapsed = collapsedHabits.has(habitName)
          return <section className="habit-record-group" key={habitName}>
            <button className="habit-record-group-heading" type="button" aria-expanded={!collapsed} onClick={() => toggleHabitRecords(habitName)}>
              <span><b>{habitName}</b><small>{habitRecords.length} 件</small></span>
              <span className="habit-record-group-toggle">{collapsed ? '表示する　＋' : '非表示にする　−'}</span>
            </button>
            {!collapsed && <div className="habit-record-list">
              {habitRecords.map(record => {
                const type = record.record_type ?? 'duration'
                const value = record.value ?? (type === 'count' ? record.count_value : record.duration_minutes)
                return <div className="habit-record-row" key={record.id}>
                  <div className="habit-record-main"><span>{record.date}</span><strong>{value}{type === 'count' ? '回' : '分'}</strong>{record.memo && <small>{record.memo}</small>}</div>
                  <div><button onClick={() => editRecord(record)}>編集</button><button className="danger-text" onClick={() => void deleteRecord(record)}>削除</button></div>
                </div>
              })}
            </div>}
          </section>
        })}
      </div>}
    </section>
  </div>
}
