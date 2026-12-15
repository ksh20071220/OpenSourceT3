// [오승민] 대화 기록·저장소 테스트
import { describe, it, expect, beforeEach } from 'vitest'
import {
  appendMessages,
  loadHistory,
  clearHistory,
  recentMessages,
  listConversations,
  createChat,
  updateChat,
  getChat,
  loadChatContext,
  normalizeWork,
  supervisionMode,
  WORK_LIMITS,
  listChats,
  LEGACY_CHAT_ID,
} from './memory.js'
import { conversationsStore } from '../storage/storage.js'
import {
  setActiveUser,
  personasStore,
  hasGuestData,
  copyGuestDataToAccount,
  clearLocalData,
  exportAll,
  importAll,
} from '../storage/storage.js'

beforeEach(async () => {
  setActiveUser('u1')
  await clearLocalData()
  setActiveUser(null)
  await clearLocalData()
})

describe('대화 기록', () => {
  it('추가·불러오기·초기화', async () => {
    await appendMessages('a', [
      { role: 'user', content: '안녕', purposeId: 'chat_daily' },
      { role: 'assistant', content: '반가워' },
      { role: 'system', content: '무시됨' },
    ])
    const h = await loadHistory('a')
    expect(h.map((m) => m.role)).toEqual(['user', 'assistant'])
    expect(h[0].purposeId).toBe('chat_daily')
    expect(h[1].at).toBeGreaterThan(h[0].at - 1)
    await clearHistory('a')
    expect(await loadHistory('a')).toEqual([])
  })
  it('AI 답변에는 어느 회사·모델이 답했는지 남긴다', async () => {
    await appendMessages('a', [
      { role: 'user', content: 'q', provider: 'openai', model: 'x' }, // 사용자 메시지에는 붙이지 않음
      { role: 'assistant', content: 'r', provider: 'gemini', model: 'gemini-3.8-flash' },
      { role: 'assistant', content: 'r2', provider: 'claude', model: 'm'.repeat(201) }, // 너무 긴 값은 버림
      { role: 'assistant', content: 'r3' },
    ])
    const h = await loadHistory('a')
    expect(h[0]).not.toHaveProperty('provider')
    expect(h[1]).toMatchObject({ provider: 'gemini', model: 'gemini-3.8-flash' })
    expect(h[2].provider).toBe('claude')
    expect(h[2]).not.toHaveProperty('model')
    expect(h[3]).not.toHaveProperty('provider')
  })
  it('최근 n개 고르기', () => {
    const h = Array.from({ length: 30 }, (_, i) => ({ role: 'user', content: String(i) }))
    expect(recentMessages(h, 2).map((m) => m.content)).toEqual(['28', '29'])
    expect(recentMessages(h)).toHaveLength(20)
    expect(recentMessages(null)).toEqual([])
  })
  it('대화 목록은 최근 순, 빈 기록 제외', async () => {
    await appendMessages('a', [{ role: 'user', content: '1' }])
    await new Promise((r) => setTimeout(r, 5))
    await appendMessages('b', [{ role: 'user', content: '2' }])
    const list = await listConversations()
    expect(list.map((c) => c.personaId)).toEqual(['b', 'a'])
    expect(list[0].last.content).toBe('2')
  })
})

