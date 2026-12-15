import { describe, it, expect } from 'vitest'
import { getPurpose } from '../common/purposes.js'
import { reviewBudget, budgetText } from './budget.js'

describe('현재 입력의 원화 예산 검산', () => {
  const examples = getPurpose('work_budget').examples
  it('예산과 실제 지출을 구분해 잔액·초과액을 표시한다', () => {
    const review = reviewBudget(examples[0])
    expect(review).toMatchObject({ status:'ok', total:368000, limit:500000, balance:132000 })
    expect(budgetText(reviewBudget(examples[1]))).toContain('초과액 20,000원')
  })
  it('금액에 쉼표, 소수점, 원화 단위를 섞거나 참고 자료를 붙여도 합산한다', () => {
    const result = reviewBudget('[참고 자료 · 2026.txt]\n항목,금액\n예산,1.5만원\n차비,3천원\n점심 12,000원\n[자료 끝]')
    expect(result).toMatchObject({status:'ok', total:15000, balance:0, ignored:0})
  })
  it.each(['교통비 100원\n교통비 100원', '소계 900원', '식비 -3만원', '인쇄 300원 × 5', '간식비 1,22원', '숙박비 0.1원', '예산 12만원','수당 9007199254740992원'])('불확실하면 합계 보류 %s', line => {
    const r = reviewBudget('예산 10만원\n문구비 500원\n'+line)
    expect(r.status).toBe('invalid')
    expect(r.total).toBeUndefined()
    expect(budgetText(r)).toContain('보류')
  })
  it('요청만 있으면 금액이 필요하다고 알려 준다', () => {
    expect(reviewBudget('진행 상황을 점검해 줘').status).toBe('empty')
  })
})
