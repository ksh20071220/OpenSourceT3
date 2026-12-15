# 페르소나 JSON 형식 (schema_version 1.3)

> **담당: 손석현.** 이 문서와 `src/persona/`, `src/assets/personas/` 는 손석현이 관리합니다.
> 다른 모듈은 JSON 필드를 직접 검사하지 않고 `persona/persona.js` 함수(`validatePersona` 등)만 쓰므로, 아래 형식은 손석현이 자유롭게 바꿔도 됩니다.
> 형식 검사 코드는 `src/persona/schema.js` 입니다. 이 문서를 바꾸면 그 파일도 같이 맞춥니다.
> 단, `schema_version`, `character.name`, `character.source` 는 다른 기능(목록 화면 등)이 쓰므로 유지합니다.

## 저장 위치와 ID

- 사용자 페르소나: 브라우저 저장소(IndexedDB)의 `personas` 에 기록 `{ id, persona, origin, sources, createdAt, updatedAt }` 으로 저장.
  로그인하면 Supabase `personas` 표에도 같은 기록이 올라감 (`docs/INTERFACE.md` 7장)
- 샘플: `src/assets/personas/<id>.json` (git 포함, **자체 창작 캐릭터만**)
- **ID** 는 영문 소문자·숫자·`_` 만 사용. 예: `yunseo`, `char_3f9a1c0b2d4e`
- "JSON 내보내기"로 받는 파일에는 `persona` 부분만 들어 있음

## 예시

기본 페르소나는 기획·문서 검토를 맡는 윤서(`src/assets/personas/yunseo.json`)와 학습 코치 한결(`hangyeol.json`)입니다. 두 인물은 자체 창작했습니다. 기존 사용자가 편집한 샘플은 업데이트해도 덮어쓰지 않습니다.

## 특화 업무

선택 필드 `specialties`는 최대 3개입니다. 1.1과 1.2 파일도 계속 읽습니다. 선택형 예시 `src/assets/yuuka.json`은 사용자가 열 때만 저장합니다.

```json
{
  "specialties": [{
    "purposeId": "work_budget",
    "title": "예산 검산",
    "description": "예산과 항목별 지출을 대조합니다.",
    "prompt": "총액과 잔액을 계산하고 중복된 항목을 알려 줘.",
    "steps": ["한도와 지출 적기", "합계 대조하기"],
    "evidence_ids": ["E001"]
  }]
}
```

- `purposeId`는 목적 목록의 실무 또는 학습 ID이며 중복을 허용하지 않습니다. `title`은 40자, `description`은 160자, `prompt`는 500자까지입니다.
- `steps`에는 1~5개 항목이 들어갑니다. 각 항목은 최대 160자입니다. 시작할 때 작업방의 할 일로 복사할 수 있습니다.
- `evidence_ids`는 이 프로필에 있는 근거를 참조합니다. 생성된 추천은 근거가 있어야 하며, 직접 작성한 경우 빈 배열도 가능합니다. 원작의 설정과 업무용 해석은 구분합니다.
- 웹 조사에서 받은 인용 주소와 일치하지 않는 근거의 URL은 제거하고 신뢰도를 낮춥니다. 설정 글로 만들 때는 자동으로 외부 URL을 붙이지 않습니다.
- 해당 업무 유형으로 요청할 때만 업무 처리 순서와 요청문을 적용합니다. 슈퍼바이징을 끄면 진행 점검이 꺼지고 특화 업무는 유지됩니다.

## 슈퍼바이징 설정

페르소나를 만들 때 또는 프로필의 **슈퍼바이징 설정**에서 상사 유형과 원하는 지시·피드백 방식을 지정합니다. 설정을 바꾸면 페르소나 기본값을 쓰는 작업방의 다음 요청부터 적용됩니다. 작업방에서 직접 고른 유형(`work.mode`)이 있으면 그 값이 우선합니다.

```json
{
  "schema_version": "1.3",
  "character": { "name": "다현", "source": "자체 창작", "setting_version": "문서 코치" },
  "expertise": { "strengths": ["기획서 작성", "교정"], "limitations": ["내부 자료 확인"] },
  "behavior_rules": [
    { "condition": "수치의 출처가 빠지면", "priority": "high", "response": "검증할 문장에 표시한다" }
  ],
  "supervision": {
    "mode": "gentle",
    "instructions": "먼저 독자와 문서의 목표를 확인해 주세요.",
    "feedback": "고칠 부분마다 대안 문장을 하나씩 제시해 주세요."
  }
}
```

- `gentle`은 부드러운 상사형입니다. 진척을 확인하고 함께 시작할 작은 단계를 제안합니다.
- `strict`는 스파르타식 상사형입니다. 마감과 확인 가능한 실수를 분명하게 짚고 수정 순서와 완료 기준을 제시합니다.
- `off`는 진행 점검을 끕니다. 사용자 지정 지시·피드백 문구는 보관되며 슈퍼바이징을 켠 방에서만 요청에 포함됩니다.
- `supervision`이 없는 이전 JSON도 가져올 수 있습니다. 이 경우 기본 유형은 `off`입니다.

