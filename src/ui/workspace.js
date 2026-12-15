// [공통 파일] 업무 화면과 새 작업방의 초기 상태
import { listConversations } from '../memory/memory.js'
import { listPersonas } from '../persona/persona.js'
import { newId } from '../common/ids.js'

export const STATUS_LABELS = { todo: '시작 전', doing: '진행 중', done: '완료' }
export const MODE_LABELS = { gentle: '부드러운 상사형', strict: '스파르타식 상사형', off: '끄기' }

export const TEMPLATES = [
  {
    id: 'work_writing', title: '문서 작성', description: '보고서와 제안서 초안',
    example: '신규 서비스 제안서 작성',
    note: '결론을 앞에 배치하고, 확인되지 않은 수치와 근거는 별도로 표시해 주세요.',
    tasks: ['독자와 핵심 메시지 정하기', '목차와 초안 작성하기', '근거와 문장 검토하기'],
  },
  {
    id: 'work_summary', title: '자료 정리', description: '회의록 요약과 핵심 추출',
    example: '주간 회의록과 후속 조치 정리',
    note: '제공한 자료만 근거로 핵심 내용, 결정 사항, 후속 조치를 구분해 주세요. 담당자와 기한이 없으면 미정으로 표시해 주세요.',
    tasks: ['원문과 참고 자료 모으기', '핵심 내용과 결정 사항 정리하기', '담당자와 후속 일정 확인하기'],
  },
  {
    id: 'work_planning', title: '계획 수립', description: '일정과 우선순위 설계',
    example: '팀 프로젝트 4주 실행 계획 수립',
    note: '우선순위, 선행 작업, 담당자, 예상 소요 시간을 표로 정리하고 일정이 밀릴 위험을 짚어 주세요.',
    tasks: ['목표와 범위 확정하기', '할 일과 우선순위 나누기', '일정과 위험 요소 검토하기'],
  },
  {
    id: 'study_math', title: '문제 풀이', description: '단계별 풀이와 오답 점검',
    example: '수학 기출문제 풀이와 오답 정리',
    note: '한 단계씩 힌트를 주고, 내 풀이에서 잘못된 부분과 그 이유를 설명해 주세요. 마지막에 답을 검산해 주세요.',
    tasks: ['문제와 주어진 조건 확인하기', '풀이 과정 작성하기', '오류와 검산 결과 정리하기'],
  },
]

export function initialTasks(template) {
  return (template?.tasks || []).map((text) => ({ id: newId('task'), text, done: false }))
}

export async function workspaceData() {
  const [rooms, people] = await Promise.all([listConversations(), listPersonas()])
  const byId = new Map(people.map((p) => [p.id, p]))
  return {
    people,
    rooms: rooms.filter((r) => byId.has(r.personaId)).map((r) => ({ ...r, rec: byId.get(r.personaId) })),
  }
}

export function deadlineLabel(deadline, now = new Date()) {
  if (!deadline) return ''
  const date = new Date(deadline)
  if (!Number.isFinite(date.getTime())) return ''
  const day = date.toDateString() === now.toDateString() ? '오늘'
    : date.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric', ...(date.getFullYear() !== now.getFullYear() && {year:'numeric'}) })
  return day + ' ' + date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
}
