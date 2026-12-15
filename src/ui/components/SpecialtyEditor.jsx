import { SPECIALTY_LIMITS as max, SPECIALTY_PURPOSES as purposes } from '../../persona/persona.js'

export function SpecialtyEditor({ items = [], onChange }) {
  const used = new Set(items.map(s => s.purposeId))
  function add() {
    const purpose = purposes.find(p => !used.has(p.id))
    if (purpose) onChange([...items, { title:'', description:'', purposeId:purpose.id, prompt:'', steps:[''], evidence_ids:[] }])
  }
  return <section className="space-y-3">
    <h2 className="section-title">특화 업무</h2>
    <p className="hint">실무와 학습 유형별로 하나씩, 총 {max.count}개까지 추가해요. 작업방에서 해당 유형을 고르면 요청문이 자동으로 반영돼요.</p>
    {items.map((item,i) => {
      function change(key, value) {
        onChange(items.map((s,j) => i === j ? { ...s, [key]:value } : s))
      }
      return <fieldset key={i} className="card min-w-0 space-y-3 p-4">
        <div className="flex items-center justify-between">
          <b className="text-sm">특화 업무 {i+1}</b>
          <button type="button" className="btn btn-ghost text-red-600" onClick={() => onChange(items.filter((_,j) => i !== j))}>업무 삭제</button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">업무 이름</span>
            <input required className="input" maxLength={max.title} value={item.title} onChange={e => change('title',e.target.value)} placeholder="예) 제안서 수치 검토"/>
          </label>
          <label><span className="label">적용할 유형</span>
            <select className="input" value={item.purposeId} onChange={e => change('purposeId',e.target.value)}>
              {purposes.map(p => <option key={p.id} value={p.id} disabled={p.id !== item.purposeId && used.has(p.id)}>{p.category} · {p.name}</option>)}
            </select>
          </label>
        </div>
        <label className="block"><span className="label">업무 설명</span>
          <input required className="input" maxLength={max.description} value={item.description} onChange={e => change('description',e.target.value)} placeholder="어떤 자료를 받아 무엇을 제공할지 적어 주세요."/>
        </label>
        <label className="block"><span className="label">업무 요청문</span>
          <textarea required className="input" rows={3} maxLength={max.prompt} value={item.prompt} onChange={e => change('prompt',e.target.value)} placeholder="예) 합계와 단위를 검산한 뒤 수정 전후를 표로 정리해 줘."/>
        </label>
        <label className="block"><span className="label">체크리스트</span>
          <textarea required className="input" rows={3} value={item.steps.join('\n')} onChange={e => change('steps',e.target.value.split('\n'))} placeholder="한 줄에 한 단계씩 적어 주세요."/>
          <span className="hint">한 줄에 한 단계씩 최대 {max.steps}단계 · 한 단계당 {max.step}자 이내</span>
        </label>
      </fieldset>
    })}
    {items.length < max.count && <button type="button" className="btn btn-secondary" onClick={add}>+ 특화 업무 추가</button>}
  </section>
}