describe('대화방', () => {
  const wait = () => new Promise((r) => setTimeout(r, 5))

  it('한 캐릭터에 대화방 여러 개: 기록이 섞이지 않는다', async () => {
    const daily = await createChat('a', { purposeId: 'chat_daily' })
    await wait()
    const love = await createChat('a', { purposeId: 'talk_love', title: '  연애 고민  ' })
    await appendMessages('a', [{ role: 'user', content: '오늘 뭐 했어?', purposeId: 'chat_daily' }], daily.chatId)
    await wait()
    await appendMessages('a', [{ role: 'user', content: '고백할까?', purposeId: 'talk_love' }], love.chatId)
    expect((await loadHistory('a', daily.chatId)).map((m) => m.content)).toEqual(['오늘 뭐 했어?'])
    expect((await loadHistory('a', love.chatId)).map((m) => m.content)).toEqual(['고백할까?'])
    expect(love.title).toBe('연애 고민') // 앞뒤 공백 정리
    // 최근에 쓴 대화방이 먼저
    expect((await listChats('a')).map((c) => c.chatId)).toEqual([love.chatId, daily.chatId])
    // chatId 를 생략하면 가장 최근 대화방
    expect((await loadHistory('a')).at(-1).content).toBe('고백할까?')
  })

  it('없는 대화방에 쓰면 NOT_FOUND, 대화방이 없을 때 chatId 없이 쓰면 새로 만든다', async () => {
    await expect(appendMessages('a', [{ role: 'user', content: 'x' }], 'chat_none')).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await appendMessages('a', [{ role: 'user', content: 'x', purposeId: 'chat_hobby' }])
    const [only] = await listChats('a')
    expect(only).toMatchObject({ purposeId: 'chat_hobby', count: 1 })
  })

  it('목적·이름 바꾸기, 대화방 하나만 지우기, 전부 지우기', async () => {
    const c1 = await createChat('a', { purposeId: 'chat_daily' })
    const c2 = await createChat('a', { purposeId: 'chat_daily' })
    expect(await updateChat('a', c1.chatId, { purposeId: 'study_math', title: 'x'.repeat(80) })).toMatchObject({ purposeId: 'study_math' })
    expect((await getChat('a', c1.chatId)).title).toHaveLength(60)
    await expect(updateChat('a', 'chat_none', { title: 'y' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await clearHistory('a', c1.chatId)
    expect((await listChats('a')).map((c) => c.chatId)).toEqual([c2.chatId])
    await clearHistory('a', c2.chatId) // 마지막 대화방을 지워도 "지운 기록"은 남긴다 (다른 기기에서 되살아나지 않게)
    const rec = await conversationsStore.get('a')
    expect(rec.chats).toEqual([])
    expect(rec.deletedChats.map((d) => d.id).sort()).toEqual([c1.chatId, c2.chatId].sort())
    await createChat('a')
    await createChat('a')
    await clearHistory('a') // chatId 없으면 전부 (캐릭터 삭제 때)
    expect(await listChats('a')).toEqual([])
  })

  it('예전 기록(대화방이 없던 때)은 첫 대화방으로 읽히고, 새로 쓰면 대화방 모양으로 저장', async () => {
    await conversationsStore.put({
      personaId: 'old',
      messages: [
        { role: 'user', content: '예전 대화', at: 1, purposeId: 'chat_daily' },
        { role: 'assistant', content: '응', at: 2, purposeId: 'chat_hobby' },
      ],
    })
    const [first] = await listChats('old')
    expect(first).toMatchObject({ chatId: LEGACY_CHAT_ID, purposeId: 'chat_hobby', count: 2 })
    expect((await loadHistory('old')).map((m) => m.content)).toEqual(['예전 대화', '응'])
    await appendMessages('old', [{ role: 'user', content: '이어서' }], LEGACY_CHAT_ID)
    const rec = await conversationsStore.get('old')
    expect(rec.messages).toBeUndefined()
    expect(rec.chats[0].messages.map((m) => m.content)).toEqual(['예전 대화', '응', '이어서'])
  })

  it('비교용 단순 프롬프트 대화방은 표시가 남는다', async () => {
    const b = await createChat('a', { purposeId: 'chat_daily', baseline: true })
    const n = await createChat('a', { purposeId: 'chat_daily' })
    expect((await getChat('a', b.chatId)).baseline).toBe(true)
    expect((await getChat('a', n.chatId)).baseline).toBe(false)
  })

  it('대화 목록은 대화방 단위, 빈 대화방 제외', async () => {
    const c1 = await createChat('a', { purposeId: 'chat_daily' })
    await createChat('a', { purposeId: 'talk_love' }) // 빈 대화방
    await appendMessages('a', [{ role: 'user', content: '1' }], c1.chatId)
    await wait()
    const c3 = await createChat('b')
    await appendMessages('b', [{ role: 'user', content: '2' }], c3.chatId)
    const list = await listConversations()
    expect(list.map((c) => [c.personaId, c.chatId])).toEqual([
      ['b', c3.chatId],
      ['a', c1.chatId],
    ])
  })
})

describe('저장소: 계정별 분리와 옮기기', () => {
  it('로그인 계정마다 데이터가 따로', async () => {
    await personasStore.put({ id: 'g1', persona: {} })
    setActiveUser('u1')
    expect(await personasStore.get('g1')).toBeNull()
    expect(await hasGuestData()).toBe(true)
    expect(await copyGuestDataToAccount()).toBe(1)
    expect(await personasStore.get('g1')).not.toBeNull()
    expect(await hasGuestData()).toBe(false) // 옮긴 뒤 guest 쪽은 비운다
  })
  it('백업 내보내기 → 불러오기', async () => {
    await personasStore.put({ id: 'p1', persona: { a: 1 } })
    await appendMessages('p1', [{ role: 'user', content: 'x' }])
    const backup = await exportAll()
    await clearLocalData()
    expect(await importAll(backup)).toBe(2)
    expect((await personasStore.get('p1')).persona).toEqual({ a: 1 })
    expect((await loadHistory('p1')).map((m) => m.content)).toEqual(['x'])
    // 백업을 불러와도 그 뒤에 만든 대화방은 지워지지 않는다 (대화방 단위로 합침)
    const later = await createChat('p1', { purposeId: 'talk_love' })
    await appendMessages('p1', [{ role: 'user', content: '나중 대화' }], later.chatId)
    await importAll(backup)
    const after = await listChats('p1')
    expect(after).toHaveLength(2)
    expect(after.map((c) => c.chatId)).toContain(later.chatId)
    // 대화방이 생기기 전에 만든 백업도 불러온다
    await clearLocalData()
    expect(await importAll({ app: 'opensourcet3', conversations: [{ personaId: 'p2', messages: [{ role: 'user', content: 'old', at: 1 }] }] })).toBe(1)
    expect((await loadHistory('p2')).map((m) => m.content)).toEqual(['old'])
    await expect(importAll({ app: 'other' })).rejects.toThrow()
  })
})

describe('작업방별 조건과 진행 상황', () => {
  it('직접 만든 빈 작업방만 목록에 표시하며 변경한 필드만 저장한다', async () => {
    await createChat('p')
    const { chatId } = await createChat('p', {
      work: { goal: '  회의록  ', note: 'A4 한 장', tasks: [{ id: 't', text: '정리' }], summary: '직접 쓸 수 없는 요약' },
    })
    expect(await listConversations()).toMatchObject([{ chatId, hasWork: true, count: 0, work: {
      goal: '회의록', note: 'A4 한 장', tasks: [{ id: 't', text: '정리', done: false }], summary: '', status: 'todo',
    } }])
    await updateChat('p', chatId, { work: { note: '', mode: 'gentle' } })
    await appendMessages('p', [{ role: 'user', content: '1' }], chatId)
    expect((await getChat('p', chatId)).work).toMatchObject({ note: '', mode: 'gentle', goal: '회의록', status: 'doing' })
    await updateChat('p', chatId, { work: { status: 'done' } })
    await appendMessages('p', [{ role: 'user', content: '2' }], chatId)
    expect((await getChat('p', chatId)).work.status).toBe('done')
    const backup = await exportAll()
    await clearLocalData()
    await importAll(backup)
    expect((await listConversations())[0].work).toMatchObject({ goal: '회의록', mode: 'gentle', status: 'done' })
  })

  it('잘못된 날짜와 모드, 누락·중복된 ID, 지나치게 긴 값은 정리한다', () => {
    const work = normalizeWork({
      deadline: '2026-02-30T12:00', mode: 'unknown', status: 'broken', goal: 'x'.repeat(1200),
      tasks: [null, { text: '   ' }, { id: 'a', text: '첫째', done: 'yes' }, { id: 'a', text: '둘째' }, { text: '셋째' }],
    })
    expect(work).toMatchObject({ deadline: '', mode: '', status: 'todo' })
    expect(work.goal).toHaveLength(WORK_LIMITS.goal)
    expect(work.tasks).toHaveLength(3)
    expect(work.tasks[0].done).toBe(false)
    expect(new Set(work.tasks.map(t => t.id)).size).toBe(3)
    expect(normalizeWork(work)).toEqual(work)
    expect(supervisionMode(work, { supervision: { mode: 'strict' } })).toBe('strict')
    expect(supervisionMode({ mode: 'off' }, { supervision: { mode: 'strict' } })).toBe('off')
    expect(supervisionMode(null, {})).toBe('off')
  })

  it('동시에 보낸 체크리스트·마감·답변 저장이 서로 덮어쓰지 않는다', async () => {
    const { chatId } = await createChat('p', { work: { goal: '제출' } })
    const tasks = [{ id: '1', text: '검수', done: true }]
    await Promise.all([
      updateChat('p', chatId, { work: { tasks } }),
      updateChat('p', chatId, { work: { deadline: '2026-06-01T12:45' } }),
      appendMessages('p', [{ role: 'user', content: '초안' }], chatId),
    ])
    expect(await getChat('p', chatId)).toMatchObject({ count: 1, work: { goal: '제출', tasks, deadline: '2026-06-01T12:45' } })
  })

  it('긴 대화에서 사용자 조건을 먼저 발췌하며 현재 질문과 겹치는 오래된 자료를 별도로 찾는다', async () => {
    const { chatId } = await createChat('p', { work: { note: '한국어' } })
    const history = [
      { role: 'user', content: '분량은 800자로 확정' },
      { role: 'assistant', content: '매출 자료에 따르면 연간 5%' },
      { role: 'user', content: '분량은 500자로 변경' },
      ...Array.from({ length: 19 }, (_, i) => ({ role: 'user', content: `항목 ${i}` })),
    ]
    await appendMessages('p', history, chatId)
    const first = await loadChatContext('p', chatId, '매출을 다시 보여줘')
    expect(first.history).toHaveLength(20)
    expect(first.work.summary).toContain('800자')
    expect(first.work.summary).not.toContain('500자')
    expect(first.work.summary).not.toContain('5%')
    expect(first.related).toEqual([{ role: 'assistant', text: '매출 자료에 따르면 연간 5%' }])
    await appendMessages('p', [{ role: 'user', content: '새 질문' }], chatId)
    const updated = await updateChat('p', chatId, { work: { summary: '위조한 요약' } })
    expect(updated.work.summary).toMatch(/800자[\s\S]+500자/)
    expect(updated.work.summary).not.toContain('위조')
    expect(updated.work.note).toBe('한국어')
    const other = await createChat('p', { work: {} })
    expect(await loadChatContext('p', other.chatId, '매출')).toMatchObject({ history: [], related: [], work: { summary: '', note: '' } })
  })

  it('옛 백업의 긴 대화에서도 최근 20개 바깥의 요약을 읽는다', async () => {
    const messages = Array.from({ length: 50 }, (_, i) => ({ role: 'user', content: `조건 ${i} ${'x'.repeat(500)}` }))
    await conversationsStore.put({ personaId: 'p', messages })
    const [chat] = await listConversations()
    expect(chat.work.status).toBe('doing')
    expect(chat.work.summary).toContain('조건 29')
    expect(chat.work.summary).not.toContain('조건 30')
    expect(chat.work.summary.length).toBeLessThan(1000)
  })
})
