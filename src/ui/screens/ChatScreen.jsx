/*
 * ChatScreen.jsx — 캐릭터와 대화
 * [담당: 곽수호]
 *
 * 주소 (chatLinks.js 참고)
 *   새 대화 : /chat/:id?p=목적ID[&c=기타 목적 글][&b=1(비교용 단순 프롬프트)]
 *             → 첫 메시지를 보낼 때 대화방을 만들고 대화방 주소로 바꾼다 (보내지 않고 나가면 빈 대화방이 남지 않게)
 *   대화방  : /chat/:id/:chatId
 *
 * 목적을 바꾸면 "이 대화에서 이어서 / 새 대화로 시작" 중에서 고른다 (목적별로 기록이 섞이지 않게).
 */
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { scheduleExample, scheduleHint } from '../../api/schedule.js'
import { getPersona, specialtyFor } from '../../persona/persona.js'
import { getPurpose, CRISIS_NOTICE, CUSTOM_PURPOSE_ID } from '../../common/purposes.js'
import { AppError, ErrCode, isAbortError } from '../../common/errors.js'
import { apiChat } from '../../api/api.js'
import { configFor, setCurrentProvider, setTestMode } from '../../common/config.js'
import { loadHistory, clearHistory, createChat, getChat, updateChat, normalizeWork, supervisionMode } from '../../memory/memory.js'
import { useApp } from '../AppContext.jsx'
import { useAsync, downloadText } from '../hooks.js'
import { UserRoundCheck, Download, Clipboard, ArrowUpRight, ChevronDown, Paperclip, PanelRight, X, FlaskConical, ArrowUp, Square, Settings2 } from 'lucide-react'
import { WorkPanel } from '../components/WorkPanel.jsx'
import { MODE_LABELS } from '../workspace.js'
import { Avatar } from '../components/Avatar.jsx'
import { Icon } from '../components/Icons.jsx'
import { MessageText } from '../components/MessageText.jsx'
import { ConfirmModal, Modal } from '../components/Modal.jsx'
import { PurposePicker } from '../components/PurposePicker.jsx'
import { chatUrl, chatRoomUrl, chatTitle, purposeOfChat } from '../chatLinks.js'
import { ProviderSelect } from '../components/ProviderSelect.jsx'
import { pickProvider, providerLabel, rememberProvider, rememberedProvider } from '../providerChoice.js'

function Bubble({ role, name, meta, children, answer }) {
  const { toast } = useApp()
  if (role === 'user') return <div className="my-request">{children}</div>

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(answer)
      toast('답변을 복사했어요.')
    } catch {
      toast('복사 권한을 확인하거나 본문을 선택해 복사해 주세요.', 'error')
    }
  }
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Avatar name={name} size="sm"/>
      <div className="min-w-0 flex-1">
        <p className="mb-1.5 text-sm font-bold">{name}</p>
        {children}
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {meta && <p className="mr-2 text-xs text-stone-500 dark:text-stone-400">{meta}</p>}
          {answer && <>
            <button className="icon-btn size-8" aria-label="답변 복사" title="답변 복사" onClick={copyAnswer}><Clipboard size={15}/></button>
            <button className="icon-btn size-8" aria-label="답변 다운로드" title="답변 다운로드 (.md)"
              onClick={() => downloadText('작업-결과.md', answer, 'text/markdown;charset=utf-8')}><Download size={16}/></button>
          </>}
        </div>
      </div>
    </div>
  )
}

function Typing() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="답변 쓰는 중">
      {[0, 1, 2].map((i) => (
        <span key={i} className="typing-dot size-1.5 rounded-full bg-stone-400" />
      ))}
    </span>
  )
}