사용자가 정한 슈퍼바이징 설정은 페르소나 생성용 웹 검색이나 추론 요청에 보내지 않습니다. 작업방에 요청을 보낼 때 선택한 AI로 전달하며 설정은 페르소나 JSON 내보내기에도 포함됩니다.

## 필드

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| `schema_version` | 문자열 | ✔ | 형식 버전. 구조를 바꾸면 올림 |
| `character.name` | 문자열 | ✔ | 캐릭터 이름 (목록 화면 표시) |
| `character.source` | 문자열 | ✔ | 작품명 또는 "자체 창작" |
| `character.setting_version` | 문자열 | | 설정 기준 (예: 원작 몇 권까지) |
| `personality.traits[]` | 배열 | | 성격 특성 |
| `  .name` | 문자열 | | 특성 이름 |
| `  .strength` | 0~1 숫자 | | 특성 강도 |
| `  .confidence` | `"low"` / `"medium"` / `"high"` | | 추론 확신도 |
| `  .basis` | `"explicit"` / `"inferred"` | | 자료에 명시됨 / 추론함 |
| `  .evidence_ids` | 문자열 배열 | | 근거 (`evidence[].id`) |
| `personality.values` | 문자열 배열 | | 가치관 |
| `personality.speech_style` | 객체 | | `tone`, `formality`(`formal`/`informal`), `expressiveness`(`low`/`medium`/`high`), `sample_lines`(1.1) |
| `evidence[]` | 배열 | | 근거 자료 |
| `  .id` | 문자열 | | `E001` 형식 |
| `  .situation`, `.action` | 문자열 | | 장면형 근거 |
| `  .observation` | 문자열 | | 설명형 근거 |
| `  .source` | 문자열 | | 출처 |
| `  .type` | `"scene"` / `"description"` | | (1.1) 장면형 / 설명형 |
| `  .reliability` | `"low"` / `"medium"` / `"high"` | | (1.1) 출처 신뢰도 |
| `  .url` | 문자열 | | (1.1) 출처 주소 |
| `behavior_rules[]` | 배열 | | 상황별 행동 원칙: `condition`, `priority`, `response`, `exception`, `evidence_ids` |
| `expertise` | 객체 | | `strengths`, `limitations` (학습·실무 목적에서 우선 참조) |
| `supervision` | 객체 | | 페르소나의 슈퍼바이징 기본 설정 |
| `supervision.mode` | 문자열 | 객체가 있으면 필수 | `off`, `gentle`, `strict` 중 하나 |
| `supervision.instructions` | 문자열 | | 지시 방식 (최대 500자) |
| `supervision.feedback` | 문자열 | | 피드백 방식 (최대 500자) |
| `uncertainties[]` | 배열 | | 자료로 확인 못 한 부분: `question`, `status` (`unresolved` / `inferred`) |

## 1.1에서 추가된 필드 (손석현 검토 필요)

웹 버전 1차 구현에서 아래 검토 제안 1~3을 **선택 필드로** 먼저 넣었습니다 (`schema.js` 의 `SCHEMA_VERSION = '1.1'`).
없어도 검사를 통과하므로 1.0 파일도 그대로 읽힙니다. 손석현이 검토해서 확정하거나 빼면 됩니다.
AI 생성(`persona/generate.js`)은 이 필드들을 채우도록 요청합니다.

## 검토 제안 (손석현이 결정)

팀 회의 때 나온 의견입니다. 채택 여부는 손석현이 정하고, 정하면 위 표에 반영합니다.

1. **`evidence[].type` 추가** (`"scene"` / `"description"`): 지금 E001은 장면형, E002는 설명형으로 모양이 달라서 코드에서 구분하기 쉽게.
2. **`evidence[].reliability` 추가** (`"high"` / `"medium"` / `"low"`) 와 `url`: 제안서의 "공식 자료는 높은 신뢰도, 커뮤니티 추측은 낮은 신뢰도" 기록을 위해.
3. **`personality.speech_style.sample_lines` 추가** (대사 예시 몇 줄): 저비용 모델은 설명보다 예시로 말투를 더 잘 따라 함.
4. **`uncertainties` 활용**: 대화 중 해당 상황이 오면 "성격에 맞게 추론하라"는 지시로 바꿔 넣기 (제안서의 "명시되지 않은 특성은 추론으로 보완").

## 대화 때 넣을 부분 (토큰 절약)

`buildPersonaPrompt` (`src/persona/prompt.js`) 가 매번 전부 넣지 않고 골라 넣습니다.
이름·말투·예시 대사·성격(강한 순 6개)·가치관과 입력에 관련된 판단 원칙(최대 5개)을 넣습니다. 학습·실무 목적에는 전문성과 한계를 참고하며, 그 밖의 대화에만 인물 설정에서 확인되지 않은 부분(최대 3개)을 넣습니다.
`src/api/supervision.js`는 작업방의 유형과 페르소나 설정을 함께 확인해 지시와 피드백 방식을 적용합니다.
`evidence` 는 생성·검증용이라 보통 대화 요청에는 넣지 않습니다.
