// [담당: 오승민] 작업방별 조건과 오래된 대화의 로컬 발췌. 별도 AI 호출이나 외부 색인이 없다.
export const WORK_LIMITS = Object.freeze({ goal: 300, note: 2000, tasks: 30, task: 160 })
const modes = ['gentle', 'strict', 'off']
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''

/** 명시적인 'off'는 페르소나의 기본값보다 우선한다. */
export function supervisionMode(work, persona) {
  const fallback = persona?.supervision?.mode
  if (modes.includes(work?.mode)) return work.mode
  return modes.includes(fallback) ? fallback : 'off'
}

function localDeadline(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(value)) return ''
  const d = new Date(value)
  // 2월 31일처럼 Date가 다음 달로 보정하는 잘못된 날짜도 거른다.
  if (!Number.isFinite(d.getTime()) || d.getDate() !== Number(value.slice(8, 10))) return ''
  return value
}

function checklist(values) {
  if (!Array.isArray(values)) return []
  const seen = new Set()
  const tasks = []
  for (const item of values) {
    const text = clean(item?.text, WORK_LIMITS.task)
    if (!text) continue
    let id = clean(item.id, 80) || `task_${tasks.length}`
    while (seen.has(id)) id += '_'
    seen.add(id)
    tasks.push({ id, text, done: item.done === true })
    if (tasks.length === WORK_LIMITS.tasks) break
  }
  return tasks
}

/** 이전 백업도 그대로 열 수 있게 누락되거나 알 수 없는 값에는 기본값을 적용한다. */
export function normalizeWork(work) {
  return {
    goal: clean(work?.goal, WORK_LIMITS.goal),
    note: clean(work?.note, WORK_LIMITS.note),
    deadline: localDeadline(work?.deadline),
    mode: modes.includes(work?.mode) ? work.mode : '',
    status: ['todo', 'doing', 'done'].includes(work?.status) ? work.status : 'todo',
    tasks: checklist(work?.tasks),
    summary: clean(work?.summary, 1000),
  }
}

// 요청 전체가 길면 조건이나 검색어가 있는 주변만 발췌한다.
function excerpt(text, index, limit) {
  const start = Math.max(0, Math.min(index - 45, text.length - limit))
  return (start ? '…' : '') + text.slice(start, start + limit).trim() + (start + limit < text.length ? '…' : '')
}

const decision = /결정|확정|합의|조건|분량|형식|마감|제출|기한|반드시|필수|요건|제외|금지|변경|수정|바꿔|유지|기억|출처|기준|포함|목표|\d\s*(쪽|장|자|분|단어|개|줄|페이지)|deadline|must|format|limit|require/i
const MAX_EXCERPTS = 6

/** 최근 20개 바깥의 사용자 요청 중 조건·결정이 있는 문장을 우선하고, 시간순으로 제시한다. */
export function summarizePast(past) {
  const decisions = []
  const others = []
  const seen = new Set()
  for (let i = past.length - 1; i >= 0 && decisions.length < MAX_EXCERPTS; i--) {
    const m = past[i]
    if (m?.role !== 'user' || typeof m.content !== 'string') continue
    const text = m.content.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const index = text.search(decision)
    if (index < 0 && others.length === MAX_EXCERPTS) continue
    const line = excerpt(text, index, 135)
    if (seen.has(line)) continue
    seen.add(line)
    const picks = index >= 0 ? decisions : others
    picks.push({ i, line })
  }
  // 같은 우선순위에서는 최근 변경이 먼저 선택되며, 실제 표시할 때는 옛 조건부터 나온다.
  return [...decisions, ...others].slice(0, MAX_EXCERPTS)
    .sort((a, b) => a.i - b.i)
    .map(({ line }) => `• ${line}`)
    .join('\n')
}

const stopWords = new Set(['어떻게', '다시', '이번', '대해', '지금', '이전', '알려', '알려줘', '해줘', '정리', '해요', '주세요', 'the', 'for', 'and', 'can', 'you', 'please'])

/** 요약에 없는 이전 자료를 최대 세 곳에서 찾는다. 한국어 조사는 두 글자 이상 어근 뒤에서만 뗀다. */
export function relevantPast(past, query = '', summary = '') {
  const words = query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []
  const terms = [...new Set(words.map(w => w.replace(/(?<=[가-힣]{2})(?:에서|으로|에게|은|는|이|가|을|를|의|과|와|에)$/, '')))]
    .filter(w => !stopWords.has(w)).slice(0, 12)
  if (!terms.length) return []
  const hits = new Map()
  for (const [i, m] of past.entries()) {
    if (!['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' || m.provider === 'test') continue
    const text = m.content.replace(/\s+/g, ' ').trim()
    const lower = text.toLowerCase()
    const matches = terms.map(t => lower.indexOf(t)).filter(at => at >= 0)
    if (!matches.length) continue
    const line = excerpt(text, matches[0], 180)
    if (!summary.includes(line)) hits.set(line, { i, score: matches.length, role: m.role, line })
  }
  return [...hits.values()].sort((a, b) => b.score - a.score || b.i - a.i).slice(0, 3)
    .sort((a, b) => a.i - b.i).map(({ role, line }) => ({ role, text: line }))
}
