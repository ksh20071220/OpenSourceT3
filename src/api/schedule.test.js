import { expect, it } from 'vitest'
import { reverseSchedule, scheduleExample } from './schedule.js'

it('기한과 비교해 필요한 시간, 여유와 지연 위험을 계산한다', () => {
  const now = new Date(2026,11,15,10,0).getTime()
  expect(reverseSchedule(scheduleExample, '', now)).toContain('마감 1시간 50분 전')
  expect(reverseSchedule(scheduleExample, '2026-12-15T12:00', now)).toContain('10분 남아요')
  expect(reverseSchedule(scheduleExample, '2026-12-15T11:00', now)).toContain('50분 부족')
  expect(reverseSchedule(scheduleExample, '2026-12-16T00:15', now)).toContain('12/15 22:25')
  expect(reverseSchedule(scheduleExample, '2026-12-14T12:00', now)).toContain('마감이 지났어요')
})
it('확인할 수 없는 시간은 합계에 포함하지 않고 수정을 요청한다', () => {
  expect(reverseSchedule('작성 60분\n검토 미정')).toBeNull()
  expect(reverseSchedule('계획 15분\n합계 15분')).toBeNull()
  expect(reverseSchedule('작성 0분')).toBeNull()
})
