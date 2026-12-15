/*
 * memory.js — 대화 기록과 기억 (대화방)
 * [담당: 오승민]   규격은 docs/INTERFACE.md
 *
 * 한 캐릭터와 대화방을 여러 개 둘 수 있다 (목적별로 따로, 또는 같은 목적으로 새로 시작).
 * 저장은 캐릭터마다 기록 하나에 대화방 목록을 넣는다:
 *   { personaId, chats: [ { id, purposeId, title, baseline?, work?, messages, createdAt, updatedAt } ], deletedChats, updatedAt }
 *   baseline: 비교용 단순 프롬프트 모드로 시작한 대화방 (다시 열어도 같은 방식으로 이어 가야 비교가 섞이지 않는다)
 * 왜 캐릭터마다 한 기록인가: 저장소(IndexedDB 칸, Supabase 표)를 바꾸지 않아도 되고,
 * 예전 기록 { personaId, messages } 도 읽을 때 자동으로 "첫 대화방"이 된다 (이전 작업 불필요).
 *
 * 메시지 모양: { role: 'user' | 'assistant', content, at(밀리초), purposeId, provider?, model? }
 *
 * chatId 를 생략하면 "가장 최근 대화방"을 쓴다 (예전처럼 캐릭터 id만으로 부르던 코드가 그대로 동작하게).
 *
 * TODO(오승민):
 *   [x] 작업방마다 고정 메모와 조건·결정 요약을 보관하고 관련 자료를 찾아 보낸다.
 *   [ ] 메시지 하나 삭제 / 다시 생성
 *
 * 여러 기기: 계정에 올릴 때·동기화할 때 대화방 단위로 합친다 (storage.js 의 mergeConversations).
 * 같은 대화방에 두 기기가 동시에 쓰면 그 대화방은 나중에 저장한 쪽이 남는다.
 */
import { AppError, ErrCode } from '../common/errors.js'
import { newId } from '../common/ids.js'
import { conversationsStore, chatsOfRecord, LEGACY_CHAT_ID, getActiveUser } from '../storage/storage.js'
import { normalizeWork, relevantPast, summarizePast } from './work.js'

export { LEGACY_CHAT_ID } // 예전 기록(대화방이 없던 때)을 옮긴 첫 대화방 id
export { normalizeWork, supervisionMode, WORK_LIMITS } from './work.js'

/** LLM에 보낼 최근 메시지 수 (토큰 절약) */
export const RECENT_MESSAGES = 20
const MAX_TITLE = 60

const lastOf = (chat) => chat.messages[chat.messages.length - 1] ?? null
const newest = (chats) => [...chats].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] ?? null
const cleanTitle = (t) => (typeof t === 'string' ? t.trim().slice(0, MAX_TITLE) : '')

/** 이 캐릭터의 대화방 목록과 지운 대화방 기록 */
async function readRecord(personaId) {
  const rec = await conversationsStore.get(personaId)
  return { chats: chatsOfRecord(rec), deletedChats: rec?.deletedChats || [] }
}

async function readChats(personaId) {
  return (await readRecord(personaId)).chats
}

// 같은 탭에서 체크리스트 저장과 답변 저장이 겹칠 때 한쪽이 사라지지 않도록
// 한 페르소나의 읽기 → 수정 → 쓰기를 호출 순서대로 처리한다.
const writes = new Map()
async function changeRooms(personaId, edit) {
  const user = getActiveUser()
  const key = JSON.stringify([user, personaId])
  const pending = writes.get(key) || Promise.resolve()
  const next = pending.catch(() => {}).then(async () => {
    if (user !== getActiveUser()) throw new AppError(ErrCode.CANCELLED, '계정 변경')
    if (!edit) return conversationsStore.remove(personaId)
    const record = await readRecord(personaId)
    if (user !== getActiveUser()) throw new AppError(ErrCode.CANCELLED, '계정 변경')
    const result = edit(record)
    await conversationsStore.put({ personaId, ...record })
    return result
  })
  writes.set(key, next)
  try {
    return await next
  } finally {
    if (writes.get(key) === next) writes.delete(key)
  }
}

