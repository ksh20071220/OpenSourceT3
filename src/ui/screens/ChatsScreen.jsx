// [담당: 곽수호] 진행 상태, 마감, 할 일, 키워드로 찾는 작업방
import { useState } from 'react'
import { Link } from 'react-router'
import { CalendarClock, ChevronRight, FileText, FolderOpen, Plus, Search, FlaskConical } from 'lucide-react'
import { useApp } from '../AppContext.jsx'
import { useAsync, timeAgo } from '../hooks.js'
import { Page, PageHeader } from '../components/Layout.jsx'
import { chatRoomUrl, chatTitle, purposeOfChat } from '../chatLinks.js'
import { STATUS_LABELS, workspaceData, deadlineLabel } from '../workspace.js'
import { setTestMode } from '../../common/config.js'

const isLate = (w) => w.status !== 'done' && Date.parse(w.deadline) < Date.now()

export function RoomList({rooms,hasPeople}) {
  const {configured, updateSettings, toast} = useApp()
  if (!rooms.length) return <div className="empty-work">
    <span className="empty-icon"><FolderOpen size={25}/></span>
    <div className="flex-1">
      <h3>아직 작업방이 없어요</h3>
      <p>목표를 입력하거나 템플릿을 고르면 여기에서 이어갈 수 있어요.</p>
    </div>
    {!configured ? <button className="btn btn-secondary" onClick={() => {
      updateSettings(() => setTestMode(true))
      toast('테스트 모드가 켜졌어요. AI 요청 없이 예시 답변을 볼 수 있어요.')
    }}><FlaskConical size={16}/>키 없이 테스트</button> :
      <Link to={hasPeople ? '/new' : '/create'} className="btn btn-secondary"><Plus size={16}/>{hasPeople ? '첫 작업 만들기' : '페르소나 만들기'}</Link>}
  </div>

  return <ul className="room-list">
    {rooms.map((r) => {
      const { tasks, deadline, status } = r.work
      const done = tasks.filter((t) => t.done).length
      const title = chatTitle(r)
      const purpose = purposeOfChat(r).name
      return <li key={r.personaId + '/' + r.chatId}>
        <Link to={chatRoomUrl(r.personaId, r.chatId)}>
          <span className="room-icon"><FileText size={19}/></span>
          <div className="room-subject">
            <h3 className="truncate">{title}</h3>
            <p className="truncate text-xs">{r.rec.persona.character.name}{title !== purpose && ' · ' + purpose} · {timeAgo(r.updatedAt)}</p>
          </div>
          {!!tasks.length && <div className="room-progress"><progress aria-label="완료한 할 일" max={tasks.length} value={done}/>{done}/{tasks.length}</div>}
          {deadline && <span className={isLate(r.work) ? 'room-date late' : 'room-date'}><CalendarClock size={14}/>{isLate(r.work) && '기한 지남 · '}{deadlineLabel(deadline)}</span>}
          <span className={'room-state ' + status}>{STATUS_LABELS[status]}</span>
          <ChevronRight size={16} className="text-stone-400"/>
        </Link>
      </li>
    })}
  </ul>
}

export function ChatsScreen() {
  const { dataVersion } = useApp()
  const { data, error } = useAsync(workspaceData, [dataVersion])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('recent')
  const filters = {all:'전체', ...STATUS_LABELS, late:'기한 지남'}
  const matches = data?.rooms.filter((r) =>
    (filter === 'all' || (filter === 'late' ? isLate(r.work) : r.work.status === filter)) &&
    [chatTitle(r), r.rec.persona.character.name, purposeOfChat(r).name, r.work.goal, r.work.note, ...r.work.tasks.map((t) => t.text)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  if (sort === 'deadline') matches?.sort((a,b) => (Date.parse(a.work.deadline) || Infinity) - (Date.parse(b.work.deadline) || Infinity))
  return <Page wide>
    <PageHeader title="작업방" actions={<Link to="/new" className="btn btn-primary"><Plus size={17}/>새 작업 만들기</Link>}/>
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative min-w-44 flex-1">
        <Search className="absolute top-3.5 left-3 text-stone-400" size={17}/>
        <input type="search" className="input pl-10" aria-label="작업방 검색" placeholder="작업방·할 일·메모 검색" value={q} onChange={(e) => setQ(e.target.value)}/>
      </div>
      <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="작업방 정렬">
        <option value="recent">최근 수정순</option><option value="deadline">마감 임박순</option>
      </select>
    </div>
    {error && <p>작업방을 불러올 수 없어요.</p>}
    {data && <>
      <div className="mb-5 flex flex-wrap gap-1.5">
        {Object.entries(filters).map(([key,label]) => <button key={key} aria-pressed={filter === key}
          className={'btn px-3 py-2 ' + (filter === key ? 'btn-primary' : 'btn-ghost')} onClick={() => setFilter(key)}>{label}</button>)}
      </div>
      {data.rooms.length && !matches.length ? <p className="py-16 text-center text-sm text-stone-500">조건에 맞는 작업방이 없습니다.</p> :
        <RoomList rooms={matches} hasPeople={!!data.people.length}/>}
    </>}
  </Page>
}
