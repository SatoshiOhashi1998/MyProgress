import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './App.css'
import HabitPage from './HabitPage'
import GamePage from './GamePage'

type Mode = 'day' | 'week' | 'month' | 'custom'
type Summary = { view_count: number; estimated_watch_seconds: number; watched_video_count: number; watched_days: number; unknown_duration_view_count: number }
type Daily = { date: string; view_count: number; estimated_watch_seconds: number }
type Tag = Summary & { tag: string; channel_count: number; video_count: number }
type Video = { video_id: string; title: string; channel_id: string | null; channel_title: string | null; published_at: string | null; duration_seconds: number | null; thumbnail_url: string | null; view_count: number; estimated_watch_seconds: number; unknown_duration_view_count: number; daily: { date: string; view_count: number }[] }
type Overview = { period: { start: string; end: string }; summary: Summary; daily: Daily[]; tags: Tag[] }
type TagDetail = { tag: string; period: { start: string; end: string }; channel_count: number; video_count: number; summary: Summary; daily: Daily[]; videos: Video[] }
type VideoDetail = { period: { start: string; end: string }; video: Video; summary: Summary; daily: Daily[] }
type WatchLaterVideo = { videoId: string; title: string; channelName: string; thumbnailUrl: string; videoUrl: string; addedAt: string }
type WatchLaterApi = { success?: boolean; data?: WatchLaterVideo[] | { videos?: WatchLaterVideo[] }; error?: string; message?: string }
type HabitRecord = { id: number; habit_id: number; habit_name: string; date: string; duration_minutes: number }
type HabitSummary = { records: HabitRecord[] }
type Api<T> = { data?: T; error?: string }

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const fmtDate = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
const dateOf = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const weekStart = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x }
const weekEnd = (d: Date) => { const x = weekStart(d); x.setDate(x.getDate() + 6); return x }
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const monthEnd = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0)
const periodLabel = (s: string, e: string) => { const a = dateOf(s), b = dateOf(e); return `${a.getFullYear()}年${a.getMonth()+1}月${a.getDate()}日 — ${b.getFullYear()===a.getFullYear()?'':b.getFullYear()+'年'}${b.getMonth()+1}月${b.getDate()}日` }
const number = (n?: number) => (n ?? 0).toLocaleString('ja-JP')
const duration = (n?: number | null) => { if (n == null || !Number.isFinite(n)) return '—'; const h = Math.floor(n/3600), m = Math.floor(n%3600/60), s = Math.round(n%60); return h ? `${h}時間${m}分` : m ? `${m}分` : `${s}秒` }
const shortDate = (s: string) => { const d = dateOf(s); return `${d.getMonth()+1}/${d.getDate()}` }

async function api<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(API_BASE + path, { signal, headers: { Accept: 'application/json' } })
  const body = await res.json() as Api<T>
  if (!res.ok || !body.data) throw new Error(body.error || `APIエラー (${res.status})`)
  return body.data
}

function Metric({ label, value, note, icon }: { label: string; value: string; note: string; icon: string }) {
  return <article className="metric"><div className="metric-head"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></article>
}
function Chart({ data }: { data: Daily[] }) {
  if (!data.length) return <div className="empty">この期間の視聴記録はありません</div>
  const max = Math.max(1, ...data.map(x => x.view_count))
  return <div className="chart">{data.map(x => <div className="bar-col" key={x.date} title={`${x.date}: ${x.view_count}回`}><span>{x.view_count || ''}</span><div className="bar-bg"><div className="bar" style={{height:`${x.view_count ? Math.max(4, x.view_count/max*100) : 0}%`}} /></div><small>{shortDate(x.date)}</small></div>)}</div>
}
function Period({ mode, start, end, setMode, setRange, shift }: { mode: Mode; start: string; end: string; setMode: (m: Mode)=>void; setRange: (s:string,e:string)=>void; shift:(n:number)=>void }) {
  return <section className="period">
    <div className="tabs">{(['day','week','month','custom'] as Mode[]).map((m,i)=><button key={m} className={mode===m?'chosen':''} onClick={()=>setMode(m)}>{['日','週','月','日付指定'][i]}</button>)}</div>
    {mode==='custom' ? <div className="date-range"><label>開始日<input type="date" value={start} max={end} onChange={e=>setRange(e.target.value,end)} /></label><span>〜</span><label>終了日<input type="date" value={end} min={start} onChange={e=>setRange(start,e.target.value)} /></label></div> : <div className="period-nav"><button onClick={()=>shift(-1)}>‹</button><b>{periodLabel(start,end)}</b><button onClick={()=>shift(1)}>›</button></div>}
  </section>
}
function VideoCard({ video, open }: { video: Video; open:()=>void }) {
  return <button className="video-card" onClick={open}><div className="thumb">{video.thumbnail_url?<img src={video.thumbnail_url} alt="" loading="lazy"/>:<span>NO IMAGE</span>}{video.duration_seconds!=null&&<i>{duration(video.duration_seconds)}</i>}</div><div className="video-info"><b>{video.title}</b><small>{video.channel_title || 'チャンネル不明'}</small><div><strong>{number(video.view_count)} 回</strong><strong>{duration(video.estimated_watch_seconds)}</strong></div></div></button>
}

