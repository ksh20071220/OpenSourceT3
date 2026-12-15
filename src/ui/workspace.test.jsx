// [담당: 곽수호] 업무 시작부터 피드백·복원까지 실제 저장소와 함께 검사한다.
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from './App.jsx'
import { MessageText } from './components/MessageText.jsx'
import { saveProviderConfig, setTestMode } from '../common/config.js'
import { getChat, listConversations, createChat, loadHistory } from '../memory/memory.js'
import { clearLocalData } from '../storage/storage.js'
import { deadlineLabel } from './workspace.js'

function open(path) {
  render(<MemoryRouter initialEntries={[path]}><App/></MemoryRouter>)
}
async function fill(label, value) {
  fireEvent.change(await screen.findByLabelText(label), {target:{value}})
}
async function click(text) {
  fireEvent.click(await screen.findByText(text))
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  await clearLocalData()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('업무 워크스페이스', () => {
  it('빠른 시작으로 만든 빈 작업방은 새로 고침 후에도 그대로 뜬다', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    open('/')
    await fill('작업 목표', '재고 조사 계획')
    await fill('업무 유형', 'work_planning')
    await fill('페르소나', 'hangyeol')
    await fill('슈퍼바이징', 'off')
    await click('작업 시작')
    await screen.findByRole('heading', { name:'재고 조사 계획' })
    const [room] = await listConversations()
    expect(room).toMatchObject({ count:0, personaId:'hangyeol', purposeId:'work_planning', work:{ mode:'off', goal:'재고 조사 계획' } })
    expect(fetch).not.toHaveBeenCalled()
    cleanup()
    open('/chats')
    await click('재고 조사 계획')
    expect((await screen.findByLabelText('슈퍼바이징 방식')).value).toBe('off')
    expect(screen.queryByText('진행 점검 요청')).toBeNull()
  })

  it('템플릿의 마감과 고정 조건, 체크리스트를 저장하고 상사 유형별로 진행 상황을 점검한다', async () => {
    open('/')
    await click('키 없이 테스트')
    await click('문서 작성')
    await fill('작업 목표', '연간 보고서 검토')
    await fill(/마감 일시/, '2025-01-20T12:00')
    await fill(/^고정 메모/, '200자 이내')
    await fill('슈퍼바이징', 'strict')
    await click('작업방 만들기')
    fireEvent.click(await screen.findByLabelText('독자와 핵심 메시지 정하기'))
    await screen.findByText('1 / 3 완료')
    await fill('메시지', '출처도 대조해 줘.')
    await click('진행 점검 요청')
    expect(screen.getByLabelText('메시지').value).toMatch(/출처도 대조해 줘.[\s\S]+지연 위험/)
    const [r] = await listConversations()
    expect(r.count).toBe(0)
    fireEvent.click(screen.getByLabelText('보내기'))
    await screen.findByLabelText('답변 복사')
    const history = await loadHistory(r.personaId,r.chatId)
    expect(history.at(-1).content).toMatch(/스파르타식 상사형[\s\S]+1\/3[\s\S]+200자 이내[\s\S]+마감이 지났습니다/)
    await fill('슈퍼바이징 방식','gentle')
    await waitFor(async () => expect((await getChat(r.personaId,r.chatId)).work.mode).toBe('gentle'))
    await click('진행 점검 요청')
    expect(screen.getByLabelText('메시지').value).toContain('함께 점검')
  })

  it('점검 요청은 편집할 수 있는 초안이고 모델과 작업 조건은 전송 시 반영한다', async () => {
    saveProviderConfig('openai',{apiKey:'test-only',modelLight:'small',modelHeavy:'big'})
    const fetch = vi.fn(async () => new Response('data: {"choices":[{"delta":{"content":"검토 완료"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
      {status:200,headers:{'Content-Type':'text/event-stream'}}))
    vi.stubGlobal('fetch',fetch)
    const room = await createChat('yunseo',{purposeId:'work_writing',work:{mode:'gentle',note:'문단 3개'}})
    open('/chat/yunseo/' + room.chatId)
    await fill('모델 등급', 'light')
    await click('진행 점검 요청')
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('보내기'))
    await screen.findByText('검토 완료')
    const payload = JSON.parse(fetch.mock.calls[0][1].body)
    expect(payload.model).toBe('small')
    expect(payload.messages[0].content).toContain('부드러운 상사형')
    expect(payload.messages.at(-1).content).toContain('문단 3개')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('기한이 지난 작업과 고정 조건으로 목록을 좁힌다', async () => {
    await createChat('yunseo',{title:'결산',work:{deadline:'2025-01-20T12:00',note:'증빙 목록'}})
    await createChat('yunseo',{title:'완료된 검토',work:{deadline:'2025-01-19T12:00',status:'done'}})
    open('/chats')
    await screen.findByText('완료된 검토')
    await click('기한 지남')
    expect(screen.queryByText('완료된 검토')).toBeNull()
    await fill('작업방 검색','증빙')
    expect(screen.getByText('결산')).toBeTruthy()
    await fill('작업방 검색','다른 조건')
    expect(screen.getByText('조건에 맞는 작업방이 없습니다.')).toBeTruthy()
    expect(deadlineLabel('bad')).toBe('')
  })

  it('처음 보내기 전에 저장한 메모와 입력 중인 글을 유지한다', async () => {
    setTestMode(true)
    open('/chat/hangyeol?p=study_math')
    await fill('메시지','여기에 자료를 추가합니다')
    fireEvent.click(screen.getByLabelText('고정 메모 편집'))
    await fill('고정 메모','힌트 먼저')
    await click('조건 저장')
    await screen.findByLabelText('대화방 이름 바꾸기')
    expect(screen.getByLabelText('메시지').value).toBe('여기에 자료를 추가합니다')
    const [room] = await listConversations()
    expect(room).toMatchObject({count:0, work:{note:'힌트 먼저'}})
  })

  it('답변은 표와 목록을 렌더링하고 외부 이미지나 임의의 HTML을 불러오지 않는다', () => {
    render(<MessageText text={'|항목|결과|\n|---|---|\n|합계|20|\n\n- 확인\n\n![자료](https://example.org/image)\n\n<img src="https://example.org/image">'} />)
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.getByRole('listitem')).toBeTruthy()
    expect(document.querySelector('img')).toBeNull()
  })
})