function workOf(chat) {
  const work = normalizeWork(chat.work)
  // 구버전에서 온 긴 대화도 다음 메시지를 보내기 전부터 이전 조건을 볼 수 있다.
  if (!chat.work && chat.messages.length) work.status = 'doing'
  if (chat.work?.summary == null) work.summary = summarizePast(chat.messages.slice(0, -RECENT_MESSAGES))
  return work
}

/** 화면용 요약 */
function summary(personaId, chat) {
  return {
    personaId,
    chatId: chat.id,
    purposeId: chat.purposeId ?? null,
    title: chat.title || '',
    baseline: chat.baseline === true,
    hasWork: !!chat.work,
    work: workOf(chat),
    last: lastOf(chat),
    count: chat.messages.length,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
  }
}

/**
 * 대화방 하나의 메시지
 * @param {string} personaId
 * @param {string} [chatId] 생략하면 가장 최근 대화방
 * @returns {Promise<Array<object>>} 메시지 목록 (없으면 빈 배열)
 */
export async function loadHistory(personaId, chatId) {
  const chats = await readChats(personaId)
  const chat = chatId ? chats.find((c) => c.id === chatId) : newest(chats)
  return chat?.messages ?? []
}

/** 같은 작업방의 한 시점에서 현재 조건, 요약, 검색 결과와 최근 메시지를 함께 읽는다. */
export async function loadChatContext(personaId, chatId, userText) {
  const chats = await readChats(personaId)
  const room = chatId ? chats.find(c => c.id === chatId) : newest(chats)
  if (chatId && !room) throw new AppError(ErrCode.NOT_FOUND, '작업방을 찾을 수 없습니다')
  const history = room?.messages || []
  const work = room ? workOf(room) : normalizeWork()
  return {
    chatId: room?.id,
    work,
    history: recentMessages(history).filter(m => ['assistant', 'user'].includes(m?.role) && typeof m.content === 'string'),
    related: history.length > RECENT_MESSAGES ? relevantPast(history.slice(0, -RECENT_MESSAGES), userText, work.summary) : [],
  }
}

/** 짧은 글자만 남기기 (회사·모델 이름 기록용) */
const shortText = (v) => (typeof v === 'string' && v && v.length <= 200 ? v : null)

/**
 * 메시지 여러 개를 대화방 끝에 추가
 * AI 답변에는 어느 회사·모델이 답했는지(provider, model)도 같이 남긴다 (회사별 일관성 비교용)
 * @param {string} personaId
 * @param {Array<{role: string, content: string, purposeId?: string, provider?: string, model?: string}>} messages
 * @param {string} [chatId] 생략하면 가장 최근 대화방 (대화방이 없으면 새로 만든다). 없는 대화방 id면 NOT_FOUND
 */
export async function appendMessages(personaId, messages, chatId) {
  const now = Date.now()
  const added = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m, i) => {
      const msg = { role: m.role, content: m.content, at: m.at ?? now + i, purposeId: m.purposeId ?? null }
      if (m.role === 'assistant' && shortText(m.provider)) {
        msg.provider = m.provider
        if (shortText(m.model)) msg.model = m.model
      }
      return msg
    })
  return changeRooms(personaId, ({ chats }) => {
    let chat = chatId ? chats.find((c) => c.id === chatId) : newest(chats)
    if (chatId && !chat) throw new AppError(ErrCode.NOT_FOUND, '대화방을 찾을 수 없습니다')
    if (!chat) {
      chat = { id: newId('chat'), purposeId: added[0]?.purposeId ?? null, title: '', messages: [], createdAt: now }
      chats.push(chat)
    }
    if (added.length) {
      const first = chat.messages.length === 0
      chat.work = workOf(chat)
      if (first && chat.work.status === 'todo') chat.work.status = 'doing'
      chat.messages = chat.messages.concat(added)
      chat.work.summary = summarizePast(chat.messages.slice(0, -RECENT_MESSAGES))
    }
    chat.updatedAt = Date.now()
  })
}

