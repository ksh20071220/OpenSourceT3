/*
 * CreateScreen.jsx — 새 캐릭터 만들기 (검색 / 설정 글 / 직접 입력 / 파일 가져오기)
 * [담당: 곽수호]
 */
import { useEffect, useRef, useState } from 'react'
import { CharacterStart } from '../components/CharacterStart.jsx'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { createPersonaFromSearch, createPersonaFromText, importPersonaJson, DEFAULT_SUPERVISION } from '../../persona/persona.js'
import { errorMessage, isAbortError } from '../../common/errors.js'
import { configFor, setCurrentProvider } from '../../common/config.js'
import { useApp } from '../AppContext.jsx'
import { pickTextFile } from '../hooks.js'
import { Page, PageHeader } from '../components/Layout.jsx'
import { Icon } from '../components/Icons.jsx'
import { ProviderSelect } from '../components/ProviderSelect.jsx'
import { SupervisionFields } from '../components/PersonaForm.jsx'
import { pickProvider, providerLabel } from '../providerChoice.js'

const MODES = [
  { id: 'form', icon: 'pen', title: '직접 입력하기', desc: '전문 분야, 판단 원칙, 슈퍼바이징 방식을 직접 정해요. API 키 없이 시작할 수 있어요.' },
  { id: 'text', icon: 'sparkle', title: '설정 글로 만들기', desc: '맡길 역할과 일하는 방식을 적으면 AI가 페르소나로 정리해요.' },
  { id: 'search', icon: 'search', title: '검색으로 만들기', desc: '웹에서 캐릭터의 역할과 행적을 찾아 점검 방식과 특화 업무를 추천해요.' },
  { id: 'import', icon: 'upload', title: 'JSON 파일 가져오기', desc: '저장해 둔 페르소나와 슈퍼바이징 설정을 불러와요.' },
]

function Progress({ progress, onCancel, search }) {
  return (
    <div className="card p-5" role="status" aria-live="polite">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold">{progress.step}</span>
        <span className="tabular-nums text-stone-500">{progress.percent}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
        <div className="h-full rounded-full bg-brand-500 transition-all duration-500" style={{ width: `${progress.percent}%` }} />
      </div>
      <p className="mt-3 text-xs text-stone-500 dark:text-stone-400">
        {search ? '검색과 인격 추론에 1~2분 걸릴 수 있어요. 고성능 모델과 웹 검색 요금이 들어요.' : '설정 글 분석에 1분쯤 걸릴 수 있어요. 고성능 모델 요금이 들어요.'}
      </p>
      <button className="btn btn-ghost mt-3" onClick={onCancel}>
        중단
      </button>
    </div>
  )
}

