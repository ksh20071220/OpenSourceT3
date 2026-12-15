// [담당: 곽수호] 빠른 시작과 상세 설정은 같은 작업방 생성 로직을 사용한다.
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, ChevronDown, CircleCheck, NotebookPen, Plus, Search, UserRoundCheck } from 'lucide-react'
import { CharacterStart } from '../components/CharacterStart.jsx'
import { listPersonas, specialtyFor } from '../../persona/persona.js'
import { createChat, WORK_LIMITS } from '../../memory/memory.js'
import { purposesByCategory, getPurpose } from '../../common/purposes.js'
import { useAsync } from '../hooks.js'
import { useApp } from '../AppContext.jsx'
import { chatRoomUrl } from '../chatLinks.js'
import { Avatar } from '../components/Avatar.jsx'
import { Page, PageHeader } from '../components/Layout.jsx'
import { MODE_LABELS, TEMPLATES, initialTasks } from '../workspace.js'

const groups = purposesByCategory()
const types = ['실무', '학습', '상담', '대화']
const getName = (rec) => rec.persona.character.name

function Field({ compact, label, icon, text, children }) {
  if (!compact) return <label className="block min-w-0"><span className="label">{label}</span>{children}</label>
  return <label className="quick-select" title={label + ' · ' + text}>
    {icon}<span className="truncate">{text}</span><ChevronDown size={14}/>{children}
  </label>
}

