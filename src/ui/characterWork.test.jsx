import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { App } from './App.jsx'
import { clearLocalData } from '../storage/storage.js'
import { getPersona, listPersonas, savePersona, validatePersona, buildPersonaPrompt } from '../persona/persona.js'
import { generateFromText } from '../persona/generate.js'
import { getPurpose } from '../common/purposes.js'
import { saveProviderConfig, saveConfig } from '../common/config.js'
import { testOptions } from '../api/providers/test.js'
import { listChats } from '../memory/memory.js'
import yuuka from '../assets/yuuka.json'

const show = path => render(<MemoryRouter initialEntries={[path]}><App/></MemoryRouter>)
const click = fireEvent.click
const set = (el,value) => fireEvent.change(el,{target:{value}})
const opts = { timeout:5000 }
const actualDelay = testOptions.chunkDelayMs
const profile = {
  schema_version:'1.3', character:{name:'소라',source:'별 기록부'},
  evidence:[
    { id:'E001', type:'description', observation:'문헌의 날짜를 대조한다', source:'인물 소개', url:'https://story.example/info', reliability:'high' },
    { id:'E002', type:'description', observation:'추측', source:'외전', url:'https://example.com/guessed', reliability:'high' },
  ],
  supervision:{mode:'gentle', instructions:'확인할 출판 연도를 하나씩 물어본다', feedback:'잘 찾은 문헌을 짚는다'},
  specialties:[{title:'문헌 연표 검토', description:'문헌 날짜를 확인해요.', purposeId:'work_research',
    prompt:'문헌을 연도별로 분류한 표를 만들어 줘.', steps:['서지 사항 확인','연도별로 정렬'], evidence_ids:['E001']}],
}
beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  await clearLocalData()
  testOptions.chunkDelayMs = 0
})
afterEach(() => {
  cleanup()
  testOptions.chunkDelayMs = actualDelay
  vi.unstubAllGlobals()
})

it('프리셋을 선택하면 세 가지 업무가 열리고 검산과 체크리스트에는 API가 필요 없다', async () => {
  const network = vi.fn()
  vi.stubGlobal('fetch',network)
  show('/new')
  click(await screen.findByText('유우카로 시작'))
  await screen.findByText('추천 특화 업무')
  expect((await getPersona('yuuka')).sources).toHaveLength(2)
  for (const s of yuuka.specialties) expect(screen.getByLabelText(s.title+' 시작')).toBeTruthy()
  click(screen.getAllByRole('button',{name:'근거 1'})[0])
  expect(screen.getByText('설정 근거와 출처').closest('details').open).toBe(true)
  click(screen.getByLabelText('예산·지출 검산 시작'))
  expect((await screen.findByLabelText('업무 유형')).value).toBe('work_budget')
  expect(screen.getByLabelText('페르소나').value).toBe('yuuka')
  click(screen.getByText('작업방 만들기'))
  await screen.findByLabelText('메시지',{},opts)
  expect((await listChats('yuuka'))[0].work.tasks.map(t => t.text)).toEqual(yuuka.specialties[0].steps)
  click(screen.getByText('키 없이 테스트'))
  click(screen.getByText(/예산 500000원/))
  click(screen.getByLabelText('보내기'))
  await screen.findByText(/잔액 132,000원/,{},opts)
  expect(screen.getByText(/선생님, 입력한 지출/)).toBeTruthy()
  expect(network).not.toHaveBeenCalled()
})