export function CreateScreen() {
  const nav = useNavigate()
  const { configured, settings, readyProviders, updateSettings, refreshData, toast, toastError } = useApp()
  // 만들 때 쓸 회사: 고른 값 → 마지막에 쓴 회사 → 첫 회사 (키가 있는 회사 중에서)
  const [picked, setPicked] = useState('')
  const provider = pickProvider(readyProviders, picked, settings.current)
  // 교차 검증: 키를 넣은 다른 실제 회사들도 같이 조사 (테스트 모드는 빼고)
  const others = provider === 'test' ? [] : readyProviders.filter((p) => p !== provider && p !== 'test')
  const [crossOn, setCrossOn] = useState(false)
  const crossCheck = crossOn && others.length > 0
  const [params] = useSearchParams()
  const [mode, setMode] = useState(params.get('mode') === 'search' || params.has('name') ? 'search' : null)
  const [auto, setAuto] = useState(true)
  const [form, setForm] = useState({ name: (params.get('name') || '').slice(0,40), source: (params.get('source') || '').slice(0,60), keywords: '', text: '' })
  const searchBlocked = mode === 'search' && (!configured || !provider || provider === 'test')
  const from = '/create?' + new URLSearchParams({ mode:'search', name:form.name, source:form.source })
  const [supervision, setSupervision] = useState(DEFAULT_SUPERVISION)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')
  const abortRef = useRef(null)
  // 만드는 도중 메뉴로 다른 화면에 가면 멈춘다 (고성능 모델·검색 요금이 계속 나가지 않게)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      abortRef.current?.abort()
    }
  }, [])
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function choose(m) {
    setError('')
    if (m === 'form') return nav('/create/form')
    if (m === 'import') {
      const text = await pickTextFile()
      if (!text) return
      try {
        const rec = await importPersonaJson(text)
        refreshData()
        toast(`${rec.persona.character.name}을(를) 가져왔어요.`)
        nav(`/characters/${rec.id}`)
      } catch (e) {
        toastError(e)
      }
      return
    }
    setMode(m)
  }

  async function run(e) {
    e.preventDefault()
    setError('')
    if (searchBlocked || !configured || progress) return
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setProgress({ percent: 0, step: '준비 중' })
    try {
      const common = {
        name: form.name,
        source: form.source,
        autoWork: true,
        supervision: auto ? undefined : supervision,
        onProgress: setProgress,
        signal: ctrl.signal,
        config: configFor(provider, settings),
        crossCheck: crossCheck ? others.map((p) => configFor(p, settings)) : undefined,
      }
      const rec =
        mode === 'search'
          ? await createPersonaFromSearch({ ...common, keywords: form.keywords })
          : await createPersonaFromText({ ...common, text: form.text })
      refreshData()
      // 교차 검증에서 일부 회사가 실패했으면 알려 준다 (나머지 회사 결과로 만들어졌음)
      const failed = (rec.generation?.researchers || []).filter((r) => !r.ok).map((r) => providerLabel(r.provider))
      toast(
        failed.length
          ? `'${rec.persona.character.name}' 페르소나를 만들었어요. ${failed.join('·')}의 조사는 실패해서 나머지 회사 결과로 만들었어요.`
          : `'${rec.persona.character.name}' 페르소나를 만들었어요.`,
      )
      // 그사이 다른 화면으로 갔으면 끌고 오지 않는다 (만든 캐릭터는 홈에서 보임)
      if (mountedRef.current) nav(`/characters/${rec.id}`)
    } catch (err) {
      if (!isAbortError(err) && mountedRef.current) setError(errorMessage(err))
    } finally {
      abortRef.current = null
      if (mountedRef.current) setProgress(null)
    }
  }

  if (!mode) {
    return (
      <Page>
        <PageHeader title="새 페르소나 만들기" back="/personas" subtitle="업무에 맞는 전문 분야와 피드백 방식을 정해 보세요." />
        <CharacterStart presetOnly/>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => choose(m.id)} className="card flex items-start gap-3 p-4 text-left transition hover:border-brand-400 dark:hover:border-brand-600">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                <Icon name={m.icon} />
              </span>
              <span>
                <span className="block font-bold">{m.title}</span>
                <span className="mt-0.5 block text-sm text-stone-500 dark:text-stone-400">{m.desc}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-6 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
          만든 페르소나는 이 브라우저에 저장돼요. 로그인하면 내 계정에 동기화돼요. 작품 속 캐릭터는 개인적인 용도로만 써 주세요.
        </p>
      </Page>
    )
  }

  const meta = MODES.find((m) => m.id === mode)
  return (
    <Page>
      <div className="mb-5 flex items-center gap-2">
        <button className="icon-btn -ml-2" onClick={() => !progress && setMode(null)} aria-label="뒤로" disabled={!!progress}>
          <Icon name="back" />
        </button>
        <div>
          <h1 className="text-xl font-bold md:text-2xl">{meta.title}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">{meta.desc}</p>
        </div>
      </div>

      {!progress && mode === 'search' && <CharacterStart presetOnly/>}
      {(searchBlocked || !configured) && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {searchBlocked ? '웹 조사는 검색을 지원하는 AI의 API 키가 필요해요. ' : 'AI로 만들려면 먼저 '}
          <Link to="/setup" state={mode === 'search' ? { from } : undefined} className="font-semibold underline">
            AI 연결
          </Link>에서 설정해 주세요.
        </p>
      )}

      {progress ? (
        <Progress progress={progress} search={mode === 'search'} onCancel={() => abortRef.current?.abort()} />
      ) : (
        <form onSubmit={run} className="space-y-4">
          <div>
            <ProviderSelect
              label="사용할 AI"
              tier="heavy"
              value={provider}
              onChange={(p) => {
                setPicked(p)
                updateSettings(() => setCurrentProvider(p)) // 다음에도 이 회사가 기본값
              }}
            />
            {readyProviders.length > 0 && provider !== 'test' && (
              <p className="hint">
                {mode === 'search'
                  ? '웹 검색과 모델 사용료가 발생할 수 있어요. 이름, 작품명과 키워드가 선택한 AI에 전달돼요.'
                  : '고성능 모델이 설정 글을 분석하고 저비용 모델이 페르소나를 정리해요.'}
              </p>
            )}
            {others.length > 0 && (
              <label className="mt-3 flex items-start gap-2 rounded-xl bg-stone-100 p-3 text-sm dark:bg-stone-800/60">
                <input type="checkbox" className="mt-0.5 accent-brand-600" checked={crossOn} onChange={(e) => setCrossOn(e.target.checked)} />
                <span>
                  {others.map(providerLabel).join('·')}로도 따로 조사해서 교차 검증
                  <span className="hint block">
                    여러 회사가 같이 찾은 특징은 신뢰도를 올리고, 서로 다른 점은 "불확실"로 남겨요. 조사는 동시에 해서 시간은 조금만 늘지만, 요금은 회사
                    수({others.length + 1}곳)만큼 늘어요.
                  </span>
                </span>
              </label>
            )}
          </div>
          <div>
            <label className="label" htmlFor="c-name">
              페르소나 이름 <span className="text-red-500">*</span>
            </label>
            <input id="c-name" placeholder={mode === 'search' ? '예) 하야세 유우카' : ''} className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} required />
          </div>
          <div>
            <label className="label" htmlFor="c-source">
              출처 또는 작품명
            </label>
            <input
              id="c-source"
              className="input"
              value={form.source}
              onChange={(e) => set({ source: e.target.value })}
              placeholder={mode === 'search' ? '예) 블루 아카이브' : '비우면 "자체 창작"'}
              maxLength={60}
            />
          </div>
          {mode === 'search' ? (
            <div>
              <label className="label" htmlFor="c-kw">
                추가 키워드·설정
              </label>
              <input id="c-kw" className="input" value={form.keywords} onChange={(e) => set({ keywords: e.target.value })} placeholder="예) 프로젝트 일정 조율, 문서 검토 사례" maxLength={120} />
              <p className="hint">관심 있는 업무나 특정 시점의 설정을 적어 주세요.</p>
            </div>
          ) : (
            <div>
              <label className="label" htmlFor="c-text">
                설정 글 <span className="text-red-500">*</span>
              </label>
              <textarea
                id="c-text"
                className="input min-h-48"
                value={form.text}
                onChange={(e) => set({ text: e.target.value })}
                placeholder={'어떤 일을 잘하고 무엇을 기준으로 판단하나요?\n예) 제품 기획자. 고객 인터뷰를 요약할 때 직접 인용과 추론을 구분한다. 문서 검토 시 실행할 일과 담당자가 빠졌는지 먼저 살핀다.'}
                minLength={10}
                maxLength={6000}
                required
              />
              <p className="hint">{form.text.length} / 6000자</p>
            </div>
          )}
          <div className="rounded-xl bg-brand-50 p-4 text-sm dark:bg-brand-900/30">
            <label className="flex items-start gap-2 font-semibold">
              <input className="mt-1 accent-brand-600" type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}/>
              캐릭터 설정에서 슈퍼바이징 자동 추천
            </label>
            <p className="mt-2 leading-relaxed text-stone-600 dark:text-stone-300">
              {provider === 'test' && mode === 'text' ? '테스트 모드에서는 입력한 글을 분석하지 않고 예시 프로필을 만듭니다.' :
              '역할과 행동에 근거해 특화 업무를 최대 3개 추천해요. 말투와 업무 방식은 편집 가능한 프로필에 저장하고 AI에 요청할 때 적용해요. 모델 자체를 재학습하지 않아요.'}
            </p>
          </div>
          {!auto && <SupervisionFields value={supervision} onChange={setSupervision} />}
          {error && (
            <p className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-300" role="alert">
              <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
          <button className="btn btn-primary w-full" disabled={searchBlocked || !configured || !form.name.trim()}>
            <Icon name="sparkle" className="size-4" /> 만들기
          </button>
        </form>
      )}
    </Page>
  )
}
