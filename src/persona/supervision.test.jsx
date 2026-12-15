// [공통 파일] 페르소나 생성과 설정 변경은 실제 브라우저 저장 경로로 확인한다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { clearLocalData } from '../storage/storage.js'
import { AppProvider } from '../ui/AppContext.jsx'
import { CharacterScreen } from '../ui/screens/CharacterScreen.jsx'
import { EditScreen } from '../ui/screens/EditScreen.jsx'
import { getPersona, importPersonaJson, listPersonas } from './persona.js'
import { createChat } from '../memory/memory.js'

function show(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider>
        <Routes>
          <Route path="/create/form" element={<EditScreen />} />
          <Route path="/characters/:id" element={<CharacterScreen />} />
          <Route path="/characters/:id/edit" element={<EditScreen />} />
        </Routes>
      </AppProvider>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  await clearLocalData()
})
afterEach(cleanup)

describe('페르소나 업무 설정', () => {
  it('직접 입력한 지시와 피드백을 저장하고 편집 화면에서 다시 연다', async () => {
    show('/create/form')
    fireEvent.change(await screen.findByLabelText(/^이름/), { target: { value: '편집 담당' } })
    expect(screen.getByLabelText('끄기').checked).toBe(true)
    fireEvent.click(screen.getByLabelText('부드러운 상사형'))
    fireEvent.change(screen.getByLabelText('지시 방식'), { target: { value: '독자와 분량을 먼저 확인' } })
    fireEvent.change(screen.getByLabelText('피드백 방식'), { target: { value: '근거가 빠진 주장을 표시' } })
    fireEvent.change(screen.getByLabelText('잘하는 분야'), { target: { value: '보고서 검토' } })
    fireEvent.click(screen.getByText('만들기'))
    await screen.findByText('페르소나 프로필')
    const created = (await listPersonas()).find((p) => p.persona.character.name === '편집 담당')
    expect(created.persona.supervision).toEqual({ mode: 'gentle', instructions: '독자와 분량을 먼저 확인', feedback: '근거가 빠진 주장을 표시' })
    expect(created.persona.expertise.strengths).toEqual(['보고서 검토'])
    fireEvent.click(screen.getByLabelText('편집'))
    expect((await screen.findByLabelText('부드러운 상사형')).checked).toBe(true)
    expect(screen.getByLabelText('피드백 방식').value).toBe('근거가 빠진 주장을 표시')
  })

  it('기존 파일을 가져오면 기본값이 꺼져 있고, 프로필에서 켜도 기존 전문성은 유지한다', async () => {
    const old = { schema_version: '1.1', character: { name: '편집 담당', source: '직접 작성' }, expertise: { strengths: ['맞춤법 교정'] } }
    const rec = await importPersonaJson(JSON.stringify(old))
    show(`/characters/${rec.id}`)
    expect(await screen.findByText('꺼짐')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('슈퍼바이징 설정'))
    fireEvent.click(screen.getByLabelText('스파르타식 상사형'))
    fireEvent.change(screen.getByLabelText('지시 방식'), { target: { value: '기한 대조' } })
    fireEvent.click(screen.getByText('저장'))
    // 편집 폼에도 동일한 레이블이 있으므로 저장 후 폼이 닫히고 프로필이 갱신될 때까지 기다린다.
    await waitFor(() => {
      expect(screen.queryByLabelText('지시 방식')).toBeNull()
      expect(screen.getByText('스파르타식 상사형')).toBeTruthy()
    })
    const { persona } = await getPersona(rec.id)
    expect(persona.supervision).toEqual({ mode: 'strict', instructions: '기한 대조', feedback: '' })
    expect(persona.expertise).toEqual(old.expertise)
  })

  it('요청을 보내기 전에도 명시적으로 만든 작업방은 프로필에서 이어서 연다', async () => {
    const work = await createChat('hangyeol', { purposeId: 'work_writing', title: '분석 자료 초안', work: { goal: '자료 분석' } })
    await createChat('hangyeol', { purposeId: 'work_writing', title: '목표 없는 빈 방' })
    show('/characters/hangyeol')
    const room = await screen.findByText('분석 자료 초안')
    expect(room.closest('a').getAttribute('href')).toBe(`/chat/hangyeol/${work.chatId}`)
    expect(screen.queryByText('목표 없는 빈 방')).toBeNull()
  })
})
