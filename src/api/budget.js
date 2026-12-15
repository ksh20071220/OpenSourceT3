// [담당: 오승민] 예산 검토용 로컬 계산. 통화는 원화이며 한 줄의 금액은 수량을 이미 곱한 항목 총액이다.
const multipliers = { '': 1, 천: 1000, 만: 10000, 억: 100000000 }
const limitName = /^(?:총예산|예산|예산액|예산한도|예산총액|한도|가용예산|budget)$/i
const aggregate = /예산|합계|소계|총계|총액|잔액|잔여|차액|초과액|총지출|지출합|남은금액|할인|환불|수입|^합$|^총$|total/i
const header = /^(?:항목|항목명|내역|구분)[,\s]+금액(?:\s*\(원\))?$/
const example = '예산 500000원\n대관료 250000원\n인쇄비 18,000원\n식비 10만원'
const won = value => `${value.toLocaleString('ko-KR')}원`

// 실수 곱셈을 피한다. 예를 들어 1.2만원을 12,000원으로 정확히 환산한다.
function parseWon(raw) {
  if (raw.length > 40) return null
  const m = raw.match(/^(\d{1,16}|\d{1,3}(?:,\d{3}){1,5})(?:\.(\d{1,8}))?\s*([천만억])?\s*원?$/)
  if (!m) return null
  const [, whole, fraction = '', unit = ''] = m
  const scaled = BigInt(whole.replaceAll(',', '') + fraction) * BigInt(multipliers[unit])
  const divisor = 10n ** BigInt(fraction.length)
  if (scaled % divisor !== 0n) return null
  const value = Number(scaled / divisor)
  return Number.isSafeInteger(value) ? value : null
}

/**
 * 예산 한 줄 + 지출 한 줄 이상. 불명확한 금액을 0원이나 일부 금액으로 간주하지 않는다.
 * 지출의 합계와 잔액은 모든 금액을 해석할 수 있을 때만 공개한다.
 */
export function reviewBudget(text) {
  const items = []
  const labels = new Set()
  const issues = []
  let limit = null
  let total = 0
  let ignored = 0
  for (const [i, raw] of text.split(/\r\n?|\n/).entries()) {
    const line = raw.trim().replace(/^[-•*]\s+/, '')
    if (!line || header.test(line) || /^\[참고 자료 · .+\]$/.test(line) || line === '[자료 끝]') continue
    const problem = reason => issues.push(`${i + 1}행 · ${reason}`)
    const start = line.search(/\p{N}/u)
    if (start < 0) {
      if (/(?:[:：=,]|미정|미확인|미입력|없음|만\s*원|천\s*원|억\s*원|비|료|예산|\s\?+)$/.test(line)) {
        problem('금액이 비어 있거나 숫자로 적혀 있지 않아요.')
      } else ignored++
      continue
    }
    // 항목명과 금액 구분은 공백·탭·콜론·등호 또는 쉼표 한 개. 수식과 단가×수량은 직접 해석하지 않는다.
    const prefix = line.slice(0, start)
    const label = prefix.trimEnd().replace(/[:：=,]$/, '').trimEnd()
    if (!/[:：=,\s]$/.test(prefix) || !/^\p{L}[\p{L}\p{M} ()·/_]{0,79}$/u.test(label)) {
      problem('항목명 뒤에 양수 또는 0인 항목 총액 하나만 적어 주세요.')
      continue
    }
    const key = label.replace(/\s/g, '').toLowerCase()
    const amount = parseWon(line.slice(start))
    if (amount === null) {
      problem('쉼표, 단위와 금액을 확인해 주세요. 원 단위 정수로 계산할 수 있어야 해요.')
    } else if (limitName.test(key)) {
      if (limit !== null) problem('예산 한도는 한 번만 적어 주세요.')
      else limit = amount
    } else if (aggregate.test(key)) {
      problem('소계, 잔액, 환불 등은 빼고 예산과 개별 지출만 적어 주세요.')
    } else if (labels.has(key)) {
      problem('같은 이름의 지출이 있어요. 중복을 지우거나 이름을 구분해 주세요.')
    } else if (!Number.isSafeInteger(total + amount)) {
      problem('정확히 합산할 수 있는 금액 범위를 넘었어요.')
    } else {
      labels.add(key)
      items.push({ label, amount })
      total += amount
    }
  }
  if (!issues.length && limit === null && !items.length) return { status: 'empty' }
  if (limit === null) issues.push('‘예산 50만원’처럼 총예산을 한 줄로 적어 주세요.')
  if (!items.length) issues.push('예산과 비교할 지출 항목을 적어 주세요.')
  if (issues.length) return { status: 'invalid', issues: issues.slice(0, 5), issueCount: issues.length }
  return { status: 'ok', limit, total, balance: limit - total, items, ignored }
}

/** 테스트 모드에서 계산된 값과 입력 예시를 혼동하지 않도록 구분한다. */
export function budgetText(result) {
  if (result.status === 'empty') return '예산과 지출 내역이 필요해요. 한 줄에 한 항목씩 아래처럼 입력해 주세요.\n\n입력 예시\n' + example
  if (result.status === 'invalid') {
    return [
      '금액을 확인하기 전까지 합산을 보류했어요.',
      ...result.issues,
      result.issueCount > result.issues.length && `외 ${result.issueCount - result.issues.length}건`,
      '\n입력 예시\n' + example,
    ].filter(Boolean).join('\n')
  }
  const { limit, total, balance, items, ignored } = result
  return [
    `예산 ${won(limit)}`,
    `지출 합계 ${won(total)} · ${items.length}건`,
    balance < 0 ? `초과액 ${won(-balance)}` : `잔액 ${won(balance)}${balance === 0 ? ' · 예산과 일치' : ''}`,
    '',
    ...items.slice(0, 8).map(({ label, amount }) => `• ${label}  ${won(amount)}`),
    ...(items.length > 8 ? [`외 ${items.length - 8}건 포함`] : []),
    ...(ignored ? [`숫자가 없는 설명 ${ignored}줄은 계산에서 제외했어요.`] : []),
  ].join('\n')
}
