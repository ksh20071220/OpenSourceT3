// [담당: 곽수호] 작업방 한 곳의 조건, 슈퍼바이징, 할 일과 기억
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, CalendarDays, Check, ChevronDown, History, ListChecks, Pencil, Pin, Play,
  Plus, RotateCcw, Target, Timer, Trash2, UserRoundCheck, X,
} from 'lucide-react'
import { newId } from '../../common/ids.js'
import { WORK_LIMITS, supervisionMode } from '../../memory/memory.js'
import { useApp } from '../AppContext.jsx'
import { STATUS_LABELS, MODE_LABELS, deadlineLabel } from '../workspace.js'
import '../workPanel.css'

const twoDigits = (n) => String(n).padStart(2, '0')

function keepComposing(e) {
  if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
}

function Choice({ label, options, value, onChange, disabled, children }) {
  return (
    <label className="wp-choice">
      {children}
      <ChevronDown size={14} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )
}

function Brief({ work, disabled, save, overdue }) {
  const [draft, setDraft] = useState(null)
  const { goal, note, deadline, status } = work
  function edit(field) {
    setDraft({ goal, note, deadline, field })
  }
  function update(field) {
    return (e) => setDraft({ ...draft, [field]: e.target.value })
  }
  async function submit(e) {
    e.preventDefault()
    if (await save({ goal: draft.goal.trim(), note: draft.note.trim(), deadline: draft.deadline })) setDraft(null)
  }
  const date = deadlineLabel(deadline)
  return (
    <section>
      <div className="wp-row">
        <h3><Target />작업 목표</h3>
        <Choice label="작업 상태" value={status} options={STATUS_LABELS} onChange={(status) => save({ status })} disabled={disabled}>
          <span className={`wp-dot wp-${status}`} />{STATUS_LABELS[status]}
        </Choice>
      </div>
      {draft ? (
        <form className="wp-editor" onSubmit={submit}>
          <label>목표
            <textarea className="input" rows={2} maxLength={WORK_LIMITS.goal} value={draft.goal} onChange={update('goal')}
              placeholder="예) 주간 보고서 초안 작성" autoFocus={draft.field === 'goal'} readOnly={disabled} />
          </label>
          <label>마감 일시
            <input className="input" type="datetime-local" value={draft.deadline} onChange={update('deadline')}
              autoFocus={draft.field === 'deadline'} readOnly={disabled} />
          </label>
          <label>고정 메모
            <textarea className="input" rows={4} maxLength={WORK_LIMITS.note} value={draft.note} onChange={update('note')}
              placeholder="예) A4 한 장, 결론 먼저, 내부 자료만 인용" autoFocus={draft.field === 'note'} readOnly={disabled} />
          </label>
          <p className="wp-hint">저장하면 이 방의 모든 AI 요청에 반영돼요.</p>
          <div className="flex justify-end gap-1.5">
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)} disabled={disabled}>취소</button>
            <button className="btn btn-primary" disabled={disabled}>조건 저장</button>
          </div>
        </form>
      ) : (
        <>
          <button className="wp-goal" onClick={() => edit('goal')} disabled={disabled} aria-label="작업 목표 및 조건 편집" aria-description={goal}>
            <span className={goal ? 'wp-text' : 'wp-muted'}>{goal || '목표를 설정해 보세요'}</span><Pencil size={14} />
          </button>
          <button className={`wp-deadline ${overdue ? 'wp-alert' : ''}`} onClick={() => edit('deadline')} disabled={disabled}>
            <CalendarDays size={15} />
            {date ? <time dateTime={deadline}>마감 {date}</time> : '마감 설정'}
            {overdue && <strong>기한 지남</strong>}
          </button>
          <button className="wp-note" onClick={() => edit('note')} disabled={disabled} aria-label="고정 메모 편집" aria-description={note}>
            <span className="wp-row"><span><Pin size={14} />고정 메모</span>{note ? <Pencil size={13} /> : <Plus size={16} />}</span>
            {note ? <span className="wp-text">{note}</span> : <span className="wp-muted">분량, 형식 등 꼭 지킬 조건을 적어 두세요.</span>}
          </button>
        </>
      )}
    </section>
  )
}

