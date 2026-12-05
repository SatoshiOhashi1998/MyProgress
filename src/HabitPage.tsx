import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type Habit = { id: number; name: string; is_active: boolean }
type HabitRecord = { id: number; habit_id: number; habit_name: string; date: string; duration_minutes: number }
type ApiBody<T> = { data?: T; error?: string; message?: string }

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const dateText = (value: Date) => [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-')
const weekRange = (value: string) => {
  const date = new Date(value + 'T00:00:00')
  date.setDate(date.getDate() - (date.getDay() + 6) % 7)
  const start = dateText(date)
  date.setDate(date.getDate() + 6)
  return { start, end: dateText(date) }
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
  const [anchor, setAnchor] = useState(dateText(new Date()))
  const period = useMemo(() => weekRange(anchor), [anchor])
  const [habits, setHabits] = useState<Habit[]>([])
  const [records, setRecords] = useState<HabitRecord[]>([])
  const [habitName, setHabitName] = useState('')
  const [editingHabitId, setEditingHabitId] = useState<number | null>(null)
  const [habitId, setHabitId] = useState('')
  const [recordDate, setRecordDate] = useState(dateText(new Date()))
  const [duration, setDuration] = useState('30')
  const [editingRecordId, setEditingRecordId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [habitData, recordData] = await Promise.all([
        request<{ habits: Habit[] }>('/api/my-progress/habits?include_inactive=true'),
        request<{ records: HabitRecord[] }>('/api/my-progress/habit-records?start=' + period.start + '&end=' + period.end),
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
  }, [period.start, period.end])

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

  const submitRecord = async (event: FormEvent) => {
    event.preventDefault()
    if (!habitId || !recordDate || !duration) return
    const payload = { habit_id: Number(habitId), date: recordDate, duration_minutes: Number(duration) }
    try {
      if (editingRecordId === null) {
        await request('/api/my-progress/habit-records', { method: 'POST', body: JSON.stringify(payload) })
        setNotice('習慣記録を登録しました')
      } else {
        await request('/api/my-progress/habit-records/' + editingRecordId, { method: 'PUT', body: JSON.stringify(payload) })
        setNotice('習慣記録を更新しました')
      }
      setEditingRecordId(null)
      setDuration('30')
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '記録を保存できませんでした') }
  }

  const editRecord = (record: HabitRecord) => {
    setEditingRecordId(record.id)
    setHabitId(String(record.habit_id))
    setRecordDate(record.date)
    setDuration(String(record.duration_minutes))
  }

  const deleteRecord = async (record: HabitRecord) => {
    if (!window.confirm('この習慣記録を削除しますか？')) return
    try {
      await request('/api/my-progress/habit-records/' + record.id, { method: 'DELETE' })
      setNotice('習慣記録を削除しました')
      if (editingRecordId === record.id) setEditingRecordId(null)
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : '記録を削除できませんでした') }
  }

  const exportWeek = async () => {
    try {
      const result = await request<{ file_name: string }>('/api/my-progress/habits/export', {
        method: 'POST', body: JSON.stringify({ date: anchor }),
      })
      setNotice(result.file_name + ' を更新しました')
    } catch (e) { setError(e instanceof Error ? e.message : 'Weekly Noteを更新できませんでした') }
  }

  const activeHabits = habits.filter(h => h.is_active)

  return <div className="content habit-content">
    <div className="heading">
      <div><p>DAILY ROUTINE</p><h1>習慣記録</h1><small>習慣と日々の取り組み時間を管理します。</small></div>
    </div>
    <section className="period habit-period">
      <label>対象週の日付<input type="date" value={anchor} onChange={e => setAnchor(e.target.value)} /></label>
      <b>{period.start} 〜 {period.end}</b>
      <button className="primary-button" onClick={() => void exportWeek()}>Weekly Noteへ出力</button>
    </section>
    {error && <div className="habit-alert">{error}</div>}
    {notice && <div className="habit-notice">{notice}</div>}
    <div className="habit-columns">
      <section className="panel">
        <div className="panel-title"><div><h2>習慣の管理</h2><small>習慣名を登録・変更・削除できます</small></div></div>
        <form className="habit-form" onSubmit={submitHabit}>
          <label>習慣名<input value={habitName} maxLength={100} onChange={e => setHabitName(e.target.value)} placeholder="例：筋トレ" /></label>
          <div className="habit-actions">
            <button className="primary-button" type="submit">{editingHabitId === null ? '登録' : '変更を保存'}</button>
            {editingHabitId !== null && <button type="button" onClick={() => { setEditingHabitId(null); setHabitName('') }}>キャンセル</button>}
          </div>
        </form>
        <div className="habit-list">
          {habits.length === 0 ? <p className="empty">習慣はまだ登録されていません。</p> : habits.map(habit => <div className={'habit-row ' + (habit.is_active ? '' : 'inactive')} key={habit.id}>
            <span><b>{habit.name}</b>{!habit.is_active && <small>削除済み</small>}</span>
            {habit.is_active && <div><button onClick={() => editHabit(habit)}>編集</button><button className="danger-text" onClick={() => void deleteHabit(habit)}>削除</button></div>}
          </div>)}
        </div>
      </section>
      <section className="panel">
        <div className="panel-title"><div><h2>習慣を記録</h2><small>同じ習慣・同じ日付に複数回登録できます</small></div></div>
        <form className="habit-form" onSubmit={submitRecord}>
          <label>習慣<select value={habitId} onChange={e => setHabitId(e.target.value)} required>
            <option value="">習慣を選択</option>
            {habits.filter(h => h.is_active || (editingRecordId !== null && h.id === Number(habitId))).map(h => <option value={h.id} key={h.id}>{h.name}{h.is_active ? '' : '（削除済み）'}</option>)}
          </select></label>
          <label>日付<input type="date" value={recordDate} onChange={e => setRecordDate(e.target.value)} required /></label>
          <label>取り組んだ時間（分）<input type="number" min="1" step="1" value={duration} onChange={e => setDuration(e.target.value)} required /></label>
          <div className="habit-actions">
            <button className="primary-button" type="submit" disabled={!activeHabits.length}>{editingRecordId === null ? '記録する' : '記録を更新'}</button>
            {editingRecordId !== null && <button type="button" onClick={() => { setEditingRecordId(null); setDuration('30') }}>キャンセル</button>}
          </div>
        </form>
      </section>
    </div>
    <section className="panel">
      <div className="panel-title"><div><h2>記録一覧</h2><small>{period.start} 〜 {period.end}</small></div><span>{records.length} RECORDS</span></div>
      {loading ? <div className="loading">読み込み中…</div> : records.length === 0 ? <div className="empty">この週の習慣記録はありません。</div> : <div className="habit-record-list">
        {records.map(record => <div className="habit-record-row" key={record.id}>
          <div><b>{record.habit_name}</b><span>{record.date}</span><strong>{record.duration_minutes}分</strong></div>
          <div><button onClick={() => editRecord(record)}>編集</button><button className="danger-text" onClick={() => void deleteRecord(record)}>削除</button></div>
        </div>)}
      </div>}
    </section>
  </div>
}