export default function App() {
  const today = useMemo(()=>new Date(),[])
  const [mode,setMode] = useState<Mode>('week')
  const [start,setStart] = useState(fmtDate(weekStart(today)))
  const [end,setEnd] = useState(fmtDate(weekEnd(today)))
  const location = useLocation()
  const navigate = useNavigate()
  const routeParts = location.pathname.split('/').filter(Boolean)
  const page = routeParts[0] === 'game' ? 'game' : routeParts[0] === 'habits' ? 'habits' : routeParts[0] === 'youtube' && routeParts[1] === 'tags' && routeParts[2] ? 'tag' : routeParts[0] === 'youtube' && routeParts[1] === 'videos' && routeParts[2] ? 'video' : routeParts[0] === 'youtube' ? 'youtube' : 'dashboard'
  const tag = page === 'tag' ? decodeURIComponent(routeParts[2]) : ''
  const videoId = page === 'video' ? decodeURIComponent(routeParts[2]) : ''
  const [overview,setOverview] = useState<Overview|null>(null)
  const [habitRecords,setHabitRecords] = useState<HabitRecord[]>([])
  const [tagDetail,setTagDetail] = useState<TagDetail|null>(null)
  const [videoDetail,setVideoDetail] = useState<VideoDetail|null>(null)
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const [watchLaterStatus,setWatchLaterStatus] = useState<'loading'|'idle'|'saving'|'saved'|'error'>('loading')
  const [watchLaterError,setWatchLaterError] = useState('')
  const query = `start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`

  useEffect(() => {
    const title = page === 'dashboard' || page === 'youtube'
      ? `MyProgress${page === 'youtube' ? ' - YouTube視聴記録' : ''}`
      : page === 'habits'
        ? 'MyProgress - 習慣記録'
        : page === 'tag'
        ? `MyProgress - ${tag}`
        : `MyProgress - ${videoDetail?.video.video_id === videoId ? videoDetail.video.title : '動画詳細'}`
    document.title = title
  }, [page, tag, videoId, videoDetail?.video.video_id, videoDetail?.video.title])


  const changeMode = (m:Mode) => { setMode(m); const d=new Date(); if(m==='day'){setStart(fmtDate(d));setEnd(fmtDate(d))} else if(m==='week'){setStart(fmtDate(weekStart(d)));setEnd(fmtDate(weekEnd(d)))} else if(m==='month'){setStart(fmtDate(monthStart(d)));setEnd(fmtDate(monthEnd(d)))} }
  const shift = (n:number) => { const d=dateOf(start); if(mode==='day'){d.setDate(d.getDate()+n);setStart(fmtDate(d));setEnd(fmtDate(d))} else if(mode==='week'){d.setDate(d.getDate()+7*n);setStart(fmtDate(weekStart(d)));setEnd(fmtDate(weekEnd(d)))} else if(mode==='month'){d.setMonth(d.getMonth()+n);setStart(fmtDate(monthStart(d)));setEnd(fmtDate(monthEnd(d)))} }
  const range = (s:string,e:string) => { if(s&&e&&s<=e){setStart(s);setEnd(e)} }
  const openTag = (t:string) => navigate(`/youtube/tags/${encodeURIComponent(t)}`)
  const openVideo = (id:string) => navigate(`/youtube/videos/${encodeURIComponent(id)}`, { state: { from: location.pathname } })
  const back = () => navigate(page === 'video' && typeof location.state?.from === 'string' ? location.state.from : '/youtube')

  const load = useCallback(async (signal:AbortSignal) => {
    if (page === 'habits') { setLoading(false); return }
    setLoading(true); setError('')
    try {
      if(page==='dashboard') {
        const [youtube, habits] = await Promise.all([
          api<Overview>(`/api/my-progress/youtube?${query}`,signal),
          api<HabitSummary>(`/api/my-progress/habit-records?${query}`,signal),
        ])
        setOverview(youtube)
        setHabitRecords(habits.records)
      } else if(page==='youtube') setOverview(await api<Overview>(`/api/my-progress/youtube?${query}`,signal))
      else if(page==='tag') setTagDetail(await api<TagDetail>(`/api/my-progress/youtube/tags/${encodeURIComponent(tag)}?${query}`,signal))
      else setVideoDetail(await api<VideoDetail>(`/api/my-progress/youtube/videos/${encodeURIComponent(videoId)}?${query}`,signal))
    } catch(e) { if(e instanceof DOMException&&e.name==='AbortError')return; setError(e instanceof Error?e.message:'データ取得に失敗しました') }
    finally { if(!signal.aborted)setLoading(false) }
  },[page,query,tag,videoId])
  useEffect(()=>{const c=new AbortController();void load(c.signal);return()=>c.abort()},[load])
  useEffect(() => {
    if (page !== 'video' || !videoDetail || videoDetail.video.video_id !== videoId) {
      setWatchLaterStatus('loading')
      setWatchLaterError('')
      return
    }
    const controller = new AbortController()
    setWatchLaterStatus('loading')
    setWatchLaterError('')
    fetch(API_BASE + '/api/watch-later', { signal: controller.signal, headers: { Accept: 'application/json' } })
      .then(async response => {
        const body = await response.json() as WatchLaterApi
        if (!response.ok || body.success === false) throw new Error(body.error || body.message || `APIエラー (${response.status})`)
        const videos = Array.isArray(body.data) ? body.data : body.data?.videos ?? []
        setWatchLaterStatus(videos.some(item => item.videoId === videoId) ? 'saved' : 'idle')
      })
      .catch(reason => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        setWatchLaterStatus('error')
        setWatchLaterError(reason instanceof Error ? reason.message : 'あとでみるの状態を取得できませんでした')
      })
    return () => controller.abort()
  }, [page, videoId, videoDetail?.video.video_id])

  const addToWatchLater = async () => {
    if (!videoDetail || videoDetail.video.video_id !== videoId || watchLaterStatus === 'saving' || watchLaterStatus === 'saved') return
    const video = videoDetail.video
    setWatchLaterStatus('saving')
    setWatchLaterError('')
    try {
      const response = await fetch(API_BASE + '/api/watch-later', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          videoId: video.video_id,
          title: video.title,
          channelName: video.channel_title || '',
          thumbnailUrl: video.thumbnail_url || `https://i.ytimg.com/vi/${video.video_id}/hqdefault.jpg`,
          videoUrl: `https://www.youtube.com/watch?v=${video.video_id}`,
          addedAt: new Date().toISOString(),
        }),
      })
      const body = await response.json() as WatchLaterApi
      if (!response.ok || body.success === false) throw new Error(body.error || body.message || `APIエラー (${response.status})`)
      setWatchLaterStatus('saved')
    } catch (reason) {
      setWatchLaterStatus('error')
      setWatchLaterError(reason instanceof Error ? reason.message : 'あとでみるへの登録に失敗しました')
    }
  }


  const summary = page==='youtube'?overview?.summary:page==='tag'?tagDetail?.summary:page==='video'?videoDetail?.summary:undefined
  const daily = page==='youtube'?overview?.daily:page==='tag'?tagDetail?.daily:videoDetail?.daily


  const habitMinutes = habitRecords.reduce((sum, record) => sum + record.duration_minutes, 0)
  const habitCount = habitRecords.length
  const habitNames = new Set(habitRecords.map(record => record.habit_name)).size
  const isDashboard = page === 'dashboard'

  return <div className="layout">
    <aside className="sidebar"><div className="brand"><span>M</span><div><b>MyProgress</b><small>ACTIVITY ANALYTICS</small></div></div><nav>
      <button className={page==='dashboard'?'active':''} onClick={()=>navigate('/')}>▦　ダッシュボード</button>
      <p>ANALYTICS</p>
      <button className={page==='youtube'||page==='tag'||page==='video'?'active':''} onClick={()=>navigate('/youtube')}>◷　YouTube視聴記録</button>
      <button className={page==='habits'?'active':''} onClick={()=>navigate('/habits')}>▣　習慣記録</button>
      <button className={page==='game'?'active':''} onClick={()=>navigate('/game')}>🏡　育成ゲーム</button>
    </nav><div className="connection"><i/> PersonalHub API<small>同一オリジン接続</small></div></aside>
    <main><header><span>MyProgress　/　<b>{isDashboard?'ダッシュボード':page==='youtube'?'YouTube視聴記録':page==='tag'?tag:page==='habits'?'習慣記録':'動画詳細'}</b></span><small><i/> {page === 'habits' ? 'Habit Tracking' : page === 'game' ? 'Activity Town' : 'Activity Analytics'}</small></header>
      {page === 'game' ? <GamePage /> : page === 'habits' ? <HabitPage /> : <div className="content">
        {isDashboard ? <>
          <div className="heading"><div><p>YOUR PROGRESS</p><h1>ダッシュボード</h1><small>日々の視聴と習慣の取り組みをまとめて確認できます。</small></div><span>{periodLabel(start,end)}</span></div>
          <Period mode={mode} start={start} end={end} setMode={changeMode} setRange={range} shift={shift}/>
          {error&&<div className="error"><b>データを取得できませんでした</b><span>{error}</span><button onClick={()=>navigate('/youtube')}>YouTube視聴記録へ</button></div>}
          {loading&&!overview&&<div className="loading">集計データを読み込んでいます…</div>}
          {overview&&<><section className="dashboard-section"><div className="section-heading"><h2>YouTube視聴</h2><button onClick={()=>navigate('/youtube')}>詳細を見る　→</button></div><div className="metrics">
            <Metric label="視聴回数" value={`${number(overview.summary.view_count)} 回`} note="指定期間内の合計" icon="▶"/>
            <Metric label="推定視聴時間" value={duration(overview.summary.estimated_watch_seconds)} note="動画時間 × 視聴回数" icon="◷"/>
            <Metric label="視聴した動画" value={`${number(overview.summary.watched_video_count)} 本`} note="1回以上視聴した動画" icon="▤"/>
            <Metric label="視聴した日数" value={`${number(overview.summary.watched_days)} 日`} note="視聴記録がある日" icon="▦"/>
          </div></section>
          <section className="dashboard-section"><div className="section-heading"><h2>習慣記録</h2><button onClick={()=>navigate('/habits')}>詳細を見る　→</button></div><div className="metrics habit-metrics">
            <Metric label="記録回数" value={`${number(habitCount)} 回`} note="指定期間内の記録" icon="▣"/>
            <Metric label="取り組み時間" value={`${number(habitMinutes)} 分`} note={duration(habitMinutes*60)} icon="◷"/>
            <Metric label="取り組んだ習慣" value={`${number(habitNames)} 種類`} note="記録がある習慣" icon="✓"/>
          </div>{habitCount>0?<div className="habit-summary-list">{Object.entries(habitRecords.reduce<Record<string,number>>((acc,r)=>{acc[r.habit_name]=(acc[r.habit_name]||0)+r.duration_minutes;return acc},{})).sort((a,b)=>b[1]-a[1]).map(([name,minutes])=><div key={name}><b>{name}</b><span>{number(minutes)} 分</span></div>)}</div>:<p className="empty">この期間の習慣記録はありません。</p>}</section>
          <section className="panel"><div className="panel-title"><div><h2>日別のYouTube視聴推移</h2><small>視聴日コメントをもとに集計</small></div><span>回 / 日</span></div><Chart data={overview.daily}/></section>
          </>}
        </> : <>
          <div className="heading">{page!=='youtube'&&<button className="back" onClick={back}>← 戻る</button>}<div><p>{page==='youtube'?'YOUTUBE ANALYTICS':page==='tag'?'TAG ANALYTICS':'VIDEO ANALYTICS'}</p><h1>{page==='youtube'?'YouTube視聴記録':page==='tag'? `「${tag}」の視聴実績`:videoDetail?.video.title||'動画詳細'}</h1><small>{page==='youtube'?'YouTubeの視聴記録を期間・タグ・動画ごとに分析します。':page==='tag'?'タグに紐づくチャンネルの視聴実績です。':videoDetail?.video.channel_title||'動画ごとの視聴状況'}</small></div><span>{periodLabel(start,end)}</span></div>
          <Period mode={mode} start={start} end={end} setMode={changeMode} setRange={range} shift={shift}/>
          {error&&<div className="error"><b>データを取得できませんでした</b><span>{error}</span><button onClick={()=>navigate('/youtube')}>YouTube視聴記録に戻る</button></div>}
          {loading&&!summary&&<div className="loading">集計データを読み込んでいます…</div>}
          {summary&&<><section className="metrics">
            <Metric label="視聴回数" value={`${number(summary.view_count)} 回`} note="指定期間内の合計" icon="▶"/>
            <Metric label="推定視聴時間" value={duration(summary.estimated_watch_seconds)} note="動画時間 × 視聴回数" icon="◷"/>
            <Metric label="視聴した動画" value={`${number(summary.watched_video_count)} 本`} note="1回以上視聴した動画" icon="▤"/>
            <Metric label="視聴した日数" value={`${number(summary.watched_days)} 日`} note={summary.unknown_duration_view_count?`時間不明 ${number(summary.unknown_duration_view_count)} 回`:'視聴記録がある日'} icon="▦"/>
          </section>{summary.unknown_duration_view_count>0&&<p className="note">※ 動画時間不明の {number(summary.unknown_duration_view_count)} 回分は推定視聴時間に含まれていません。</p>}
          <section className="panel"><div className="panel-title"><div><h2>日別の視聴推移</h2><small>視聴日コメントをもとに集計</small></div><span>回 / 日</span></div><Chart data={daily||[]}/></section></>}
          {page==='youtube'&&overview&&<section className="panel"><div className="panel-title"><div><h2>タグ別の実績</h2><small>タグを選択すると詳細を表示します</small></div><span>{overview.tags.length} TAGS</span></div>{overview.tags.length===0?<div className="empty">タグが登録されたチャンネルがありません。</div>:<div className="table-wrap"><table><thead><tr><th>タグ</th><th>チャンネル</th><th>視聴動画</th><th>視聴回数</th><th>推定時間</th><th/></tr></thead><tbody>{[...overview.tags].sort((a,b)=>b.estimated_watch_seconds-a.estimated_watch_seconds).map(t=><tr key={t.tag} onClick={()=>openTag(t.tag)}><td><b className="tag">{t.tag}</b></td><td>{number(t.channel_count)}</td><td>{number(t.watched_video_count)} 本</td><td>{number(t.view_count)} 回</td><td>{duration(t.estimated_watch_seconds)}</td><td>›</td></tr>)}</tbody></table><p className="note">※ 複数タグに所属するチャンネルの視聴実績は、それぞれのタグに計上されます。</p></div>}</section>}
          {page==='tag'&&tagDetail&&<section className="panel"><div className="panel-title"><div><h2>動画別の視聴実績</h2><small>{number(tagDetail.channel_count)} チャンネル / {number(tagDetail.video_count)} 動画</small></div><span>{tagDetail.videos.length} WATCHED</span></div>{tagDetail.videos.length===0?<div className="empty">この期間に視聴した動画はありません。</div>:<div className="videos">{tagDetail.videos.map(v=><VideoCard key={v.video_id} video={v} open={()=>openVideo(v.video_id)}/>)}</div>}</section>}
          {page==='video'&&videoDetail&&<section className="panel"><div className="video-detail"><div className="detail-thumb">{videoDetail.video.thumbnail_url?<img src={videoDetail.video.thumbnail_url} alt=""/>:<span>NO IMAGE</span>}</div><div><p>VIDEO</p><h2>{videoDetail.video.title}</h2><small>{videoDetail.video.channel_title||'チャンネル不明'}</small><small>動画時間：{duration(videoDetail.video.duration_seconds)}</small><a className="player-link" href={`/react/MediaPlayer/watch?v=${encodeURIComponent(videoDetail.video.video_id)}&type=youtube`} target="_blank" rel="noreferrer">MediaPlayerで再生　↗</a>
            <button className="watch-later-button" type="button" onClick={addToWatchLater} disabled={watchLaterStatus === 'loading' || watchLaterStatus === 'saving' || watchLaterStatus === 'saved'}>
              {watchLaterStatus === 'loading' ? '状態を確認中…' : watchLaterStatus === 'saving' ? '追加中…' : watchLaterStatus === 'saved' ? '✓ あとでみるに追加済み' : '＋ あとでみるに追加'}
            </button>
            {watchLaterStatus === 'error' && <p className="watch-later-error">{watchLaterError || 'あとでみるの状態を確認できませんでした。'}</p>}</div></div><hr/><div className="panel-title"><div><h2>日付別の視聴回数</h2><small>この動画を視聴した日と回数</small></div></div>{videoDetail.video.daily.length===0?<div className="empty">この期間に視聴記録はありません。</div>:<div className="daily-list">{videoDetail.video.daily.map(d=><div key={d.date}><span>{d.date}</span><div><i style={{width:`${Math.max(3,d.view_count/Math.max(1,...videoDetail.video.daily.map(x=>x.view_count))*100)}%`}}/></div><b>{number(d.view_count)} 回</b></div>)}</div>}</section>}
          {loading&&summary&&<p className="updating">期間データを更新中…</p>}
        </>}
        <footer>MyProgress　•　PersonalHub Activity Analytics</footer>
      </div>}
    </main>
  </div>
}