export function ChatScreen() {
  const { id, chatId } = useParams()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { configured, settings, readyProviders, updateSettings, toastError, toast, refreshData, dataVersion } = useApp()
  // 이 캐릭터와 대화할 회사: 지금 고른 값 → 이 캐릭터에서 마지막으로 쓴 회사 → 마지막에 쓴 회사 → 첫 회사
  // 고른 값은 캐릭터 id 와 같이 둔다 (다른 캐릭터 대화로 바로 넘어가도 이전 선택이 따라가지 않게)
  const [picked, setPicked] = useState({ id: null, provider: '' })
  const provider = pickProvider(readyProviders, picked.id === id ? picked.provider : '', rememberedProvider(id), settings.current)

  const { data: rec, loading } = useAsync(() => getPersona(id), [id, dataVersion])
  // 대화방 주소면 대화방 정보(목적·이름), 새 대화면 null.
  // 어느 대화방의 정보인지 같이 받아 둔다: 주소가 막 바뀐 순간에는 이전 결과가 남아 있어서 "없는 대화방"으로 착각하지 않게
  const chatKey = `${id}/${chatId || '?' + params.toString()}`
  const { data: chatRes, error: chatError } = useAsync(async () => ({ key: chatKey, chat: chatId ? await getChat(id, chatId) : null }), [chatKey, dataVersion])
  const chatLoading = !chatError && chatRes?.key !== chatKey
  const chat = chatLoading || chatError ? null : chatRes.chat
  let purpose = chatId ? (chat ? purposeOfChat(chat) : null) : getPurpose(params.get('p'), params.get('c'))
  // 비교용 단순 프롬프트: 새 대화는 주소(?b=1), 대화방은 만들 때 기억해 둔 값 (목록에서 다시 열어도 같은 방식으로)
  let baseline = chatId ? chat?.baseline === true : params.get('b') === '1'
  // 첫 메시지 뒤 대화방 주소로 바뀌는 순간에는 대화방 정보를 아직 못 읽었다 → 화면을 비우지 않고 직전 값을 그대로 쓴다
  const last = useRef({ purpose: null, baseline: false })
  if (purpose) last.current = { purpose, baseline }
  else if (chatId && chatLoading) ({ purpose, baseline } = last.current)
  // 대화방 정보를 읽는 중에는 보내기·목적 바꾸기를 막는다 (직전 대화방의 목적으로 보내지 않게)
  const roomLoading = Boolean(chatId) && chatLoading
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(null) // 받는 중인 답변 (null이면 대기 상태)
  const [confirmClear, setConfirmClear] = useState(false)
  const [purposeOpen, setPurposeOpen] = useState(false) // 목적 바꾸기 창
  const [pendingPurpose, setPendingPurpose] = useState(null) // { pid, custom } "이어서 / 새 대화" 묻는 중
  const [renaming, setRenaming] = useState(null) // 이름 바꾸기 입력값 (null이면 창 닫힘)
  const [announce, setAnnounce] = useState('') // 화면 읽기 프로그램에 답이 왔다고 알리기
  const abortRef = useRef(null)
  const bottomRef = useRef(null)
  const fileRef = useRef(null)
  const panelRef = useRef(null)
  const manageRef = useRef(null)
  const [mobile, setMobile] = useState(() => window.matchMedia?.('(max-width: 979px)').matches ?? false)
  const [panel, setPanel] = useState(!mobile)
  const [working, setWorking] = useState(false)
  const [modelTier, setModelTier] = useState('')
  const [changed, setChanged] = useState(null)
  const [attaching, setAttaching] = useState(false)
  const promoted = useRef(null)
  // 임시 작업방을 저장한 경우에만 같은 패널과 입력을 유지한다. 새 작업방에는 넘기지 않는다.
  const roomId = chatId && chatId !== promoted.current ? chatId : 'draft'
  const work = changed?.key === chatKey && (!chat || changed.stamp > chat.updatedAt) ? changed.work : chat?.work || normalizeWork()
  useEffect(() => {
    const width = window.matchMedia?.('(max-width: 979px)')
    const resize = (e) => { setMobile(e.matches); setPanel(!e.matches) }
    width?.addEventListener?.('change', resize)
    return () => width?.removeEventListener?.('change', resize)
  }, [])
  useEffect(() => {
    if (!mobile || !panel) return
    panelRef.current?.focus()
    const close = (e) => {
      if (e.key === 'Escape') {
        setPanel(false)
        manageRef.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [mobile, panel])
  useEffect(() => {
    setInput('')
    setModelTier('')
    if (fileRef.current) fileRef.current.value = ''
  }, [id, roomId])
  const inputRef = useRef(null)
  // 답을 받는 사이 화면을 떠났거나 다른 대화방으로 옮겼는지 알기 위해 (그러면 끝난 뒤 주소·기록을 건드리지 않는다)
  const keyRef = useRef(chatKey)
  keyRef.current = chatKey
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const shownKeyRef = useRef(null) // 지금 화면에 보이는 기록이 어느 대화방(주소) 것인지
  useEffect(() => {
    if (!chatId) {
      // 새 대화는 아직 기록이 없다. 단 다른 주소에서 옮겨 왔을 때만 비운다
      // (데이터 새로고침 때마다 비우면, 첫 메시지 뒤 대화방 주소로 바뀌는 순간 화면이 잠깐 비어 보임)
      if (shownKeyRef.current !== chatKey) setMessages([])
      shownKeyRef.current = chatKey
      return
    }
    shownKeyRef.current = chatKey
    let alive = true // 늦게 끝난 이전 대화방 읽기가 지금 대화방을 덮어쓰지 않게
    loadHistory(id, chatId).then((h) => alive && setMessages(h), toastError)
    return () => {
      alive = false
    }
  }, [id, chatId, chatKey, toastError])

  useEffect(() => {
    if (messages.length || streaming !== null) bottomRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages, streaming])

  // 화면을 떠나거나 다른 대화방으로 옮기면 받던 답을 멈춘다
  // (대화방 id 만 바뀌면 같은 화면이 계속 쓰여서, 떠날 때만 멈추면 다른 대화방 위에 답이 계속 쌓인다)
  useEffect(
    () => () => {
      abortRef.current?.abort()
      setStreaming(null) // 옮긴 대화방에 이전 대화방의 답이 잠깐 보이지 않게
    },
    [chatKey],
  )

  if (chatError)
    return (
      <div className="p-6 text-sm">
        대화방을 불러오지 못했어요.{' '}
        <Link to={`/characters/${id}`} className="font-semibold underline">
          페르소나로 돌아가기
        </Link>
      </div>
    )
  if (!chatId && (!params.get('p') || !purpose)) return <Navigate to={`/characters/${id}`} replace />
  if ((loading && !rec) || (rec && rec.id !== id) || (chatId && chatLoading && !purpose)) return <div className="p-6">불러오는 중…</div>
  if (!rec) return <Navigate to="/" replace />
  if (chatId && !chat && !chatLoading) return <Navigate to={`/characters/${id}`} replace /> // 지워진 대화방

  const name = rec.persona.character.name
  const busy = streaming !== null
  const customText = purpose.id === CUSTOM_PURPOSE_ID ? purpose.name : ''

  const supervisor = baseline ? null : rec.persona
  const cfg = configFor(provider, settings)
  const dualModels = provider !== 'test' && cfg.modelLight && cfg.modelHeavy && cfg.modelLight !== cfg.modelHeavy
  const tier = (dualModels && modelTier) || purpose.tier
  const mode = supervisionMode(work, supervisor)
  const blocked = busy || roomLoading || working || attaching

  async function saveWork(patch) {
    if (blocked) return false
    setWorking(true)
    try {
      const saved = chatId ? await updateChat(id, chatId, { work: patch })
        : await createChat(id, { purposeId: purpose.id, title: customText || patch.goal, baseline, work: patch })
      if (!mountedRef.current || keyRef.current !== chatKey) return false
      setChanged({ key: id + '/' + saved.chatId, stamp: saved.updatedAt, work: saved.work })
      if (!chatId) {
        promoted.current = saved.chatId
        nav(chatRoomUrl(id, saved.chatId), { replace: true })
      }
      refreshData()
      return true
    } catch (e) {
      toastError(e)
      return false
    } finally {
      setWorking(false)
    }
  }

  function prefill(text) {
    if (mobile) setPanel(false)
    setInput((draft) => draft.trim() ? draft + '\n\n' + text : text)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  async function addFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || blocked) return
    if (!/\.(txt|md|csv|tsv)$/i.test(file.name) || file.size > 120000) {
      return toast('120KB 이하의 TXT, MD, CSV, TSV 파일을 선택하세요.', 'error')
    }
    setAttaching(true)
    try {
      const content = await file.text()
      if (!mountedRef.current || keyRef.current !== chatKey) return
      if (!content.trim() || content.includes('\u0000') || content.includes('\ufffd') || content.length > 30000) {
        return toast('내용이 있는 UTF-8 텍스트를 3만 자 이내로 준비해 주세요.', 'error')
      }
      prefill('[참고 자료 · ' + file.name + ']\n' + content + '\n[자료 끝]\n')
      toast('입력란에 자료를 넣었어요. 보내기 전에 민감한 정보가 없는지 확인하세요.')
    } catch {
      toast('파일을 읽을 수 없어요.', 'error')
    } finally {
      setAttaching(false)
    }
  }

  async function send(e) {
    e?.preventDefault()
    const text = input.trim()
    if (!text || blocked) return
    // AI 연결이 없으면 대화방을 만들거나 입력을 지우지 않고 바로 알린다
    if (!provider) return toastError(new AppError(ErrCode.NOT_CONFIGURED, 'AI 연결 필요'))
    const prevCount = chatId ? messages.length : 0 // 보내기 전 저장된 메시지 수 (내 메시지가 저장됐는지 볼 때)
    setInput('')
    setMessages((m) => [...m, { role: 'user', content: text, at: Date.now() }])
    setStreaming('')
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const startKey = chatKey
    let cid = chatId
    try {
      // 새 대화면 첫 메시지 때 대화방을 만든다 ("기타" 목적은 쓴 글을 이름으로 남겨 목적 설명으로 쓴다)
      if (!cid) cid = (await createChat(id, { purposeId: purpose.id, title: customText, baseline })).chatId
      await apiChat({
        personaId: id,
        chatId: cid,
        purpose: { ...purpose, tier },
        userText: text,
        baseline,
        signal: ctrl.signal,
        config: cfg, // 위에서 고른 회사와 모델로 보낸다
        // 다른 대화방으로 옮긴 뒤에 늦게 온 조각은 새 대화방 화면에 쓰지 않는다
        onChunk: (c) => keyRef.current === startKey && setStreaming((s) => (s ?? '') + c),
      })
    } catch (err) {
      if (!isAbortError(err)) toastError(err)
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null
      const saved = cid ? await loadHistory(id, cid).catch(() => []) : [] // 저장된 기록이 기준
      const created = cid && cid !== chatId
      // 새로 만든 대화방에 아무것도 저장되지 않았으면(바로 멈춤·오류) 지운다 → 목록에 안 보이는 빈 대화방이 남지 않게
      if (created && saved.length === 0) await clearHistory(id, cid).catch(() => {})
      // 그사이 화면을 떠났거나 다른 대화방으로 옮겼으면 기록·주소·받는 중 표시를 건드리지 않는다
      // (사용자를 다시 끌고 오지 않게, 새 대화방에서 받고 있는 답을 지우지 않게 — 옮길 때 이미 정리됨)
      if (mountedRef.current && keyRef.current === startKey) {
        setStreaming(null)
        setMessages(saved)
        // 답이 오기 전에 실패해서 내 메시지가 저장되지 않았으면 입력칸에 돌려놓는다 (쓴 글이 사라지지 않게)
        const sentSaved = saved.length > prevCount
        if (!sentSaved) setInput((cur) => cur || text)
        const reply = saved.at(-1)
        if (sentSaved && reply?.role === 'assistant') setAnnounce(`${name}의 답: ${reply.content.slice(0, 200)}`)
        // 답을 다 받은 뒤에 대화방 주소로 바꾼다 (받는 도중에 바꾸면 화면이 기록을 다시 읽어 입력이 잠깐 사라짐)
        if (created && saved.length) {
          promoted.current = cid
          nav(chatRoomUrl(id, cid), { replace: true })
        }
        inputRef.current?.focus()
      }
      refreshData()
    }
  }

  /** 목적 바꾸기 창에서 골랐을 때 */
  function onPickPurpose(pid, custom) {
    setPurposeOpen(false)
    if (pid === purpose.id && (custom || '') === customText) return
    // 아직 대화방이 없으면 묻지 않고 그 목적의 새 대화로
    if (!chatId) return nav(chatUrl(id, pid, custom, baseline), { replace: true })
    // 대화방은 있는데 대화가 없으면 묻지 않고 이 대화방의 목적만 바꾼다 (빈 대화방이 남지 않게)
    if (messages.length === 0) return changeRoomPurpose(pid, custom)
    setPendingPurpose({ pid, custom })
  }

  /**
   * 이 대화방의 목적 바꾸기. "기타" 목적은 쓴 글이 대화방 이름이자 목적 설명이라
   * 기타로 바꾸면 이름을 그 글로, 기타에서 다른 목적으로 바꾸면 이름을 비운다 (예전 글이 이름으로 남지 않게)
   */
  async function changeRoomPurpose(pid, custom) {
    const patch = { purposeId: pid }
    if (pid === CUSTOM_PURPOSE_ID) patch.title = custom
    else if (purpose.id === CUSTOM_PURPOSE_ID) patch.title = ''
    try {
      await updateChat(id, chatId, patch)
      refreshData()
    } catch (e) {
      toastError(e)
    }
  }

  /** "이 대화에서 이어서": 대화방의 목적만 바꾼다 */
  function continueHere() {
    const { pid, custom } = pendingPurpose
    setPendingPurpose(null)
    return changeRoomPurpose(pid, custom)
  }

  /** "새 대화로 시작" */
  function startNew() {
    const { pid, custom } = pendingPurpose
    setPendingPurpose(null)
    promoted.current = null
    setInput('')
    setModelTier('')
    nav(chatUrl(id, pid, custom, baseline))
  }

  async function rename(e) {
    e.preventDefault()
    if (purpose.id === CUSTOM_PURPOSE_ID && !renaming.trim()) return // 기타 목적은 이름이 곧 목적이라 비울 수 없다
    try {
      await updateChat(id, chatId, { title: renaming })
      setRenaming(null)
      refreshData()
    } catch (err) {
      toastError(err)
    }
  }

  function chooseProvider(p) {
    setModelTier('')
    setPicked({ id, provider: p })
    rememberProvider(id, p) // 이 캐릭터는 다음에도 이 회사로
    updateSettings(() => setCurrentProvider(p)) // 새 캐릭터·만들기 화면의 기본값도 이 회사로
  }

  /** 이 대화방만 지우고 캐릭터 화면으로 */
  async function clear() {
    try {
      await clearHistory(id, chatId)
      refreshData()
      nav(`/characters/${id}`, { replace: true })
    } catch (e) {
      toastError(e)
    }
  }

  const from = chatId ? chatRoomUrl(id, chatId) : chatUrl(id, purpose.id, customText, baseline)
  const roomTitle = chat?.title || purpose.name
  const specialty = specialtyFor(supervisor, purpose.id)
  const isBudget = purpose.id === 'work_budget'
  const planner = !!(specialty && rec.origin === 'preset' && rec.id === 'yuuka' && purpose.id === 'work_planning')
  const suggestions = planner ? [scheduleExample] : isBudget ? purpose.examples : specialty ? [specialty.prompt, '진행 상황을 점검하고 다음에 끝낼 일 하나를 정해 줘.'] : work.goal ? [
    '작업 목표와 조건을 바탕으로 지금 할 일을 단계별로 정리해 줘.',
    '목표에 맞는 초안을 만들어 줘. 부족한 자료는 먼저 질문해 줘.',
  ] : purpose.examples || []

  return (
    <div className="room-shell">
      <div className="room-main" inert={mobile && panel}>
        <header className="room-bar">
          <Link to={chat?.hasWork ? '/chats' : `/characters/${id}`} className="icon-btn shrink-0" aria-label="뒤로"><Icon name="back"/></Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold" title={roomTitle}>{roomTitle}</h1>
            <button type="button" onClick={() => setPurposeOpen(true)} disabled={blocked} title="목적 바꾸기"
              className="flex max-w-full items-center gap-1 text-xs text-stone-500 hover:text-brand-700 dark:text-stone-400">
              <span className="truncate">{name} · {purpose.name}{baseline && ' · 비교용 단순 프롬프트'}</span><ChevronDown size={14}/>
              <span className="sr-only">목적 바꾸기</span>
            </button>
          </div>
          {chatId && <>
            <button className="icon-btn" onClick={() => setRenaming(chat?.title || '')} aria-label="대화방 이름 바꾸기" title="작업방 이름 바꾸기" disabled={blocked}><Icon name="pen"/></button>
            <button className="icon-btn" onClick={() => setConfirmClear(true)} aria-label="이 대화방 지우기" title="작업방 삭제" disabled={blocked}><Icon name="trash"/></button>
          </>}
          <button ref={manageRef} type="button" className="manage-action" onClick={() => setPanel(!panel)} aria-expanded={panel} aria-controls="work-management">
            <PanelRight size={17}/><span>작업 관리</span>
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="message-area">
            {purpose.crisis_notice && <p className="rounded-xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-900 dark:bg-sky-950/40 dark:text-sky-200" role="note">{CRISIS_NOTICE}</p>}
            {!configured && <div className="connect-work">
              <p>{planner ? '키 없이 테스트하면 작업별 소요 시간과 시작 시각을 이 기기에서 계산해요.' : isBudget ? '키 없이 테스트하면 입력한 원화 금액을 이 기기에서 검산해요.' : 'AI를 연결하거나 예시 답변으로 먼저 체험해 보세요.'}</p>
              <div className="flex flex-wrap gap-2">
                <Link to="/setup" state={{ from }} className="btn btn-secondary"><Settings2 size={15}/>AI 연결하기</Link>
                <button className="btn btn-primary" onClick={() => updateSettings(() => setTestMode(true))}><FlaskConical size={15}/>키 없이 테스트</button>
              </div>
            </div>}
            {!messages.length && !busy && (
              <div className="empty-room">
                <Link className="inline-flex" to={`/characters/${id}`} aria-label={name + ' 프로필'}><Avatar name={name} size="lg" className="size-16"/></Link>
                <h2>{name} · {purpose.id === CUSTOM_PURPOSE_ID ? '직접 설정한 업무' : purpose.name}</h2>
                <p>{planner ? scheduleHint : isBudget ? '예산과 지출을 한 줄에 하나씩 적거나, 아래 예시를 눌러 수정해 보세요.' : specialty?.description || work.goal || purpose.description}</p>
                {mode !== 'off' && <button className="mode-indicator" onClick={() => setPanel(true)}><UserRoundCheck size={15}/>{MODE_LABELS[mode]}</button>}
                <div className="examples">
                  {suggestions.map((ex) => <button type="button" key={ex} onClick={() => prefill(ex)}><span className="whitespace-pre-line text-left">{ex}</span><ArrowUpRight size={16}/></button>)}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <Bubble key={`${m.at}-${i}`} role={m.role} name={name} answer={m.role === 'assistant' && m.content}
                meta={m.provider ? [providerLabel(m.provider), m.model].filter(Boolean).join(' · ') : ''}>
                {m.role === 'user' ? <span className="whitespace-pre-wrap">{m.content}</span> : <MessageText text={m.content}/>}
              </Bubble>
            ))}
            {busy && (
              <Bubble role="assistant" name={name} meta={providerLabel(provider)}>
                {streaming ? <MessageText text={streaming}/> : <Typing/>}
              </Bubble>
            )}
            <div ref={bottomRef}/>
            <p className="sr-only" aria-live="polite">{announce}</p>
          </div>
        </div>
        <form onSubmit={send} className="room-composer">
          <div className="compose-field">
            <textarea ref={inputRef} rows={2} value={input} aria-label="메시지"
              placeholder="요청을 입력하거나 참고 자료를 붙여 넣으세요."
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
              }}/>
            <div className="flex items-center gap-2">
              <input ref={fileRef} hidden type="file" accept=".txt,.md,.csv,.tsv" onChange={addFile}/>
              <button className="icon-btn size-9" type="button" disabled={blocked} aria-label="참고 자료 넣기" title="TXT, MD, CSV, TSV 자료 넣기" onClick={() => fileRef.current?.click()}><Paperclip size={18}/></button>
              <ProviderSelect compact value={provider} onChange={chooseProvider} tier={tier} disabled={blocked}/>
              {dualModels && <select value={modelTier} aria-label="모델 등급" className="tier-select rounded-lg px-2 py-1.5 text-xs font-semibold" onChange={(e) => setModelTier(e.target.value)} disabled={blocked}>
                <option value="">기본 · {purpose.tier === 'heavy' ? '고성능' : '저비용'}</option>
                <option value="light">저비용</option><option value="heavy">고성능</option>
              </select>}
              <div className="flex-1"/>
              {busy ? <button type="button" className="btn btn-secondary size-10 p-0" onClick={() => abortRef.current?.abort()} aria-label="답변 중단"><Square size={16} fill="currentColor"/></button>
                : <button className="btn btn-primary size-10 p-0" disabled={!input.trim() || blocked} aria-label="보내기"><ArrowUp size={21}/></button>}
            </div>
          </div>
          <p>{provider === 'test' ? (isBudget || planner) ? '테스트 모드 · 입력값은 기기에서 계산하고 피드백은 예시로 표시합니다.' : '테스트 모드에서는 실제 AI를 호출하지 않고 예시 답변을 표시합니다.' : '전송 전 자료와 고정 메모에 민감한 정보가 없는지 확인하세요.'}</p>
        </form>
      </div>
      {panel && mobile && <div className="panel-dim" aria-hidden="true" onClick={() => setPanel(false)}/>}
      <aside className="room-management" ref={panelRef} tabIndex={-1} aria-label="작업 관리" id="work-management" hidden={!panel}
        role={mobile && panel ? 'dialog' : undefined} aria-modal={mobile && panel || undefined}>
        <div className="management-head">
          <h2 className="font-bold">작업 관리</h2>
          <button className="icon-btn size-8" aria-label="작업 관리 닫기" onClick={() => setPanel(false)}><X size={18}/></button>
        </div>
        <WorkPanel key={id + '/' + roomId} work={work} persona={supervisor} onSave={saveWork} onRequest={prefill} disabled={blocked}/>
      </aside>

      <ConfirmModal open={confirmClear} title="작업방을 삭제할까요?" danger confirmText="지우기" onConfirm={clear} onClose={() => setConfirmClear(false)}>
        “{chatTitle(chat)}”의 대화와 작업 조건, 할 일이 모두 지워져요. 다른 작업방과 페르소나는 그대로 남아요.
      </ConfirmModal>

      <Modal open={purposeOpen} title="목적 바꾸기" onClose={() => setPurposeOpen(false)}>
        <PurposePicker onSelect={onPickPurpose} />
      </Modal>

      <Modal
        open={!!pendingPurpose}
        title="이 대화에서 이어서 할까요?"
        onClose={() => setPendingPurpose(null)}
        actions={
          <>
            <button className="btn btn-ghost" onClick={continueHere}>
              이어서 하기
            </button>
            <button className="btn btn-primary" onClick={startNew}>
              새 대화로 시작
            </button>
          </>
        }
      >
        새 대화로 시작하면 지금 대화는 그대로 남고, 목적에 맞는 대화방이 따로 생겨요. 이어서 하면 지금까지의 대화를 기억한 채로 목적만 바뀌어요.
      </Modal>

      <Modal
        open={renaming !== null}
        title="작업방 이름"
        onClose={() => setRenaming(null)}
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => setRenaming(null)}>
              취소
            </button>
            <button className="btn btn-primary" form="rename-chat" disabled={purpose.id === CUSTOM_PURPOSE_ID && !renaming?.trim()}>
              저장
            </button>
          </>
        }
      >
        <form id="rename-chat" onSubmit={rename}>
          <label className="sr-only" htmlFor="chat-title">
            새 이름
          </label>
          <input
            id="chat-title"
            className="input"
            value={renaming ?? ''}
            maxLength={60}
            placeholder={purpose.id === CUSTOM_PURPOSE_ID ? '직접 쓴 목적' : purpose.name}
            onChange={(e) => setRenaming(e.target.value)}
            autoFocus
          />
          <p className="hint">{purpose.id === CUSTOM_PURPOSE_ID ? '직접 쓴 목적이라 이름이 곧 목적 설명이에요.' : '비우면 목적 이름으로 보여요.'}</p>
        </form>
      </Modal>
    </div>
  )
}