export function NewWorkForm({ people, compact = false, template, initialPerson, initialSkill }) {
  const { toastError, refreshData } = useApp()
  const nav = useNavigate()
  const [goal, setGoal] = useState(initialSkill?.title || '')
  const [purposeId, setPurpose] = useState(initialSkill?.purposeId || template?.id || 'work_writing')
  const [personId, setPerson] = useState(initialPerson?.id || '')
  const [mode, setMode] = useState('')
  const [deadline, setDeadline] = useState('')
  const [note, setNote] = useState(template?.note || '')
  const [useSteps, setUseSteps] = useState(!!template || !!initialSkill)
  const [saving, setSaving] = useState(false)
  if (!people?.length) return <div className="card p-6 text-sm">
    <p className="mb-3">첫 작업을 함께할 페르소나를 만들어 주세요.</p>
    <Link className="btn btn-primary" to="/create">페르소나 만들기</Link>
  </div>
  const preferred = purposeId.startsWith('study_') ? 'hangyeol' : 'yunseo'
  const person = people.find((p) => p.id === (personId || preferred)) || people[0]
  const defaultMode = person.persona.supervision?.mode || 'off'
  const effectiveMode = mode || defaultMode
  const purpose = getPurpose(purposeId)
  const skill = specialtyFor(person.persona, purposeId)
  const currentTemplate = skill ? { ...skill, tasks:skill.steps } : TEMPLATES.find(t => t.id === purposeId)

  function choosePurpose(nextId, selected = person, fromChip = false) {
    const nextSkill = specialtyFor(selected.persona, nextId)
    const next = TEMPLATES.find(t => t.id === nextId)
    if (note && note === currentTemplate?.note) setNote(nextSkill ? '' : next?.note || '')
    if (goal === skill?.title || (!goal.trim() && fromChip)) setGoal(nextSkill?.title || '')
    setPurpose(nextId)
    if (nextSkill) setUseSteps(true)
    else if (!next || skill) setUseSteps(false)
  }

  async function start(e) {
    e.preventDefault()
    if (!goal.trim() || saving) return
    setSaving(true)
    try {
      const room = await createChat(person.id, {
        purposeId,
        title: goal.trim().split('\n')[0].slice(0,60),
        work: { goal: goal.trim(), note, deadline, mode, tasks: useSteps ? initialTasks(currentTemplate) : [] },
      })
      refreshData()
      nav(chatRoomUrl(person.id, room.chatId), { replace: !compact })
    } catch (err) {
      toastError(err)
      setSaving(false)
    }
  }

  return (
    <form className={compact ? 'quick-form' : 'card space-y-5 p-5 sm:p-7'} onSubmit={start}>
      <label className="block">
        <span className={compact ? 'sr-only' : 'label'}>작업 목표</span>
        <textarea aria-label="작업 목표" autoFocus={!compact && !initialSkill} className={compact ? 'quick-goal' : 'input resize-y'} required
          maxLength={WORK_LIMITS.goal} value={goal} onChange={(e) => setGoal(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) start(e)
          }}
          placeholder={'예) ' + (template?.example || '다음 주 팀 회의에서 공유할 프로젝트 진행 보고서 작성')} rows={2}/>
      </label>
      <div className={compact ? 'quick-options' : 'grid gap-4 sm:grid-cols-2'}>
        <Field compact={compact} label="업무 유형" icon={<NotebookPen size={16}/>} text={purpose.name}>
          <select aria-label="업무 유형" className="input" value={purposeId} onChange={(e) => choosePurpose(e.target.value)}>
            {types.map((key) => <optgroup key={key} label={key}>
              {groups[key].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </optgroup>)}
          </select>
        </Field>
        <Field compact={compact} label="페르소나" icon={<Avatar size="xs" name={getName(person)}/>} text={getName(person)}>
          <select aria-label="페르소나" className="input" value={person.id} onChange={(e) => {
            const selected = people.find(p => p.id === e.target.value)
            setPerson(selected.id)
            choosePurpose(purposeId, selected)
          }}>
            {people.map((p) => <option key={p.id} value={p.id}>{getName(p)} · {p.persona.expertise?.strengths?.[0] || p.persona.character.source}</option>)}
          </select>
        </Field>
        <Field compact={compact} label="슈퍼바이징" icon={<UserRoundCheck size={16}/>} text={effectiveMode === 'off' ? '슈퍼바이징 끔' : MODE_LABELS[effectiveMode]}>
          <select className="input" aria-label="슈퍼바이징" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="">페르소나 기본값 · {MODE_LABELS[defaultMode]}</option>
            {Object.entries(MODE_LABELS).map(([m,label]) => <option key={m} value={m}>{label}</option>)}
          </select>
        </Field>
        {compact ? (
          <button className="btn btn-primary" disabled={saving || !goal.trim()}><span>작업 시작</span><ArrowRight size={17}/></button>
        ) : (
          <label className="min-w-0"><span className="label">마감 일시 <small className="font-normal">선택</small></span>
            <input type="datetime-local" className="input min-w-0" value={deadline} onChange={(e) => setDeadline(e.target.value)}/>
          </label>
        )}
      </div>
      {!!person.persona.specialties?.length && <div className={compact ? 'px-2 pt-3' : ''}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold">{getName(person)}의 특화 업무</span>
          {person.persona.specialties.map(item => <button type="button" key={item.purposeId} aria-pressed={item === skill}
            onClick={() => choosePurpose(item.purposeId, person, true)}
            className="rounded-lg border border-stone-200 px-2.5 py-2 hover:border-brand-400 aria-pressed:border-brand-500 aria-pressed:bg-brand-50 aria-pressed:text-brand-800 dark:border-stone-700 dark:aria-pressed:bg-brand-900 dark:aria-pressed:text-brand-200">{item.title}</button>)}
        </div>
        {skill && <p className="hint">{skill.description}{compact && useSteps ? ' · 체크리스트 ' + skill.steps.length + '개 포함' : ''}</p>}
      </div>}
      {!compact && <>
        <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-[13px] leading-relaxed text-brand-800 dark:bg-brand-900/30 dark:text-brand-200">
          <UserRoundCheck size={17} className="mt-0.5 shrink-0"/>
          {effectiveMode === 'strict' ? '마감과 누락된 조건을 분명히 짚고, 먼저 고칠 일을 제시해요.' :
           effectiveMode === 'gentle' ? '곁에서 함께 일하듯 진행 상황을 묻고 작은 단계로 안내해요.' : '상사의 진행 점검 없이 선택한 업무에 집중해요.'}
        </div>
        <label className="block"><span className="label">고정 메모</span>
          <textarea className="input" rows="3" value={note} onChange={(e) => setNote(e.target.value)} maxLength={WORK_LIMITS.note} placeholder="분량, 형식, 꼭 지킬 조건 등을 적어 두세요."/>
          <span className="hint">목표와 고정 메모는 이 작업방에서 요청할 때마다 선택한 AI에 전달됩니다.</span>
        </label>
        {currentTemplate && <div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-brand-600" checked={useSteps} onChange={(e) => setUseSteps(e.target.checked)}/>
            {currentTemplate.title} 체크리스트 추가
          </label>
          {useSteps && <ul className="mt-3 space-y-2 text-sm text-stone-600 dark:text-stone-300">
            {currentTemplate.tasks.map((task,index) => <li className="flex items-center gap-2" key={index}><CircleCheck size={15} className="text-brand-500"/>{task}</li>)}
          </ul>}
        </div>}
        <div className="flex justify-end gap-2">
          <Link className="btn btn-ghost" to="/">취소</Link>
          <button className="btn btn-primary" disabled={saving || !goal.trim()}>{saving ? '저장 중…' : '작업방 만들기'}<ArrowRight size={16}/></button>
        </div>
      </>}
    </form>
  )
}