function checkIn(work, mode, overdue) {
  const next = work.tasks.find((item) => !item.done)
  const focus = next ? `‘${next.text.slice(0, 38)}${next.text.length > 38 ? '…' : ''}’` : '첫 단계'
  if (work.status === 'done') return mode === 'strict' ? '제출 전에 조건을 빠뜨린 곳이 없는지 검토하세요.' : '수고했어요. 마지막으로 결과를 함께 검토해 볼까요?'
  if (work.tasks.length && !next) return mode === 'strict' ? '할 일은 모두 끝났습니다. 누락된 조건을 확인하고 완료로 바꾸세요.' : '할 일을 다 해냈어요. 결과가 목표와 맞는지 같이 확인해 봐요.'
  if (overdue) return mode === 'strict' ? '마감이 지났습니다. 지연 이유와 남은 분량, 새 마감을 정리하세요.' : '마감이 지났네요. 남은 일부터 같이 정리하고 일정을 다시 잡아 봐요.'
  if (mode === 'strict') return next ? `${focus}부터 끝내세요. 완료 기준과 남은 시간을 확인하세요.` : '지금 할 일을 하나 정하세요. 완료 기준과 마감도 구체적으로 적으세요.'
  return work.status === 'todo' ? `${focus}부터 함께 시작해 봐요. 어떤 도움이 필요하세요?` : `${focus} 진행 상황을 알려 주세요. 막힌 곳을 같이 살펴봐요.`
}