/**
 * 새 대화방 만들기
 * @param {string} personaId
 * @param {{purposeId?: string|null, title?: string, baseline?: boolean, work?: object}} [opts] work가 있으면 메시지가 없어도 작업 목록에 보인다.
 * @returns {Promise<object>} 만든 대화방 요약 (chatId 포함)
 */
export async function createChat(personaId, { purposeId = null, title = '', baseline = false, work } = {}) {
  if (!personaId) throw new AppError(ErrCode.INVALID_ARG, '캐릭터 id가 없습니다')
  return changeRooms(personaId, ({ chats }) => {
    const now = Date.now()
    const chat = { id: newId('chat'), purposeId, title: cleanTitle(title), messages: [], createdAt: now, updatedAt: now }
    if (baseline) chat.baseline = true
    if (work) chat.work = normalizeWork({ ...work, summary: '' })
    chats.push(chat)
    return summary(personaId, chat)
  })
}

/**
 * 대화방 정보 바꾸기 (목적을 바꿔서 이어 할 때, 이름 바꾸기)
 * @param {{purposeId?: string|null, title?: string, work?: object}} patch work 안에서 전달한 값만 바꾼다. 자동 요약은 읽기 전용.
 * @returns {Promise<object>} 바뀐 대화방 요약
 */
export async function updateChat(personaId, chatId, patch = {}) {
  return changeRooms(personaId, ({ chats }) => {
    const chat = chats.find((c) => c.id === chatId)
    if (!chat) throw new AppError(ErrCode.NOT_FOUND, '대화방을 찾을 수 없습니다')
    if ('purposeId' in patch) chat.purposeId = patch.purposeId ?? null
    if ('title' in patch) chat.title = cleanTitle(patch.title)
    if (patch.work) {
      const previous = workOf(chat)
      chat.work = normalizeWork({ ...previous, ...patch.work, summary: previous.summary })
    }
    chat.updatedAt = Date.now()
    return summary(personaId, chat)
  })
}

/** 대화방 하나 정보 (없으면 null) */
export async function getChat(personaId, chatId) {
  const chat = (await readChats(personaId)).find((c) => c.id === chatId)
  return chat ? summary(personaId, chat) : null
}

/**
 * 이 캐릭터의 대화방 목록 (최근 순)
 * @returns {Promise<Array<{personaId, chatId, purposeId, title, baseline, last, count, createdAt, updatedAt}>>}
 */
export async function listChats(personaId) {
  const chats = await readChats(personaId)
  return chats.map((c) => summary(personaId, c)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

/**
 * 대화 기록 지우기
 * @param {string} personaId
 * @param {string} [chatId] 주면 그 대화방만, 생략하면 이 캐릭터의 대화방 전부 (캐릭터 삭제 때)
 */
export async function clearHistory(personaId, chatId) {
  if (!chatId) return changeRooms(personaId)
  return changeRooms(personaId, (record) => {
    // 지운 기록을 남긴다: 다른 기기에 남아 있던 이 대화방이 동기화 때 되살아나지 않게
    record.chats = record.chats.filter((c) => c.id !== chatId)
    record.deletedChats = [{ id: chatId, at: Date.now() }, ...record.deletedChats.filter((d) => d.id !== chatId)]
  })
}

/** 최근 n개만 고르기 (LLM 요청에 넣을 부분) */
export function recentMessages(history, n = RECENT_MESSAGES) {
  if (!Array.isArray(history) || n <= 0) return []
  return history.slice(-n)
}

/**
 * 작업 목록 화면용: 모든 페르소나의 대화와 미리 만든 작업방 (최근 순)
 * @returns {Promise<Array<{personaId, chatId, purposeId, title, last, count, createdAt, updatedAt}>>}
 */
export async function listConversations() {
  const all = await conversationsStore.list()
  return all
    .flatMap((rec) => chatsOfRecord(rec).map((c) => summary(rec.personaId, c)))
    .filter((c) => c.count > 0 || c.hasWork)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}