function usePeople() {
  const { dataVersion } = useApp()
  return useAsync(listPersonas, [dataVersion])
}

export function NewWorkScreen() {
  const [params] = useSearchParams()
  const template = TEMPLATES.find((t) => t.id === params.get('template'))
  const { data, error } = usePeople()
  const person = data?.find(p => p.id === params.get('persona'))
  const skill = params.has('specialty') && /^[0-2]$/.test(params.get('specialty')) ? person?.persona.specialties?.[Number(params.get('specialty'))] : null
  const missing = data && ((params.has('specialty') && !skill) || (params.has('persona') && !person))
  return <Page>
    <PageHeader title={skill ? getName(person) + ' · 새 작업' : template ? template.title + ' 시작하기' : '새 작업'} back={person ? '/characters/' + person.id : '/'} subtitle="먼저 작업방을 만들고, 필요한 때 AI에 요청하세요."/>
    {!template && !person && <CharacterStart/>}
    {error ? '페르소나 목록을 불러오지 못했어요.' : missing ? <Link to="/personas" className="btn btn-secondary">저장된 특화 업무를 찾을 수 없어요. 페르소나 보기</Link>
      : data && <NewWorkForm key={params.toString()} people={data} template={skill ? null : template} initialPerson={person} initialSkill={skill}/>}
  </Page>
}

export function PersonasScreen() {
  const [q,setQ] = useState('')
  const { data, error } = usePeople()
  const filtered = data?.filter(({persona:p}) => [p.character.name,p.character.source,...(p.expertise?.strengths||[]),...(p.specialties||[]).map(s=>s.title)].join(' ').toLowerCase().includes(q.toLowerCase().trim()))
  return <Page wide>
    <PageHeader title="페르소나" actions={<Link to="/create" className="btn btn-primary"><Plus size={16}/>새 페르소나</Link>}/>
    <CharacterStart/>
    <div className="relative mb-6 max-w-sm">
      <Search size={17} className="absolute top-3.5 left-3 text-stone-400"/>
      <input aria-label="페르소나 검색" placeholder="이름, 전문 분야 검색" className="input pl-10" value={q} onChange={(e) => setQ(e.target.value)}/>
    </div>
    {error && <p>페르소나를 불러오지 못했어요.</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {filtered?.map(({id,persona:p}) => <Link key={id} to={`/characters/${id}`} className="card flex items-center gap-4 p-5 transition hover:border-brand-400">
        <Avatar name={p.character.name} size="lg" className="size-16"/>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{p.character.name}</h2>
          <p className="mt-1 truncate text-sm text-stone-500 dark:text-stone-400">{p.expertise?.strengths?.join(' · ') || p.character.source}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-brand-700 dark:text-brand-300"><UserRoundCheck size={16}/>{MODE_LABELS[p.supervision?.mode] && p.supervision.mode !== 'off' ? MODE_LABELS[p.supervision.mode] : '슈퍼바이징 끔'}</p>
        </div>
        <ArrowRight size={17} className="shrink-0 text-stone-400"/>
      </Link>)}
    </div>
    {filtered && !filtered.length && <p className="mt-8 text-center text-sm text-stone-500">{q ? '검색 결과가 없습니다.' : '아직 페르소나가 없습니다.'}</p>}
  </Page>
}