// 타이머는 이 작업방을 열어 둔 동안에만 실행한다. 탭 전환으로 지연돼도 종료 시각은 밀리지 않는다.
function FocusTimer({ mode }) {
  const toast = useApp()?.toast
  const [minutes, setMinutes] = useState(25)
  const [until, setUntil] = useState(null)
  const [remaining, setRemaining] = useState(0)
  const active = until !== null
  const finished = active && remaining === 0
  useEffect(() => {
    if (!active || finished) return
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) {
        clearInterval(timer)
        toast?.(`${minutes}분 집중을 마쳤어요. 진행 상황을 확인하세요.`)
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [active, finished, minutes, until, toast])
  function start() {
    setRemaining(minutes * 60)
    setUntil(Date.now() + minutes * 60_000)
  }
  return (
    <>
      <div className="wp-row wp-focus">
        <span className="wp-label"><Timer size={16} />집중 타이머</span>
        {active ? (
          <div className="flex items-center gap-2">
            <span className="wp-count" role="timer">{finished ? '집중 종료' : `${twoDigits(Math.floor(remaining / 60))}:${twoDigits(remaining % 60)}`}</span>
            <button className="wp-icon" onClick={() => setUntil(null)} aria-label="타이머 초기화"><RotateCcw size={15} /></button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Choice label="집중 시간" options={{ 1: '1분', 5: '5분', 15: '15분', 25: '25분', 50: '50분' }}
              value={minutes} onChange={(n) => setMinutes(Number(n))}>{minutes}분</Choice>
            <button className="wp-link" aria-label="집중 시작" onClick={start}><Play size={13} />시작</button>
          </div>
        )}
      </div>
      {active && (finished ? (
        <p className="wp-reminder" role="status">
          {mode === 'strict' ? '시간이 끝났습니다. 완료한 일과 지연 원인을 점검하세요.' :
            mode === 'gentle' ? '잠깐 쉬어 가요. 방금 마친 일을 함께 확인해 볼까요?' : '집중 시간이 끝났어요.'}
        </p>
      ) : <p className="wp-hint">이 작업방을 열어 둔 동안 화면으로 알려 드려요.</p>)}
    </>
  )
}

function Supervision({ work, persona, disabled, save, onRequest, overdue }) {
  const mode = supervisionMode(work, persona)
  const base = supervisionMode({}, persona)
  const review = work.status === 'done' || (work.tasks.length > 0 && work.tasks.every((item) => item.done))
  const prompt = review ? '결과물을 목표와 고정 메모의 조건에 맞춰 최종 검토해 줘. 충족한 조건, 빠진 내용과 수정안을 구분해 줘.'
    : mode === 'strict' ? '목표와 마감, 할 일 기준으로 진행 상황을 점검해 줘. 지연 위험과 실수를 짚고 바로 할 조치를 알려 줘.'
    : '지금까지의 진행 상황을 함께 점검해 줘. 막힌 부분을 물어보고 다음에 할 일 한 가지를 제안해 줘.'
  return (
    <section>
      <div className="wp-row">
        <h3><UserRoundCheck />슈퍼바이징</h3>
        <Choice label="슈퍼바이징 방식" value={work.mode}
          options={{ '': `기본값 · ${MODE_LABELS[base]}`, ...MODE_LABELS }}
          disabled={disabled} onChange={(mode) => save({ mode })}>
          {MODE_LABELS[mode]}
        </Choice>
      </div>
      {mode !== 'off' && (
        <div className="wp-coach">
          <p aria-live="polite">{persona?.character?.name === '유우카' && '선생님, '}{checkIn(work, mode, overdue)}</p>
          {!!(persona?.supervision?.instructions || persona?.supervision?.feedback) && <details className="mt-2 text-xs leading-relaxed">
            <summary className="cursor-pointer font-semibold">{persona.character.name}의 점검 기준</summary>
            <p className="mt-1 whitespace-pre-line">{persona.supervision.instructions}</p>
            <p className="mt-1 whitespace-pre-line">{persona.supervision.feedback}</p>
          </details>}
          <button className="wp-link" disabled={disabled} onClick={() => onRequest(prompt)} title="메시지 입력란에 요청문 넣기">
            {review ? '최종 검토 요청' : '진행 점검 요청'}<ArrowUpRight size={15} />
          </button>
        </div>
      )}
      <FocusTimer mode={mode} />
    </section>
  )
}

function Checklist({ work, save, disabled }) {
  const { tasks, status } = work
  const [text, setText] = useState('')
  const [edit, setEdit] = useState(null)
  const [removing, setRemoving] = useState(false)
  const adding = useRef(null)
  const count = tasks.filter((task) => task.done).length
  const full = tasks.length >= WORK_LIMITS.tasks

  async function add(e) {
    e.preventDefault()
    if (full || !text.trim()) return
    const task = { id: newId('task'), text: text.trim(), done: false }
    if (await save({ tasks: [...tasks, task], ...(status === 'done' ? { status: 'doing' } : {}) })) {
      setText('')
      adding.current?.focus()
    }
  }
  function toggle(task) {
    const patch = { tasks: tasks.map((t) => t.id === task.id ? { ...t, done: !t.done } : t) }
    if (status === 'todo' || status === 'done') patch.status = 'doing'
    save(patch)
  }
  async function finishEdit(e) {
    e.preventDefault()
    if (!removing && !edit.text.trim()) return
    const changed = removing ? tasks.filter((t) => t.id !== edit.id)
      : tasks.map((t) => t.id === edit.id ? { ...t, text: edit.text.trim() } : t)
    if (await save({ tasks: changed })) setEdit(null)
  }
  return (
    <section>
      <div className="wp-row"><h3><ListChecks />할 일</h3><span className="wp-stats">{count} / {tasks.length} 완료</span></div>
      {tasks.length > 0 && (
        <>
          <progress aria-label="할 일 진행률" value={count} max={tasks.length} />
          <ul>
            {tasks.map((task) => (
              <li key={task.id}>
                {edit?.id === task.id ? (
                  <form className="wp-task" onSubmit={finishEdit}>
                    {removing ? <span className="wp-alert">이 할 일을 삭제할까요?</span> : (
                      <input className="input" aria-label="할 일 내용" value={edit.text} maxLength={WORK_LIMITS.task} autoFocus
                        readOnly={disabled} onKeyDown={keepComposing} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
                    )}
                    <button className={`wp-icon ${removing ? 'wp-alert' : ''}`} disabled={disabled || (!removing && !edit.text.trim())}
                      aria-label={removing ? '할 일 삭제 확인' : '할 일 저장'}><Check size={17} /></button>
                    <button type="button" className="wp-icon" onClick={() => setEdit(null)} disabled={disabled} aria-label="할 일 수정 취소"><X size={16} /></button>
                  </form>
                ) : (
                  <div className="wp-task">
                    <label>
                      <input type="checkbox" checked={task.done} disabled={disabled} onChange={() => toggle(task)} />
                      <span>{task.text}</span>
                    </label>
                    <button className="wp-icon" disabled={disabled || !!edit} onClick={() => { setEdit(task); setRemoving(false) }}
                      aria-label={`${task.text} 수정`}><Pencil size={14} /></button>
                    <button className="wp-icon" disabled={disabled || !!edit} onClick={() => { setEdit(task); setRemoving(true) }}
                      aria-label={`${task.text} 삭제`}><Trash2 size={14} /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {count === tasks.length && status !== 'done' && (
            <button className="wp-link" disabled={disabled} onClick={() => save({ status: 'done' })}><Check size={16} />작업 완료로 표시</button>
          )}
        </>
      )}
      {full ? <p className="wp-hint">할 일은 최대 {WORK_LIMITS.tasks}개까지 추가할 수 있어요.</p> : (
        <form className="wp-add" onSubmit={add}>
          <input className="input" ref={adding} aria-label="새 할 일" placeholder="할 일 추가" value={text} readOnly={disabled}
            maxLength={WORK_LIMITS.task} onChange={(e) => setText(e.target.value)}
            onKeyDown={keepComposing} />
          <button className="wp-icon" disabled={disabled || !text.trim()} aria-label="할 일 추가"><Plus size={19} /></button>
        </form>
      )}
    </section>
  )
}

export function WorkPanel({ work, persona, onSave, onRequest, disabled }) {
  const [saving, setSaving] = useState(false)
  const [now, setNow] = useState(Date.now)
  const lock = useRef(false)
  const toast = useApp()?.toast
  const due = Date.parse(work.deadline)
  const overdue = work.status !== 'done' && now >= due
  useEffect(() => {
    if (!Number.isFinite(due) || work.status === 'done') return
    let timer
    // 이미 지난 마감은 화면에만 표시한다. 먼 날짜는 브라우저 타이머 한도를 넘지 않도록 나눈다.
    function schedule(first = false) {
      const time = Date.now()
      setNow(time)
      if (time < due) {
        timer = setTimeout(schedule, Math.min(due - time, 60 * 60_000))
      } else if (!first) {
        toast?.('이 작업방의 마감 시간이 됐어요.')
      }
    }
    schedule(true)
    return () => clearTimeout(timer)
  }, [due, toast, work.status])

  // 저장 중에는 같은 버전의 할 일 목록을 중복 제출하지 않는다. 실패하면 편집 내용을 유지한다.
  async function save(patch) {
    if (disabled || lock.current) return false
    lock.current = true
    setSaving(true)
    try {
      return await onSave(patch)
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  const props = { work, save, disabled: disabled || saving }
  return (
    <div className="work-panel">
      <Brief {...props} overdue={overdue} />
      <Supervision {...props} persona={persona} onRequest={onRequest} overdue={overdue} />
      <Checklist {...props} />
      {work.summary && (
        <section>
          <details>
            <summary><History size={16} />이전 요청 요약<ChevronDown size={15} /></summary>
            <p className="wp-hint">최근 메시지 20개보다 앞선 요청에서 주요 내용을 발췌했어요.</p>
            <p className="wp-text">{work.summary}</p>
          </details>
        </section>
      )}
    </div>
  )
}