it('웹 조사와 프로필 저장부터 작업방의 첫 AI 요청까지 출처, 관리 방식과 특화 업무를 연결한다',async () => {
  saveProviderConfig('openai',{apiKey:'mock-only',modelHeavy:'heavy',modelLight:'light'})
  const calls = []
  vi.stubGlobal('fetch',vi.fn(async (url,init) => {
    const body = JSON.parse(init.body)
    calls.push(body)
    if (String(url).endsWith('/responses')) return Response.json({output:[{type:'message',content:[
      {type:'output_text',text:'[근거] E1 문헌 대조',annotations:[
        {type:'url_citation',url:'https://story.example/info',title:'인물 소개'},
        {type:'url_citation',url:'javascript:void(0)',title:'잘못된 링크'},
      ]}]}]})
    if (body.stream) return new Response('data: {"choices":[{"delta":{"content":"연도 확인 완료"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n')
    return Response.json({choices:[{message:{content:JSON.stringify(profile)},finish_reason:'stop'}]})
  }))
  show('/create?mode=search')
  set(await screen.findByLabelText(/페르소나 이름/),'소라')
  set(screen.getByLabelText(/출처 또는 작품명/),'별 기록부')
  set(screen.getByLabelText(/추가 키워드/),'연표')
  click(screen.getAllByText('만들기').find(el => el.closest('form')))
  await screen.findByText('추천 특화 업무',{},opts)
  expect(calls[0].tools[0].type).toBe('web_search')
  expect(calls[0].instructions).toContain('[특화 업무]')
  expect(calls[0].input).toContain('연표')
  expect(calls[1].messages[0].content).toContain('"specialties"')
  expect(calls[1].messages[0].content).toContain('work_budget')
  const rec = (await listPersonas()).find(r => r.persona.character.name === '소라')
  expect(rec.sources).toEqual([{url:'https://story.example/info',title:'인물 소개'}])
  expect(rec.persona.evidence[1].url).toBeUndefined()
  expect(rec.persona.evidence[1].reliability).toBe('low')
  expect(screen.queryByText('예산·지출 검산')).toBeNull()
  click(screen.getByLabelText('문헌 연표 검토 시작'))
  expect((await screen.findByLabelText('업무 유형')).value).toBe('work_research')
  click(screen.getByText('작업방 만들기'))
  set(await screen.findByLabelText('메시지',{},opts),'먼저 무엇을 확인할까요?')
  click(screen.getByLabelText('보내기'))
  await screen.findByText(/연도 확인 완료/,{},opts)
  const messages = calls.at(-1).messages
  expect(messages[0].content).toContain(profile.specialties[0].prompt)
  expect(messages.at(-1).content).toContain('확인할 출판 연도를 하나씩 물어본다')
  expect(messages.at(-1).content).toContain('서지 사항 확인')
  expect(messages.at(-1).content).not.toContain('https://example.com/guessed')
})

it('설정 글 분석 시 수동으로 정한 슈퍼바이징을 우선하고 가짜 URL은 남기지 않는다', async () => {
  saveProviderConfig('openai',{apiKey:'mock-only',modelHeavy:'heavy',modelLight:'light'})
  const manual = {mode:'off',instructions:'',feedback:''}
  vi.stubGlobal('fetch',vi.fn(async () => Response.json({choices:[{message:{content:JSON.stringify(profile)},finish_reason:'stop'}]})))
  const {persona} = await generateFromText({name:'연우',text:'문헌의 날짜를 대조하는 사서입니다.',autoWork:true,supervision:manual})
  expect(persona.supervision).toEqual(manual)
  expect(persona.evidence.every(e => !e.url)).toBe(true)
  expect(persona.specialties).toEqual(profile.specialties)
})

it('테스트 모드에서는 웹 검색을 가장할 수 없다', async () => {
  saveConfig({provider:'test'})
  show('/create?mode=search')
  set(await screen.findByLabelText(/페르소나 이름/),'미정')
  expect(screen.getAllByText('만들기').find(el => el.closest('form')).disabled).toBe(true)
  expect(screen.getByText(/웹 조사는 검색을 지원하는 AI/)).toBeTruthy()
})

it('프리셋을 다시 열어도 편집한 업무를 덮어쓰지 않는다', async () => {
  await savePersona(yuuka,{id:'yuuka',origin:'preset'})
  show('/characters/yuuka/edit')
  set((await screen.findAllByLabelText('업무 이름'))[0],'행사 준비비 검산')
  click(screen.getByText('저장'))
  await waitFor(async () => expect((await getPersona('yuuka')).persona.specialties[0].title).toBe('행사 준비비 검산'))
  await screen.findByLabelText('행사 준비비 검산 시작')
  cleanup()
  show('/')
  click(await screen.findByText('유우카로 시작'))
  await screen.findByLabelText('행사 준비비 검산 시작')
  expect((await getPersona('yuuka')).persona.evidence).toHaveLength(3)
})

it('업무에 해당하는 요청문만 적용하고 잘못된 유형과 참조를 거른다', () => {
  expect(validatePersona(yuuka).ok).toBe(true)
  for (const s of yuuka.specialties) {
    const sys = buildPersonaPrompt(yuuka,getPurpose(s.purposeId),'도와줘')
    for (const other of yuuka.specialties) expect(sys.includes(other.prompt)).toBe(s===other)
  }
  const s = profile.specialties[0]
  for (const patch of [{purposeId:'chat_daily'},{evidence_ids:['ghost']},{steps:[]},{title:' '},{prompt:'a'.repeat(501)}]) {
    expect(validatePersona({...profile,specialties:[{...s,...patch}]}).ok).toBe(false)
  }
  expect(validatePersona({...profile,specialties:[s,s]}).ok).toBe(false)
})
