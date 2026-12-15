/*
 * PersonaForm.jsx — 페르소나를 칸마다 직접 입력·수정하는 양식
 * [담당: 곽수호]   형식 검사는 persona 모듈의 validatePersona 가 한다.
 *
 * 양식에 없는 필드(evidence 등)는 건드리지 않고 그대로 보존한다.
 */
import { useState } from 'react'
import { DEFAULT_SUPERVISION, SCHEMA_VERSION, SUPERVISION_LIMIT, validatePersona } from '../../persona/persona.js'
import { SpecialtyEditor } from './SpecialtyEditor.jsx'
import { MODE_LABELS } from '../workspace.js'
import { Icon } from './Icons.jsx'

export const SUPERVISION_OPTIONS = [
  { mode: 'gentle', name: MODE_LABELS.gentle, hint: '함께 진행 상황을 확인하고 작은 다음 단계를 제안해요.' },
  { mode: 'strict', name: MODE_LABELS.strict, hint: '마감 위험과 실수를 짚고 수정할 순서를 알려 줘요.' },
  { mode: 'off', name: MODE_LABELS.off, hint: '진행 관리 없이 필요한 답변만 받아요.' },
]

/** 직접 입력, AI 생성, 프로필에서 같은 슈퍼바이징 설정을 사용한다. */
export function SupervisionFields({ value, onChange }) {
  const { mode, instructions, feedback } = { ...DEFAULT_SUPERVISION, ...value }
  const patch = (fields) => onChange({ mode, instructions, feedback, ...fields })
  const gentle = mode === 'gentle'
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="section-title mb-1">슈퍼바이징</legend>
      <p className="text-sm leading-relaxed text-stone-500 dark:text-stone-400">이 페르소나의 기본 상사 유형이에요. 작업방마다 바꿀 수 있어요.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {SUPERVISION_OPTIONS.map((option) => (
          <label
            key={option.mode}
            className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 transition ${mode === option.mode
              ? 'border-brand-500 bg-brand-50 text-brand-800 dark:bg-brand-900/40 dark:text-brand-200'
              : 'border-stone-200 bg-white hover:border-brand-400 dark:border-stone-700 dark:bg-stone-900'}`}
          >
            <input type="radio" name="supervision" value={option.mode} checked={mode === option.mode}
              onChange={() => patch({ mode: option.mode })} aria-label={option.name} className="mt-1 shrink-0 accent-brand-600" />
            <span className="text-sm font-semibold">
              {option.name}
              <span className="mt-1 block text-xs leading-relaxed font-normal text-stone-600 dark:text-stone-400">{option.hint}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === 'off' && (instructions || feedback) && (
        <p className="hint">저장한 지시와 피드백은 슈퍼바이징을 켠 작업방에만 적용돼요.</p>
      )}
      {mode !== 'off' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pf-instructions">지시 방식</label>
            <textarea id="pf-instructions" className="input" maxLength={SUPERVISION_LIMIT} rows={3} value={instructions}
              placeholder={gentle ? '먼저 5분 안에 시작할 일 하나를 제안해 주세요.' : '가장 급한 일과 완료 기준부터 알려 줘.'}
              onChange={(e) => patch({ instructions: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="pf-feedback">피드백 방식</label>
            <textarea id="pf-feedback" className="input" maxLength={SUPERVISION_LIMIT} rows={3} value={feedback}
              placeholder={gentle ? '진행한 부분을 짚고 막힌 곳을 물어봐 주세요.' : '조건을 어긴 부분과 수정 예시를 짝지어 줘.'}
              onChange={(e) => patch({ feedback: e.target.value })} />
          </div>
          <p className="hint sm:col-span-2">각각 {SUPERVISION_LIMIT}자까지 입력할 수 있어요. 슈퍼바이징을 켠 작업방에서 요청할 때 선택한 AI로 전달돼요.</p>
        </div>
      )}
    </fieldset>
  )
}

/** 문자열 목록 (가치관, 잘하는 분야 등) — 칩 + 추가 입력칸 */
function StringList({ id, label, hint, values, onChange, placeholder }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const v = draft.trim()
    if (v && !values.includes(v)) onChange([...values, v])
    setDraft('')
  }
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span key={v} className="chip">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`${v} 삭제`} className="-mr-1 rounded-full p-0.5 hover:bg-stone-300 dark:hover:bg-stone-700">
                <Icon name="x" className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          name={id}
          className="input"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="btn btn-secondary shrink-0" onClick={add}>
          추가
        </button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

/** 객체 목록 (성격 특성, 행동 원칙 등) — 줄마다 여러 칸 */
function RowList({ label, hint, rows, onChange, fields, makeEmpty, addText }) {
  const update = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div>
      <p className="label">{label}</p>
      {hint && <p className="hint -mt-1 mb-2">{hint}</p>}
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex gap-2 rounded-xl bg-stone-100 p-2.5 dark:bg-stone-900">
            <div className="grid flex-1 gap-2 sm:grid-cols-2">
              {fields.map((f) => (
                <div key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
                  {f.type === 'select' ? (
                    <select className="input py-2" value={row[f.key] ?? ''} onChange={(e) => update(i, { [f.key]: e.target.value })} aria-label={f.label}>
                      {f.options.map(([v, t]) => (
                        <option key={v} value={v}>
                          {f.label}: {t}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'range' ? (
                    <label className="flex items-center gap-2 text-xs text-stone-500">
                      {f.label}
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="any"
                        className="flex-1 accent-brand-600"
                        value={row[f.key] ?? 0.5}
                        onChange={(e) => update(i, { [f.key]: Number(e.target.value) })}
                      />
                      <span className="w-9 tabular-nums">{(row[f.key] ?? 0.5).toFixed(2)}</span>
                    </label>
                  ) : (
                    <input className="input py-2" value={row[f.key] ?? ''} placeholder={f.label} aria-label={f.label} onChange={(e) => update(i, { [f.key]: e.target.value })} />
                  )}
                </div>
              ))}
            </div>
            <button type="button" className="icon-btn size-8 shrink-0" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="이 줄 삭제">
              <Icon name="x" className="size-4" />
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-ghost mt-2 px-2 py-1.5 text-sm" onClick={() => onChange([...rows, makeEmpty()])}>
        <Icon name="plus" className="size-4" /> {addText}
      </button>
    </div>
  )
}

const LEVEL = [
  ['low', '낮음'],
  ['medium', '보통'],
  ['high', '높음'],
]

/** 빈 칸은 저장 전에 정리 (빈 줄·빈 문자열 제거) */
function clean(p) {
  const out = structuredClone(p)
  out.schema_version = SCHEMA_VERSION
  for (const s of out.specialties || []) {
    s.steps = s.steps.map(t => t.trim()).filter(Boolean)
    for (const key of ['title','description','prompt']) s[key] = s[key].trim()
  }
  out.supervision.instructions = out.supervision.instructions.trim()
  out.supervision.feedback = out.supervision.feedback.trim()
  out.character.name = out.character.name.trim()
  out.character.source = out.character.source?.trim() || '자체 창작'
  const ps = out.personality
  ps.traits = ps.traits.filter((t) => t.name?.trim())
  ps.speech_style.sample_lines = (ps.speech_style.sample_lines || []).map((s) => s.trim()).filter(Boolean)
  out.behavior_rules = out.behavior_rules.filter((r) => r.condition?.trim() && r.response?.trim())
  out.uncertainties = out.uncertainties.filter((u) => u.question?.trim())
  for (const r of out.behavior_rules) if (!r.exception) delete r.exception
  return out
}

/** 양식에 필요한 필드가 없으면 기본값으로 채운다 (예전 형식·가져온 파일 대비) */
function withDefaults(p) {
  const x = structuredClone(p)
  x.character ||= { name: '', source: '' }
  x.personality ||= {}
  x.personality.traits ||= []
  x.personality.values ||= []
  x.personality.speech_style = { formality: 'informal', expressiveness: 'medium', tone: '', sample_lines: [], ...(x.personality.speech_style || {}) }
  x.personality.speech_style.sample_lines ||= []
  x.behavior_rules ||= []
  x.expertise = { strengths: [], limitations: [], ...(x.expertise || {}) }
  x.supervision = { ...DEFAULT_SUPERVISION, ...x.supervision }
  x.uncertainties ||= []
  return x
}

export function PersonaForm({ initial, onSubmit, submitText = '저장', busy }) {
  const [p, setP] = useState(() => withDefaults(initial))
  const [errors, setErrors] = useState([])
  const edit = (fn) =>
    setP((prev) => {
      const next = structuredClone(prev)
      fn(next)
      return next
    })
  const style = p.personality.speech_style

  function submit(e) {
    e.preventDefault()
    const cleaned = clean(p)
    // 항목을 입력하고 ‘추가’를 누르지 않은 채 저장해도 마지막 값이 사라지지 않도록 한다.
    const fields = new FormData(e.currentTarget)
    for (const [field, list] of [['pf-str', cleaned.expertise.strengths], ['pf-lim', cleaned.expertise.limitations], ['pf-values', cleaned.personality.values]]) {
      const draft = fields.get(field)?.trim()
      if (draft && !list.includes(draft)) list.push(draft)
    }
    const check = validatePersona(cleaned)
    setErrors(check.errors)
    if (check.ok) onSubmit(cleaned)
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <section className="space-y-4">
        <h2 className="section-title">기본 정보</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pf-name">
              이름 <span className="text-red-500">*</span>
            </label>
            <input id="pf-name" className="input" required maxLength={40} value={p.character.name} onChange={(e) => edit((x) => (x.character.name = e.target.value))} />
          </div>
          <div>
            <label className="label" htmlFor="pf-source">
              출처 또는 작품명
            </label>
            <input id="pf-source" className="input" maxLength={60} value={p.character.source} onChange={(e) => edit((x) => (x.character.source = e.target.value))} placeholder="자체 창작" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pf-ver">
            역할 또는 설정 기준
          </label>
          <input id="pf-ver" className="input" value={p.character.setting_version || ''} onChange={(e) => edit((x) => (x.character.setting_version = e.target.value))} placeholder="예) 기획서 검토 담당, 수학 학습 코치" />
        </div>
      </section>

      <SpecialtyEditor items={p.specialties} onChange={items => edit(x => { x.specialties = items })}/>
      <SupervisionFields value={p.supervision} onChange={(value) => edit((x) => (x.supervision = value))} />

      <section className="space-y-4">
        <h2 className="section-title">전문성</h2>
        <p className="hint -mt-2">학습·실무 요청에 참고할 분야를 하나씩 입력한 뒤 추가를 눌러 주세요.</p>
        <StringList id="pf-str" label="잘하는 분야" values={p.expertise.strengths} onChange={(v) => edit((x) => (x.expertise.strengths = v))} placeholder="예) 기획서 작성" />
        <StringList id="pf-lim" label="도움에 한계가 있는 분야" values={p.expertise.limitations} onChange={(v) => edit((x) => (x.expertise.limitations = v))} placeholder="예) 사내 자료에 대한 사실 확인" />
      </section>

      <section className="space-y-4">
        <h2 className="section-title">판단 원칙</h2>
        <RowList
          label="상황별 행동 기준"
          hint="어떤 기준으로 과제를 해석하고 결과를 검토할지 정해 주세요."
          rows={p.behavior_rules}
          onChange={(rows) => edit((x) => (x.behavior_rules = rows))}
          fields={[
            { key: 'condition', label: '상황 (예) 출처가 빠진 경우' },
            { key: 'response', label: '행동 (예) 확인이 필요한 주장을 표시' },
            { key: 'exception', label: '예외 (선택)' },
            { key: 'priority', label: '중요도', type: 'select', options: LEVEL },
          ]}
          makeEmpty={() => ({ condition: '', response: '', priority: 'medium' })}
          addText="원칙 추가"
        />
      </section>

      <section className="space-y-4">
        <h2 className="section-title">말투</h2>
        <div>
          <label className="label" htmlFor="pf-tone">
            말투 설명
          </label>
          <input id="pf-tone" className="input" value={style.tone} onChange={(e) => edit((x) => (x.personality.speech_style.tone = e.target.value))} placeholder="예) 차분하고 명확한 존댓말" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pf-formal">
              존댓말 / 반말
            </label>
            <select id="pf-formal" className="input" value={style.formality} onChange={(e) => edit((x) => (x.personality.speech_style.formality = e.target.value))}>
              <option value="informal">반말</option>
              <option value="formal">존댓말</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pf-expr">
              감정 표현
            </label>
            <select id="pf-expr" className="input" value={style.expressiveness} onChange={(e) => edit((x) => (x.personality.speech_style.expressiveness = e.target.value))}>
              {LEVEL.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>
        <RowList
          label="대사 예시"
          hint="요청을 받거나 결과를 검토할 때 사용할 말투를 적어 주세요."
          rows={style.sample_lines.map((s) => ({ line: s }))}
          onChange={(rows) => edit((x) => (x.personality.speech_style.sample_lines = rows.map((r) => r.line ?? '')))}
          fields={[{ key: 'line', label: '이 페르소나가 할 법한 한마디', wide: true }]}
          makeEmpty={() => ({ line: '' })}
          addText="대사 추가"
        />
      </section>

      <section className="space-y-4">
        <h2 className="section-title">성격과 가치관</h2>
        <RowList
          label="성격 특성"
          rows={p.personality.traits}
          onChange={(rows) => edit((x) => (x.personality.traits = rows))}
          fields={[
            { key: 'name', label: '특성 (예) 꼼꼼함' },
            { key: 'strength', label: '강도', type: 'range' },
          ]}
          makeEmpty={() => ({ name: '', strength: 0.5, confidence: 'high', basis: 'explicit' })}
          addText="특성 추가"
        />
        <StringList id="pf-values" label="가치관" values={p.personality.values} onChange={(v) => edit((x) => (x.personality.values = v))} placeholder="예) 동료와의 약속" />
      </section>

      <section className="space-y-4">
        <h2 className="section-title">아직 정하지 않은 부분</h2>
        <RowList
          label="확실하지 않은 점"
          hint="일상 대화에서 이 상황을 만나면 페르소나의 성격에 맞게 추론하되 단정하지 않아요."
          rows={p.uncertainties}
          onChange={(rows) => edit((x) => (x.uncertainties = rows))}
          fields={[{ key: 'question', label: '예) 이견이 있을 때 어떻게 조율하는가?', wide: true }]}
          makeEmpty={() => ({ question: '', status: 'unresolved' })}
          addText="항목 추가"
        />
      </section>

      {errors.length > 0 && (
        <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300" role="alert">
          <p className="font-semibold">고쳐야 할 부분</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="sticky bottom-20 md:bottom-4">
        <button className="btn btn-primary w-full shadow-lg" disabled={busy}>
          {submitText}
        </button>
      </div>
    </form>
  )
}
