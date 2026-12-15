/*
 * CharacterScreen.jsx — 업무 페르소나 프로필, 슈퍼바이징 설정, 작업방 선택
 * [담당: 곽수호]
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router'
import { getPersona, deletePersona, exportPersonaJson, savePersona, DEFAULT_SUPERVISION, SCHEMA_VERSION } from '../../persona/persona.js'
import { listChats } from '../../memory/memory.js'
import { useApp } from '../AppContext.jsx'
import { useAsync, downloadText, timeAgo } from '../hooks.js'
import { Page, PageHeader } from '../components/Layout.jsx'
import { Avatar } from '../components/Avatar.jsx'
import { providerLabel } from '../providerChoice.js'
import { AppError, errorMessage } from '../../common/errors.js'
import { Icon } from '../components/Icons.jsx'
import { EvidencePanel, ResearchLink, SpecialtyList, EvidenceRefs } from '../components/PersonaInsights.jsx'
import { PurposePicker } from '../components/PurposePicker.jsx'
import { SUPERVISION_OPTIONS, SupervisionFields } from '../components/PersonaForm.jsx'
import { ConfirmModal } from '../components/Modal.jsx'
import { chatUrl, chatRoomUrl, chatTitle, purposeOfChat } from '../chatLinks.js'

/** 이 캐릭터와 나눈 대화방 목록 (눌러서 이어서 하기) */
function ChatRooms({ id }) {
  const { dataVersion } = useApp()
  const { data: chats } = useAsync(() => listChats(id), [id, dataVersion])
  const rooms = (chats || []).filter((c) => c.count > 0 || c.hasWork)
  if (!rooms.length) return null
  return (
    <section className="mb-8">
      <h2 className="section-title mb-2">이어서 작업하기</h2>
      <ul className="card divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
        {rooms.map((c) => (
          <li key={c.chatId}>
            <Link to={chatRoomUrl(id, c.chatId)} className="flex items-center gap-3 px-4 py-3 transition hover:bg-stone-50 dark:hover:bg-stone-900">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate font-semibold">
                    {chatTitle(c)}
                    {c.baseline && <span className="ml-1.5 text-xs font-normal text-amber-700 dark:text-amber-400">비교용 단순 프롬프트</span>}
                  </p>
                  <span className="shrink-0 text-xs text-stone-400">{timeAgo(c.updatedAt)}</span>
                </div>
                <p className="truncate text-sm text-stone-500 dark:text-stone-400">
                  <span className="mr-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] dark:bg-stone-800">{purposeOfChat(c).category}</span>
                  {c.work?.goal && c.work.goal !== chatTitle(c) ? c.work.goal : c.last?.content || '아직 보낸 요청이 없어요.'}
                </p>
              </div>
              <span className="shrink-0 text-stone-400" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function SupervisionEditor({ rec, onClose }) {
  const { toast, toastError, refreshData } = useApp()
  const [value, setValue] = useState(() => ({ ...DEFAULT_SUPERVISION, ...rec.persona.supervision }))
  const [busy, setBusy] = useState(false)
  const formRef = useRef(null)
  useEffect(() => {
    formRef.current?.querySelector('input:checked')?.focus({ preventScroll: true })
    formRef.current?.scrollIntoView?.({ block: 'center' })
  }, [])

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const current = await getPersona(rec.id)
      if (!current) return toast('페르소나를 찾을 수 없어요.')
      await savePersona({ ...current.persona, schema_version: SCHEMA_VERSION, supervision: value }, { id: rec.id })
      toast('슈퍼바이징 설정을 저장했어요.')
      refreshData()
      onClose()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={save} className="card mb-6 scroll-mt-14 space-y-4 p-4 sm:p-5" id="supervision-edit">
      <SupervisionFields value={value} onChange={setValue} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>취소</button>
        <button className="btn btn-primary" disabled={busy}>저장</button>
      </div>
    </form>
  )
}

function Profile({ persona, onEdit, editing }) {
  const { character, personality, expertise, behavior_rules: rules = [], supervision } = persona
  const supervisor = SUPERVISION_OPTIONS.find((o) => o.mode === supervision?.mode) || SUPERVISION_OPTIONS.find((o) => o.mode === 'off')
  const enabled = supervisor.mode !== 'off'
  const principles = [...rules].sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high'))

  return (
    <aside className="card min-w-0 space-y-5 p-5 text-sm [overflow-wrap:anywhere]">
      <div className="flex items-center gap-4">
        <Avatar name={character.name} size="lg" />
        <div>
          <h2 className="text-xl font-bold">{character.name}</h2>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{character.setting_version || character.source}</p>
        </div>
      </div>
      {!!persona.specialties?.length && <button className="btn btn-secondary w-full lg:hidden" onClick={() => {
        const heading = document.getElementById('profile-specialties')
        heading?.focus({ preventScroll:true })
        heading?.scrollIntoView?.({block:'start'})
      }}>특화 업무 {persona.specialties.length}개 보기 ↓</button>}
      {!!expertise?.strengths?.length && (
        <section>
          <h3 className="label">전문 분야</h3>
          <div className="flex flex-wrap gap-1.5">
            {expertise.strengths.map((skill, i) => <span key={i} className="chip">{skill}</span>)}
          </div>
        </section>
      )}
      <section className="rounded-xl bg-brand-50 p-4 dark:bg-brand-900/30">
        <div className="mb-1 flex items-center justify-between gap-2 text-brand-700 dark:text-brand-300">
          <h3 className="text-xs font-semibold">슈퍼바이징</h3>
          <button type="button" onClick={onEdit} aria-controls="supervision-edit" aria-expanded={editing} disabled={editing}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:underline" aria-label="슈퍼바이징 설정">
            <Icon name="pen" className="size-3.5" />설정
          </button>
        </div>
        <p className="font-bold">{enabled ? supervisor.name : '꺼짐'}</p>
        <p className="mt-1 leading-relaxed text-stone-600 dark:text-stone-300">{supervisor.hint}</p>
        {enabled && (supervision.instructions || supervision.feedback) && (
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-semibold text-brand-700 dark:text-brand-300">지시와 피드백 방식</summary>
            <dl className="mt-2 space-y-2 text-xs leading-relaxed">
              {supervision.instructions && <div><dt className="font-semibold">지시</dt><dd className="whitespace-pre-line">{supervision.instructions}</dd></div>}
              {supervision.feedback && <div><dt className="font-semibold">피드백</dt><dd className="whitespace-pre-line">{supervision.feedback}</dd></div>}
            </dl>
          </details>
        )}
      </section>
      {principles.length > 0 && (
        <section>
          <h3 className="label">판단 원칙</h3>
          <dl className="space-y-3 leading-relaxed">
            {principles.slice(0, 2).map((r, i) => (
              <div key={i}>
                <dt className="font-medium">{r.condition}</dt>
                <dd className="mt-0.5 text-stone-600 dark:text-stone-400">{r.response}{r.exception ? ` (${r.exception})` : ''} <EvidenceRefs ids={r.evidence_ids} evidence={persona.evidence}/></dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <details className="border-t border-stone-200 pt-4 dark:border-stone-700">
        <summary className="cursor-pointer font-semibold">페르소나 상세 정보</summary>
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
          {principles.slice(2).map((r, i) => <p key={i}><b>{r.condition}</b><br />{r.response}{r.exception ? ` (${r.exception})` : ''}</p>)}
          {!!expertise?.limitations?.length && <p><b>한계</b><br />{expertise.limitations.join(', ')}</p>}
          {personality?.speech_style?.tone && <p><b>말투</b><br />{personality.speech_style.tone}</p>}
          {!!personality?.traits?.length && (
            <div className="flex flex-wrap gap-1.5">
              {personality.traits.map((t, i) => (
                <span className="chip" key={i}>{t.name}{t.basis === 'inferred' && ' · 추론'}</span>
              ))}
            </div>
          )}
          {!!personality?.values?.length && <p><b>가치관</b><br />{personality.values.join(', ')}</p>}
          {character.source && <p><b>출처</b><br />{character.source}</p>}
        </div>
      </details>
    </aside>
  )
}

export function CharacterScreen() {
  const { id } = useParams()
  const nav = useNavigate()
  const { dataVersion, refreshData, toast, toastError, configured } = useApp()
  const { data: rec, loading } = useAsync(() => getPersona(id), [id, dataVersion])
  const [confirmDel, setConfirmDel] = useState(false)
  const [editing, setEditing] = useState(false)
  const [baseline, setBaseline] = useState(false)

  if ((loading && !rec) || (rec && rec.id !== id)) return <Page>불러오는 중…</Page>
  if (!rec)
    return (
      <Page>
        <PageHeader title="페르소나를 찾을 수 없어요" back="/personas" />
      </Page>
    )

  const p = rec.persona
  const c = p.character

  async function remove() {
    try {
      await deletePersona(id)
      refreshData()
      toast(`${c.name}을(를) 삭제했어요.`)
      nav('/personas')
    } catch (e) {
      toastError(e)
    }
  }

  return (
    <Page wide>
      <PageHeader
        title="페르소나 프로필"
        back="/personas"
        actions={
          <div className="flex">
            <Link to={`/characters/${id}/edit`} className="icon-btn" aria-label="편집" title="편집">
              <Icon name="edit" />
            </Link>
            <button className="icon-btn" aria-label="JSON 내보내기" title="JSON 내보내기" onClick={() => downloadText(`${c.name}.json`, exportPersonaJson(rec))}>
              <Icon name="download" />
            </button>
            <button className="icon-btn text-red-500" aria-label="삭제" title="삭제" onClick={() => setConfirmDel(true)}>
              <Icon name="trash" />
            </button>
          </div>
        }
      />

      {editing && <SupervisionEditor key={id} rec={rec} onClose={() => setEditing(false)} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(16rem,30%)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Profile persona={p} editing={editing} onEdit={() => setEditing(true)} />
          <ResearchLink rec={rec}/>
        </div>
        <div className="min-w-0">
          <SpecialtyList rec={rec}/>
          <EvidencePanel rec={rec}/>
          <section className="mb-8">
            <h2 className="section-title mb-1">무엇을 할까요?</h2>
            <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">목적을 고르면 새 작업방이 열려요.</p>
            {!configured && (
              <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                AI에 요청을 보내려면 먼저{' '}
                <Link to="/setup" className="font-semibold underline">
                  AI 연결
                </Link>
                을 해 주세요.
              </p>
            )}
            <PurposePicker onSelect={(pid, custom) => nav(chatUrl(id, pid, custom, baseline))} />
            <label className="mt-4 flex items-start gap-2 text-xs text-stone-500 dark:text-stone-400">
              <input type="checkbox" className="mt-0.5 accent-brand-600" checked={baseline} onChange={(e) => setBaseline(e.target.checked)} />
              <span>
                <b>비교용 단순 프롬프트 모드</b> · 이름과 출처만으로 답변을 비교해요.
              </span>
            </label>
          </section>

          <ChatRooms key={id} id={id} />

          {rec.generation?.researchers?.length > 0 && (
            <section className="mb-8">
              <h2 className="section-title mb-2">만든 방법</h2>
              {/* 어느 회사·모델이 조사·추론하고 정리했는지 (교차 검증이면 여러 회사) */}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-stone-500 dark:text-stone-400">조사·추론</dt>
                <dd>
                  {rec.generation.researchers.map((r, i) => (
                    <span key={`${r.provider}-${i}`} className={r.ok ? '' : 'text-stone-400 line-through dark:text-stone-500'} title={r.ok ? '' : errorMessage(new AppError(r.error || 'UNKNOWN', ''))}>
                      {i > 0 ? ' · ' : ''}
                      {providerLabel(r.provider)}
                      {r.model ? ` (${r.model})` : ''}
                      {r.ok ? '' : ' 실패'}
                      {/* 실패 이유: 마우스를 올리면 title 로, 화면 읽기 프로그램에는 글로 */}
                      {!r.ok && <span className="sr-only"> ({errorMessage(new AppError(r.error || 'UNKNOWN', ''))})</span>}
                    </span>
                  ))}
                  {rec.generation.researchers.filter((r) => r.ok).length > 1 && <span className="ml-1 text-xs text-emerald-700 dark:text-emerald-400">교차 검증</span>}
                </dd>
                {rec.generation.structuredBy && (
                  <>
                    <dt className="text-stone-500 dark:text-stone-400">정리</dt>
                    <dd>
                      {providerLabel(rec.generation.structuredBy.provider)}
                      {rec.generation.structuredBy.model ? ` (${rec.generation.structuredBy.model})` : ''}
                      {/* 저비용 모델이 형식을 못 맞춰 고성능으로 다시 했으면 알려 준다 */}
                      {rec.generation.structuredBy.fixedBy === 'heavy' && <span className="ml-1 text-xs text-stone-500 dark:text-stone-400">고성능으로 다시 정리</span>}
                    </dd>
                  </>
                )}
              </dl>
            </section>
          )}


        </div>
      </div>

      <ConfirmModal open={confirmDel} title={`${c.name}을(를) 삭제할까요?`} danger confirmText="삭제" onConfirm={remove} onClose={() => setConfirmDel(false)}>
        페르소나와 모든 작업방의 메모, 할 일, 대화 기록이 함께 지워져요. 되돌릴 수 없어요.
      </ConfirmModal>
    </Page>
  )
}
