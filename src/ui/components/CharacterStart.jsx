import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Avatar } from './Avatar.jsx'
import { Globe2, ArrowRight } from 'lucide-react'
import { getPersona, savePersona } from '../../persona/persona.js'
import { useApp } from '../AppContext.jsx'
import yuuka from '../../assets/yuuka.json'

export function CharacterStart({ presetOnly = false }) {
  const nav = useNavigate()
  const { toastError, refreshData } = useApp()
  const [opening, setOpening] = useState(false)

  async function openPreset() {
    if (opening) return
    setOpening(true)
    try {
      const existing = await getPersona('yuuka')
      if (!existing) {
        const sources = [...new Map(yuuka.evidence.map(e => [e.url, { title:e.source, url:e.url }])).values()]
        await savePersona(yuuka, { id:'yuuka', origin:'preset', sources })
        refreshData()
      }
      nav('/characters/yuuka')
    } catch (err) {
      toastError(err)
    } finally { setOpening(false) }
  }

  return <div className="card mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:px-5">
    <Avatar name="유우카" size="md"/>
    <div className="min-w-0 flex-1 basis-56">
      <h2 className="text-[15px] font-bold">{presetOnly ? '블루 아카이브 · 유우카' : '캐릭터와 일하기'}</h2>
      <p className="mt-1 text-[13px] text-stone-500 dark:text-stone-400">{presetOnly ? '키 없이 공개 설정을 바탕으로 만든 예시를 열어 보세요.' : '유우카에게 예산 검산과 마감 점검을 맡겨 보세요.'}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {!presetOnly && <Link to="/create?mode=search" className="btn btn-secondary px-3 text-[13px]"><Globe2 size={15}/>웹에서 캐릭터 찾기</Link>}
      <button type="button" onClick={openPreset} disabled={opening} className="btn bg-brand-50 px-3 text-[13px] text-brand-800 hover:bg-brand-100 dark:bg-brand-900/40 dark:text-brand-200">
        유우카로 시작<ArrowRight size={15}/>
      </button>
    </div>
  </div>
}
