// [담당: 곽수호] 설정 근거와 업무에 맞춰 해석한 추천을 구분해 보여 준다.
import { Link } from 'react-router'
import { ArrowRight, BookOpen, ChevronDown, ExternalLink, Search } from 'lucide-react'
import { safeSourceUrl } from '../../persona/schema.js'
import { getPurpose } from '../../common/purposes.js'

const reliability = { high: '높음', medium: '보통', low: '낮음' }
const text = (value) => typeof value === 'string' ? value.trim() : ''

export function evidenceText(item) {
  const scene = [text(item.situation), text(item.action)].filter(Boolean).join(' → ')
  return (item.type === 'scene' ? scene : text(item.observation)) || scene || text(item.observation) || '구체적인 기록이 없어요.'
}

// 외부 자료는 검색 결과와 가져온 JSON 모두에서 올 수 있다.
function webUrl(value) {
  const url = safeSourceUrl(value)
  return url ? new URL(url) : null
}

// 같은 페이지를 근거 여러 개가 공유해도 외부 링크는 한 번만 표시한다.
function groupSources({ sources, persona }) {
  const groups = new Map()
  for (const source of Array.isArray(sources) ? sources : []) {
    const url = webUrl(source?.url)
    if (url && !groups.has(url.href)) {
      groups.set(url.href, { url, title: text(source.title), listed: true, records: [] })
    }
  }
  for (const [index, item] of (persona.evidence ?? []).entries()) {
    const url = webUrl(item.url)
    const title = text(item.source)
    const key = url?.href || `text:${title}`
    if (!groups.has(key)) groups.set(key, { url, title, listed: false, records: [] })
    const group = groups.get(key)
    if (!group.title) group.title = title
    group.records.push({ index, item })
  }
  return [...groups.values()].sort((a, b) => (a.records[0]?.index ?? Infinity) - (b.records[0]?.index ?? Infinity))
}

// 파일로 실행할 때도 HashRouter 주소를 바꾸지 않고 해당 근거를 연다.
function reveal(index) {
  const evidence = document.getElementById(`profile-evidence-${index}`)
  if (!evidence) return
  evidence.closest('details').open = true
  evidence.focus({ preventScroll: true })
  evidence.scrollIntoView?.({ block: 'center' })
}

export function EvidenceRefs({ ids, evidence }) {
  if (!Array.isArray(ids) || !evidence?.length) return null
  const indexes = evidence.flatMap((item, i) => ids.includes(item.id) ? [i] : [])
  if (!indexes.length) return null
  return (
    <span className="inline-flex flex-wrap gap-1">
      {indexes.map((i) => (
        <button key={i} type="button" aria-controls={`profile-evidence-${i}`} onClick={() => reveal(i)}
          className="rounded-md bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-brand-50 hover:text-brand-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:text-brand-300">
          근거 {i + 1}
        </button>
      ))}
    </span>
  )
}

export function ResearchLink({ rec }) {
  if (!['preset', 'search'].includes(rec.origin)) return null
  const { name, source } = rec.persona.character
  const test = rec.generation?.researchers?.some((r) => r.provider === 'test')
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
      {rec.origin === 'preset' && <p>공개 자료를 바탕으로 만든 비공식 예시입니다.</p>}
      {rec.origin === 'search' && !test && !rec.sources?.length && <p className="text-amber-700 dark:text-amber-300">인용 링크를 받지 못했어요. 공개 자료와 대조한 뒤 사용하세요.</p>}
      {test && <p>테스트 모드로 만든 예시예요. 실제 웹 검색은 하지 않았어요.</p>}
      <Link to={`/create?name=${encodeURIComponent(name)}&source=${encodeURIComponent(source)}`}
        className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline dark:text-brand-300">
        <Search size={14} />웹에서 다시 조사해 새 프로필 만들기
      </Link>
    </div>
  )
}

