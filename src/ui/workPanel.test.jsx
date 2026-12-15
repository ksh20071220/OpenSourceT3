// [담당: 곽수호] 작업 관리 패널의 사용자 입력과 로컬 알림
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeWork } from '../memory/memory.js'
import { WorkPanel } from './components/WorkPanel.jsx'

const toast = vi.fn()
vi.mock('./AppContext.jsx', () => ({ useApp: () => ({ toast }) }))

function setup(initial = {}, props = {}) {
  const save = vi.fn().mockResolvedValue(true)
  const request = vi.fn()
  function Room() {
    const [work, setWork] = useState(() => normalizeWork(initial))
    async function onSave(patch) {
      if (!(await save(patch))) return false
      setWork((prev) => normalizeWork({ ...prev, ...patch }))
      return true
    }
    return <WorkPanel work={work} onSave={onSave} onRequest={request} persona={{ supervision: { mode: 'gentle' } }} {...props} />
  }
  const view = render(<Room />)
  return { save, request, ...view }
}

const click = async (name) => act(async () => fireEvent.click(screen.getByRole('button', { name })))
const change = async (name, value) => act(async () => fireEvent.change(screen.getByLabelText(name), { target: { value } }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  toast.mockClear()
})

describe('작업 관리', () => {
  it('조건 저장이 실패하면 초안을 유지하고 성공해야 닫는다', async () => {
    const { save } = setup({ note: '한 장', summary: '회의록은 월요일에 제출' })
    save.mockResolvedValueOnce(false)
    await click('고정 메모 편집')
    await change('목표', '  1분기 보고서  ')
    await change('마감 일시', '2023-02-02T12:30')
    await change('고정 메모', '두 장으로 수정')
    await click('조건 저장')
    expect(screen.getByLabelText('고정 메모').value).toBe('두 장으로 수정')
    await click('조건 저장')
    expect(save).toHaveBeenLastCalledWith({ goal: '1분기 보고서', deadline: '2023-02-02T12:30', note: '두 장으로 수정' })
    expect(screen.queryByLabelText('고정 메모')).toBeNull()
    expect(screen.getByText('두 장으로 수정')).toBeTruthy()
    expect(screen.getByText('기한 지남')).toBeTruthy()
    expect(screen.getByText('회의록은 월요일에 제출')).toBeTruthy()
    await change('작업 상태', 'done')
    expect(screen.queryByText('기한 지남')).toBeNull()
  })

  it('유형을 바꿔 점검 문구를 고르고 자동 전송하지 않는다', async () => {
    const { save, request } = setup({ tasks: [{ text: '목차 구상' }] })
    expect(screen.getByText(/함께 시작/).textContent).toContain('목차 구상')
    await change('슈퍼바이징 방식', 'strict')
    expect(save).toHaveBeenLastCalledWith({ mode: 'strict' })
    expect(screen.getByText(/완료 기준/)).toBeTruthy()
    expect(request).not.toHaveBeenCalled()
    await click('진행 점검 요청')
    expect(request).toHaveBeenCalledWith(expect.stringContaining('지연 위험'))
    await change('슈퍼바이징 방식', 'off')
    expect(screen.queryByText('진행 점검 요청')).toBeNull()
    await change('슈퍼바이징 방식', '')
    expect(screen.getByText(/함께 시작/)).toBeTruthy()
  })

  it('체크리스트 편집과 완료, 재개, 삭제를 작업방에 반영한다', async () => {
    const { save, request } = setup()
    await change('새 할 일', '통계 확인')
    await click('할 일 추가')
    expect(save).toHaveBeenLastCalledWith({ tasks: [{ id: expect.any(String), text: '통계 확인', done: false }] })
    await click('통계 확인 수정')
    await change('할 일 내용', '출처 검토')
    await click('할 일 저장')
    await act(async () => fireEvent.click(screen.getByRole('checkbox', { name: '출처 검토' })))
    expect(screen.getByLabelText('작업 상태').value).toBe('doing')
    expect(screen.getByRole('progressbar').value).toBe(1)
    await click('작업 완료로 표시')
    expect(screen.getByLabelText('작업 상태').value).toBe('done')
    await click('최종 검토 요청')
    expect(request).toHaveBeenCalledWith(expect.stringContaining('최종 검토'))
    await act(async () => fireEvent.click(screen.getByRole('checkbox', { name: '출처 검토' })))
    expect(screen.getByLabelText('작업 상태').value).toBe('doing')
    await click('출처 검토 삭제')
    await click('할 일 삭제 확인')
    expect(save).toHaveBeenLastCalledWith({ tasks: [] })
  })

  it('타이머는 화면에서 한 번만 알리고 AI 호출이나 추가 저장을 하지 않는다', async () => {
    vi.useFakeTimers()
    const { save, request } = setup({ mode: 'strict' })
    await change('집중 시간', '1')
    await click('집중 시작')
    expect(screen.getByRole('timer').textContent).toBe('01:00')
    act(() => vi.advanceTimersByTime(65_000))
    expect(screen.getByRole('status').textContent).toContain('지연 원인')
    expect(toast).toHaveBeenCalledTimes(1)
    expect(request).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    await click('타이머 초기화')
    expect(screen.queryByRole('timer')).toBeNull()
  })

  it('기본 비교 모드와 읽기 전용 상태에서는 슈퍼바이징을 강제하지 않는다', () => {
    setup({}, { disabled: true, persona: null })
    expect(screen.getByLabelText('슈퍼바이징 방식').disabled).toBe(true)
    expect(screen.getByLabelText('작업 상태').disabled).toBe(true)
    expect(screen.queryByText('진행 점검 요청')).toBeNull()
  })

  it('열어 둔 방에서 마감 시각이 지나면 한 번만 안내하고, 다른 방으로 이동하면 알림을 취소한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-15T12:00'))
    const room = setup({ deadline: '2026-12-15T12:02' })
    room.unmount()
    setup({ deadline: '2026-12-15T12:01', mode: 'strict' })
    act(() => vi.advanceTimersByTime(180_000))
    expect(toast).toHaveBeenCalledTimes(1)
    expect(screen.getByText('기한 지남')).toBeTruthy()
    expect(screen.getByText(/지연 이유/)).toBeTruthy()
  })
})
