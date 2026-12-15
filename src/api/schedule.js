// 실제 마감이 없을 때는 상대 시각으로 표시한다. 휴식이나 검토도 사용자가 적은 시간만 반영한다.
export const scheduleExample = '자료 정리 25분\n초안 작성 1시간 10분\n최종 검토 15분'
export const scheduleHint = '할 일과 소요 시간을 한 줄에 하나씩 적어 주세요. 작업 관리에서 마감을 지정하면 실제 시각으로 역산해요.'
const minute = 60000
const duration = min => [min >= 60 && Math.floor(min / 60) + '시간', min % 60 && min % 60 + '분'].filter(Boolean).join(' ') || '0분'
const pad = value => String(value).padStart(2, '0')
function stamp(time) {
  const d = new Date(time)
  return (d.getMonth()+1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
export function reverseSchedule(text, deadline, now = Date.now()) {
  const rows = text.trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (!rows.length || rows.length > 30) return null
  const tasks = []
  for (const row of rows) {
    const match = /^(.{1,60}?)\s+(?:(\d{1,3})\s*시간\s*)?(?:(\d{1,4})\s*분)?$/u.exec(row)
    if (!match) return null
    const [, label, h, m] = match
    const minutes = Number(h || 0) * 60 + Number(m || 0)
    if (!minutes || /^(마감|합계|소계|총 시간|여유 시간)$/.test(label) || /\d\s*(시간|분)/.test(label)) return null
    tasks.push({label,minutes})
  }
  const total = tasks.reduce((n,t) => n + t.minutes, 0)
  const due = Date.parse(deadline)
  const timed = Number.isFinite(due)
  const start = due - total * minute
  const slack = Math.floor((start-now)/minute)
  const lines = ['필요 시간 ' + duration(total) + ' · ' + tasks.length + '단계']
  if (timed) {
    lines.push('마감 ' + stamp(due), '늦어도 시작할 시각 ' + stamp(start))
    if (now > due) lines.push('마감이 지났어요. 새 마감을 정해 주세요.')
    else if (slack < 0) lines.push('지금 시작해도 ' + duration(-slack) + ' 부족해요.')
    else lines.push('지금 시작하면 ' + duration(slack) + ' 남아요.')
  } else lines.push('마감 ' + duration(total) + ' 전까지 시작해 주세요.')
  let left = total
  lines.push('')
  for (const { label, minutes } of tasks) {
    const at = timed ? stamp(due - left * minute) : '마감 ' + duration(left) + ' 전'
    lines.push('• ' + at + ' · ' + label + ' (' + duration(minutes) + ')')
    left -= minutes
  }
  lines.push('', '적어 주신 순서대로 쉬는 시간 없이 이어서 할 때의 계산이에요.')
  return lines.join('\n')
}