export function SpecialtyList({ rec }) {
  const { specialties, evidence } = rec.persona
  if (!specialties?.length) return null
  return (
    <section className="mb-5">
      <h2 id="profile-specialties" tabIndex={-1} className="section-title scroll-mt-20">추천 특화 업무</h2>
      <p className="mt-1 mb-3 text-sm leading-relaxed text-stone-500 dark:text-stone-400">캐릭터의 설정을 업무에 맞게 해석한 제안이에요. 시작하기 전에 단계와 요청문을 확인할 수 있어요.</p>
      <ul className="grid gap-3">
        {specialties.map((specialty, i) => (
          <li key={i} className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="rounded-md bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                  {getPurpose(specialty.purposeId)?.name || '특화 업무'}
                </span>
                <h3 className="font-bold">{specialty.title}</h3>
              </div>
              <Link to={`/new?persona=${encodeURIComponent(rec.id)}&specialty=${i}`} aria-label={`${specialty.title} 시작`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700">
                시작하기<ArrowRight size={14} />
              </Link>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">{specialty.description}</p>
            <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-2">
              <EvidenceRefs ids={specialty.evidence_ids} evidence={evidence} />
              <details className="group min-w-0 flex-1">
                <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 text-xs font-semibold whitespace-nowrap text-brand-700 dark:text-brand-300">
                  작업 순서와 요청문<ChevronDown size={14} className="group-open:rotate-180" />
                </summary>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm">{specialty.steps.map((step, j) => <li key={j}>{step}</li>)}</ol>
                <p className="mt-3 rounded-xl bg-stone-50 p-3 text-sm leading-relaxed whitespace-pre-wrap dark:bg-stone-950/70">{specialty.prompt}</p>
              </details>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function EvidencePanel({ rec }) {
  const groups = groupSources(rec)
  const questions = rec.persona.uncertainties || []
  if (!groups.length && !questions.length) return null
  const count = rec.persona.evidence?.length || 0
  const urls = groups.filter((g) => g.url).length
  return (
    <details className="card group mb-7 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
        <BookOpen size={19} className="shrink-0 text-brand-600 dark:text-brand-300" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">설정 근거와 출처</span>
          <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400">
            근거 {count}건 · 원문 링크 {urls}개 · 불확실한 점 {questions.length}개
          </span>
        </span>
        <ChevronDown size={17} className="shrink-0 group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        {count > 0 && <p className="text-xs leading-relaxed text-stone-500 dark:text-stone-400">신뢰도는 프로필에 기록된 평가예요. 원문과 비교해 확인해 주세요.</p>}
        {groups.map(({ title, url, listed, records }, i) => (
          <section key={i}>
            {url ? (
              <a href={url.href} target="_blank" rel="noopener noreferrer"
                className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
                {title && title !== url.href && <span>{title}</span>}
                <span className="inline-flex items-center gap-1 text-xs font-medium">{url.hostname}<ExternalLink size={13} /></span>
              </a>
            ) : <h3 className="font-semibold">{title || '출처 미기재'}</h3>}
            {url && !listed && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">프로필에만 기재된 링크</span>}
            {!url && rec.origin === 'search' && <p className="text-xs text-amber-700 dark:text-amber-400">원문 주소 미확인</p>}
            <ul>
              {records.map(({ item, index }) => (
                <li id={`profile-evidence-${index}`} key={index} tabIndex={-1}
                  className="mt-2 rounded-xl bg-stone-50 px-3 py-2.5 focus:outline-2 focus:outline-brand-400 dark:bg-stone-950/70">
                  <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
                    <span>근거 {index + 1}</span><span>· {item.type === 'scene' ? '상황과 행동' : '설정 설명'}</span>
                    <span className="ml-auto">신뢰도 {reliability[item.reliability] || '미평가'}</span>
                  </p>
                  <p className="mt-1 leading-relaxed">{evidenceText(item)}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {questions.length > 0 && (
          <section className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
            <h3 className="font-semibold text-amber-900 dark:text-amber-200">불확실한 점</h3>
            <ul className="mt-1.5 space-y-1.5">
              {questions.map((u, i) => (
                <li key={i} className="flex gap-2 leading-relaxed">
                  <span className="shrink-0 font-semibold text-amber-700 dark:text-amber-300">{u.status === 'inferred' ? '추론' : '미확인'}</span>
                  {u.question}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </details>
  )
}
