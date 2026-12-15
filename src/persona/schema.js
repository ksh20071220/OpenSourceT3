/*
 * schema.js — 페르소나 JSON 형식 검사
 * [담당: 손석현]   형식 설명은 docs/persona-schema.md
 *
 * 다른 모듈은 validatePersona() 결과만 보고, 필드를 직접 검사하지 않는다.
 *
 * TODO(손석현):
 *   [ ] evidence_ids 가 없는 근거를 가리키면 경고 → 오류로 올릴지 결정
 *   [ ] schema_version 이 바뀌면 예전 형식을 새 형식으로 바꿔 주는 함수(migrate)
 */

import { listPurposes } from '../common/purposes.js'

export const SCHEMA_VERSION = '1.3'
export const SUPERVISION_LIMIT = 500
export const DEFAULT_SUPERVISION = Object.freeze({ mode: 'off', instructions: '', feedback: '' })
const SUPERVISION_MODES = ['off', 'gentle', 'strict']
export const SPECIALTY_LIMITS = Object.freeze({ count: 3, title: 40, description: 160, prompt: 500, steps: 5, step: 160 })
export const SPECIALTY_PURPOSES = Object.freeze(listPurposes().filter((p) => ['실무', '학습'].includes(p.category)))
const purposeIds = new Set(SPECIALTY_PURPOSES.map((p) => p.id))

const CONFIDENCE = ['low', 'medium', 'high']
const BASIS = ['explicit', 'inferred']
const FORMALITY = ['formal', 'informal']
const LEVEL = ['low', 'medium', 'high']
const RELIABILITY = ['low', 'medium', 'high']
const EVIDENCE_TYPE = ['scene', 'description']
const UNCERTAINTY = ['unresolved', 'inferred']

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isStr = (v) => typeof v === 'string'
const isStrArr = (v) => Array.isArray(v) && v.every(isStr)
const filled = (s, limit) => isStr(s) && !!s.trim() && s.length <= limit

