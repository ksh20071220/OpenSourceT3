/*
 * test.js — 테스트 모드: 실제 AI를 부르지 않고 더미 답변을 돌려준다
 * [담당: 오승민]
 *
 * 화면 개발, 자동 테스트, 발표 시연(인터넷·키 없이)에 쓴다.
 */
import { scheduleExample, scheduleHint } from '../schedule.js'
import { budgetText } from '../budget.js'
import { AppError, ErrCode } from '../../common/errors.js'

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AppError(ErrCode.CANCELLED, '요청 중단'))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener?.('abort', () => {
      clearTimeout(t)
      reject(new AppError(ErrCode.CANCELLED, '요청 중단'))
    }, { once: true })
  })
}

/** 테스트에서 지연을 없애고 싶을 때 0으로 */
export const testOptions = { chunkDelayMs: 25 }

function dummyPersona(name, source) {
  return {
    schema_version: '1.1',
    character: { name: name || '이름 없음', source: source || '자체 창작', setting_version: '테스트 모드 생성' },
    personality: {
      traits: [{ name: '호기심', strength: 0.7, confidence: 'low', basis: 'inferred', evidence_ids: ['E001'] }],
      values: ['새로운 것을 배우는 즐거움'],
      speech_style: { tone: '밝고 친근함', formality: 'informal', expressiveness: 'medium', sample_lines: ['오, 그거 재밌겠다!'] },
    },
    evidence: [
      { id: 'E001', type: 'description', observation: '테스트 모드에서 만든 더미 근거', source: '테스트 모드', reliability: 'low' },
    ],
    behavior_rules: [
      { condition: '모르는 것을 물어볼 때', priority: 'medium', response: '솔직하게 모른다고 말하고 함께 찾아본다', evidence_ids: ['E001'] },
    ],
    expertise: { strengths: ['대화'], limitations: ['테스트용이라 실제 지식 없음'] },
    uncertainties: [{ question: '실제 성격은?', status: 'unresolved' }],
  }
}

function preview(value) {
  return value.length > 70 ? value.slice(0, 70) + '…' : value
}

/** 시연에서도 실제 작업방의 진행도와 마감 차이를 표시한다. 입력한 자료를 AI가 검토한 것처럼 말하지 않는다. */
function sampleFeedback({ mode, work, deadline, category, budget, schedule }) {
  if (!work || category === '상담') return ''
  if (category === '대화' && !work.mode && !work.goal && !work.note && !deadline && !work.tasks.length) return ''
  const next = work.tasks.find(t => !t.done)
  const completed = work.tasks.filter(t => t.done).length
  const done = work.status === 'done' || (work.tasks.length && !next)
  const context = [
    work.goal && `목표 · ${preview(work.goal)}`,
    work.tasks.length ? `할 일 ${completed}/${work.tasks.length} 완료` : '',
    deadline && `마감 · ${deadline}`,
    work.note && `고정 메모 · ${preview(work.note)}`,
  ].filter(Boolean)
  if ((budget?.status === 'ok' || schedule) && !done && mode !== 'off') {
    const advice = schedule ? '일정에 검토 시간과 휴식이 포함됐는지 확인해 주세요.' :
      budget.balance < 0 ? '조정할 수 있는 지출을 고른 다음, 수정한 금액으로 다시 검산해 주세요.' :
      '원본과 항목 수를 대조하고, 확인을 마친 단계는 할 일에서 체크해 주세요.'
    return [...context, mode === 'gentle' ? '함께 확인해 봐요. ' + advice : advice].join('\n')
  }
  const action = next ? `‘${preview(next.text)}’` : '결과물의 핵심 한 문장'
  if (mode === 'strict') {
    context.unshift('스파르타식 상사형')
    if (done) context.push('최종 점검입니다. 제출본이 요구한 분량과 형식에 맞는지 대조하세요.')
    else context.push((deadline?.includes('초과') ? '마감이 지났습니다. 남은 분량부터 줄이세요. ' : '') +
      `지금 할 일은 ${action}입니다. 끝나는 대로 확인 가능한 결과를 보여 주세요.`)
  } else if (mode === 'gentle') {
    context.unshift('부드러운 상사형')
    if (done) context.push('여기까지 해내셨어요. 마지막으로 결과물과 처음 정한 조건을 함께 대조해 볼까요?')
    else context.push((deadline?.includes('초과') ? '마감은 지났지만 지금 할 수 있는 일부터 정해 봐요. ' : '') +
      `${action}부터 함께 시작해 볼까요? 어디에서 막혔는지 알려 주셔도 좋아요.`)
  }
  return context.join('\n')
}

function localWorkFeedback(meta, demo) {
  const { budget, planner, schedule, specialty, yuuka } = meta
  const name = meta.baseline ? '기본 도우미' : meta.personaName
  let lead, result
  if (planner) {
    lead = schedule ? '마감에서 거꾸로 계산해 봤어요.' : '먼저 시간부터 정리해 봐요.'
    result = schedule || scheduleHint + '\n\n입력 예시\n' + scheduleExample
  } else if (budget) {
    if (budget.status !== 'ok') lead = '금액부터 확인해 볼게요.'
    else lead = budget.balance < 0 ? '예산 한도를 넘었어요.' : '입력한 지출을 다시 계산했어요.'
    result = budgetText(budget)
  } else {
    lead = '이번에 점검할 업무는 ‘' + specialty.title + '’입니다.'
    result = specialty.description + '\n실제 자료 검토에는 AI 연결이 필요해요.'
  }
  const badge = budget ? ' · 기기에서 검산' : planner ? ' · 기기에서 시간 계산' : ''
  return [name + ' · 테스트 모드' + badge, (yuuka ? '선생님, ' : '') + lead, result, demo].filter(Boolean).join('\n\n')
}

export const testProvider = {
  async chat({ onChunk, signal, meta = {} }) {
    const demo = sampleFeedback(meta)
    const text = meta.budget || meta.specialty ? localWorkFeedback(meta, demo) : [
      `[더미 답변] ${meta.personaName || '도우미'}입니다. 테스트 모드라서 예시로 보여 드려요.`,
      demo,
      `(${meta.purposeName || '일반 대화'} / ${meta.baseline ? '비교용 단순 프롬프트' : '페르소나 적용'} / 이전 대화 ${meta.historyCount ?? 0}개 참고)`,
    ].filter(Boolean).join('\n\n')
    let out = ''
    for (const piece of text.match(/.{1,6}/gsu) || []) {
      if (testOptions.chunkDelayMs) await sleep(testOptions.chunkDelayMs, signal)
      else if (signal?.aborted) throw new AppError(ErrCode.CANCELLED, '요청 중단')
      out += piece
      onChunk?.(piece)
    }
    return out
  },

  async complete({ json, signal, meta = {} }) {
    if (testOptions.chunkDelayMs) await sleep(testOptions.chunkDelayMs * 4, signal)
    if (json) return JSON.stringify(dummyPersona(meta.name, meta.source))
    return '[더미 응답] 테스트 모드입니다.'
  },

  async search({ query, signal }) {
    if (testOptions.chunkDelayMs) await sleep(testOptions.chunkDelayMs * 4, signal)
    return {
      text: `[더미 검색 결과] "${query}"에 대한 자료를 찾은 것처럼 보여 주는 테스트 문장입니다.`,
      sources: [{ title: '테스트 출처', url: 'https://example.com/' }],
    }
  },

  async listModels() {
    return ['test-light', 'test-heavy']
  },
}
