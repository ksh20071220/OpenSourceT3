// [담당: 곽수호] 목표부터 시작하는 업무 홈
import { Link } from 'react-router'
import { ArrowUpRight, CalendarDays, ChevronRight, FilePenLine, Files, CalendarCheck2, GraduationCap } from 'lucide-react'
import { useApp } from '../AppContext.jsx'
import { useAsync } from '../hooks.js'
import { workspaceData, TEMPLATES } from '../workspace.js'
import { CharacterStart } from '../components/CharacterStart.jsx'
import { NewWorkForm } from './WorkScreens.jsx'
import { RoomList } from './ChatsScreen.jsx'
import { WorkArt } from '../components/WorkArt.jsx'

const icons = [FilePenLine, Files, CalendarCheck2, GraduationCap]

export function HomeScreen() {
  const { dataVersion } = useApp()
  const { data, error } = useAsync(workspaceData, [dataVersion])
  const date = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
  return (
    <div className="work-home">
      <section className="hero-work">
        <WorkArt/>
        <div className="relative">
          <div className="flex items-center gap-1.5 text-sm font-medium text-brand-700 dark:text-brand-300"><CalendarDays size={16}/>{date}</div>
          <h1>어떤 업무를 시작할까요?</h1>
          {error ? <p role="alert">작업방을 불러오지 못했어요. 브라우저의 저장소 설정을 확인하세요.</p>
            : data ? <NewWorkForm people={data.people} compact/> : <p className="h-36 pt-6">작업방을 불러오는 중…</p>}
        </div>
      </section>
      <CharacterStart/>
      <section>
        <div className="section-row">
          <h2>업무 템플릿</h2>
          <Link to="/new">직접 설정<ChevronRight size={15}/></Link>
        </div>
        <div className="template-grid">
          {TEMPLATES.map(({id,title,description},i) => {
            const Glyph = icons[i]
            return <Link key={id} to={'/new?template=' + id} className="template-card">
              <span className="template-icon"><Glyph size={21} strokeWidth={1.9}/></span>
              <ArrowUpRight size={17} className="corner"/>
              <h3>{title}</h3><p>{description}</p>
            </Link>
          })}
        </div>
      </section>
      <section>
        <div className="section-row">
          <h2>최근 작업방</h2>
          <Link to="/chats">전체 보기<ChevronRight size={15}/></Link>
        </div>
        {data && <RoomList rooms={data.rooms.slice(0, 5)} hasPeople={!!data.people.length}/>}
      </section>
    </div>
  )
}