/** 사용자 정보가 들어간 URL과 웹 주소가 아닌 링크는 화면에 노출하지 않는다. */
export function safeSourceUrl(value) {
  if (!isStr(value) || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return null
  try {
    const url = new URL(value)
    return url.hostname && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

/** 같은 목적에 서로 다른 업무 방식이 동시에 적용되지 않도록 형식 검사에서도 중복을 막는다. */
export function specialtyFor(persona, purposeId) {
  if (!purposeIds.has(purposeId) || !Array.isArray(persona?.specialties)) return null
  return persona.specialties.find((s) => s?.purposeId === purposeId) ?? null
}

function checkSpecialties(items, evidenceIds, err) {
  if (items === undefined) return // 기존 형식
  const max = SPECIALTY_LIMITS
  if (!Array.isArray(items) || items.length > max.count) return err(`specialties 는 최대 ${max.count}개인 배열이어야 합니다`)
  const used = new Set()
  items.forEach((item, i) => {
    const key = `specialties[${i}]`
    if (!isObj(item)) return err(`${key} 는 객체여야 합니다`)
    for (const field of ['title', 'description', 'prompt']) {
      if (!filled(item[field], max[field])) err(`${key}.${field} 에 1~${max[field]}자 문자열이 필요합니다`)
    }
    if (!purposeIds.has(item.purposeId)) err(`${key}.purposeId 는 실무·학습 목적이어야 합니다`)
    if (used.has(item.purposeId)) err(`${key}.purposeId 가 중복됩니다`)
    used.add(item.purposeId)
    if (!Array.isArray(item.steps) || !item.steps.length || item.steps.length > max.steps || !item.steps.every((s) => filled(s, max.step))) {
      err(`${key}.steps 에 1~${max.steps}개 단계가 필요합니다 (각 1~${max.step}자)`)
    }
    if (!isStrArr(item.evidence_ids) || item.evidence_ids.some((id) => !evidenceIds.has(id))) {
      err(`${key}.evidence_ids 는 실제 근거 ID의 배열이어야 합니다 (직접 작성한 경우 빈 배열 가능)`)
    }
  })
}

/** 빈 페르소나 (양식 직접 입력의 시작점) */
export function emptyPersona(name = '', source = '자체 창작') {
  return {
    schema_version: SCHEMA_VERSION,
    character: { name, source, setting_version: '' },
    personality: {
      traits: [],
      values: [],
      speech_style: { tone: '', formality: 'informal', expressiveness: 'medium', sample_lines: [] },
    },
    evidence: [],
    behavior_rules: [],
    expertise: { strengths: [], limitations: [] },
    supervision: { ...DEFAULT_SUPERVISION },
    uncertainties: [],
  }
}

/**
 * 형식 검사
 * @returns {{ok: boolean, errors: string[], warnings: string[]}}
 */
export function validatePersona(p) {
  const errors = []
  const warnings = []
  const err = (m) => errors.push(m)
  const enumCheck = (v, list, where) => {
    if (v !== undefined && !list.includes(v)) err(`${where} 값은 ${list.join(' / ')} 중 하나여야 합니다`)
  }

  if (!isObj(p)) return { ok: false, errors: ['페르소나가 JSON 객체가 아닙니다'], warnings }
  if (!isStr(p.schema_version)) err('schema_version 이 없습니다')
  if (!isObj(p.character)) err('character 가 없습니다')
  else {
    if (!isStr(p.character.name) || !p.character.name.trim()) err('character.name(캐릭터 이름)이 비어 있습니다')
    if (!isStr(p.character.source)) err('character.source(작품명)가 없습니다')
    if (p.character.setting_version !== undefined && !isStr(p.character.setting_version)) err('character.setting_version 은 문자열이어야 합니다')
  }

  // 기존 파일은 supervision 자체가 없어도 읽는다. 처음 저장할 때만 기본값을 채운다.
  const supervision = p.supervision
  if (supervision !== undefined) {
    if (!isObj(supervision)) err('supervision 은 객체여야 합니다')
    else {
      if (!SUPERVISION_MODES.includes(supervision.mode)) err('supervision.mode 값은 off / gentle / strict 중 하나여야 합니다')
      for (const key of ['instructions', 'feedback']) {
        const value = supervision[key]
        if (value !== undefined && (!isStr(value) || value.length > SUPERVISION_LIMIT)) {
          err(`supervision.${key} 값은 ${SUPERVISION_LIMIT}자 이내의 문자열이어야 합니다`)
        }
      }
    }
  }

  const pers = p.personality
  if (pers !== undefined) {
    if (!isObj(pers)) err('personality 는 객체여야 합니다')
    else {
      if (pers.traits !== undefined) {
        if (!Array.isArray(pers.traits)) err('personality.traits 는 배열이어야 합니다')
        else
          pers.traits.forEach((t, i) => {
            const w = `traits[${i}]`
            if (!isObj(t) || !isStr(t.name) || !t.name) return err(`${w}.name 이 없습니다`)
            if (t.strength !== undefined && !(typeof t.strength === 'number' && t.strength >= 0 && t.strength <= 1))
              err(`${w}.strength 는 0~1 숫자여야 합니다`)
            enumCheck(t.confidence, CONFIDENCE, `${w}.confidence`)
            enumCheck(t.basis, BASIS, `${w}.basis`)
            if (t.evidence_ids !== undefined && !isStrArr(t.evidence_ids)) err(`${w}.evidence_ids 는 문자열 배열이어야 합니다`)
          })
      }
      if (pers.values !== undefined && !isStrArr(pers.values)) err('personality.values 는 문자열 배열이어야 합니다')
      const s = pers.speech_style
      if (s !== undefined) {
        if (!isObj(s)) err('speech_style 은 객체여야 합니다')
        else {
          if (s.tone !== undefined && !isStr(s.tone)) err('speech_style.tone 은 문자열이어야 합니다')
          enumCheck(s.formality, FORMALITY, 'speech_style.formality')
          enumCheck(s.expressiveness, LEVEL, 'speech_style.expressiveness')
          if (s.sample_lines !== undefined && !isStrArr(s.sample_lines)) err('speech_style.sample_lines 는 문자열 배열이어야 합니다')
        }
      }
    }
  }

  const ids = new Set()
  if (p.evidence !== undefined) {
    if (!Array.isArray(p.evidence)) err('evidence 는 배열이어야 합니다')
    else
      p.evidence.forEach((e, i) => {
        if (!isObj(e) || !isStr(e.id) || !e.id.trim()) return err(`evidence[${i}].id 가 없습니다`)
        if (ids.has(e.id)) err(`evidence[${i}].id 가 중복됩니다`)
        ids.add(e.id)
        enumCheck(e.type, EVIDENCE_TYPE, `evidence[${i}].type`)
        enumCheck(e.reliability, RELIABILITY, `evidence[${i}].reliability`)
        for (const field of ['situation', 'action', 'observation', 'source']) {
          if (e[field] !== undefined && !isStr(e[field])) err(`evidence[${i}].${field} 는 문자열이어야 합니다`)
        }
        if (e.url !== undefined && e.url !== '' && !safeSourceUrl(e.url)) err(`evidence[${i}].url 에 올바른 웹 주소가 필요합니다`)
      })
  }
  checkSpecialties(p.specialties, ids, err)

  if (p.behavior_rules !== undefined) {
    if (!Array.isArray(p.behavior_rules)) err('behavior_rules 는 배열이어야 합니다')
    else
      p.behavior_rules.forEach((r, i) => {
        if (!isObj(r) || !isStr(r.condition) || !isStr(r.response)) err(`behavior_rules[${i}] 에 condition, response 가 필요합니다`)
        else {
          enumCheck(r.priority, LEVEL, `behavior_rules[${i}].priority`)
          if (r.exception !== undefined && !isStr(r.exception)) err(`behavior_rules[${i}].exception 은 문자열이어야 합니다`)
          if (r.evidence_ids !== undefined && !isStrArr(r.evidence_ids)) err(`behavior_rules[${i}].evidence_ids 는 문자열 배열이어야 합니다`)
        }
      })
  }

  if (p.expertise !== undefined) {
    if (!isObj(p.expertise)) err('expertise 는 객체여야 합니다')
    else {
      if (p.expertise.strengths !== undefined && !isStrArr(p.expertise.strengths)) err('expertise.strengths 는 문자열 배열이어야 합니다')
      if (p.expertise.limitations !== undefined && !isStrArr(p.expertise.limitations)) err('expertise.limitations 는 문자열 배열이어야 합니다')
    }
  }

  if (p.uncertainties !== undefined) {
    if (!Array.isArray(p.uncertainties)) err('uncertainties 는 배열이어야 합니다')
    else
      p.uncertainties.forEach((u, i) => {
        if (!isObj(u) || !isStr(u.question)) err(`uncertainties[${i}].question 이 없습니다`)
        else enumCheck(u.status, UNCERTAINTY, `uncertainties[${i}].status`)
      })
  }

  // 없는 근거를 가리키는 evidence_ids 는 경고만 (사용자가 양식으로 만들 때 흔함)
  const refs = [
    ...(Array.isArray(pers?.traits) ? pers.traits : []).flatMap((t) => t?.evidence_ids || []),
    ...(Array.isArray(p.behavior_rules) ? p.behavior_rules : []).flatMap((r) => r?.evidence_ids || []),
  ]
  for (const id of refs) if (!ids.has(id)) warnings.push(`근거 ${id} 가 evidence 에 없습니다`)

  return { ok: errors.length === 0, errors, warnings }
}
