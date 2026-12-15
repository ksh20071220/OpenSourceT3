// [담당: 곽수호] 기본 두 페르소나에는 직접 그린 프로필을 사용한다.
const SIZES = { xs: 'size-5 text-[10px]', sm: 'size-9 text-sm', md: 'size-12 text-lg', lg: 'size-20 text-3xl', card: 'aspect-square w-full text-5xl' }

export function avatarColors(name) {
  let hash = 0
  for (const ch of String(name)) hash = (hash * 31 + ch.codePointAt(0)) | 0
  const hue = Math.abs(hash) % 360
  return `linear-gradient(135deg,hsl(${hue} 65% 65%), hsl(${hue + 30} 55% 45%))`
}

function Portrait({ glasses }) {
  const hair = glasses ? '#463841' : '#272941'
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
      <path fill={glasses ? '#ffe4c6' : '#d9d5ff'} d="M0 0h64v64H0z" />
      {!glasses && <path d="M9 51c6-7 1-24 6-34C21 3 43 3 49 18c4 11 0 23 6 33-5 6-42 6-46 0" fill={hair}/>}
      <path d="M7 67c1-13 12-18 25-18s24 5 25 18" fill={glasses ? '#398579' : '#6057c8'} />
      <path d="M25 48l7 4 7-4 3 3-10 12-10-12" fill="#fff" />
      <path d="M27 42h10v8l-5 5-5-5" fill="#ECA384"/>
      <path d="M16 29c-5-3-6 7 1 8m30-8c5-3 6 7 0 8" fill="#f8bc99"/>
      <path d="M16 26c0-21 31-21 31 0v7c0 8-8 15-15 15s-16-7-16-15z" fill="#ffcfac"/>
      <path d={glasses ? 'M15 33c-1-6-7-12 0-18 0-8 13-10 21-7 12-1 18 9 12 24l-5-12c-6 5-19 7-19 7l4-5-9 4z' : 'M15 33c-2-13 3-21 14-22 15-2 22 8 19 22l-3-8-7-6c-2 4-12 7-19 7z'} fill={hair} />
      <path d="M22 29l5-1m10 0 5 1" stroke={hair} strokeWidth="1.3" strokeLinecap="round"/>
      <path d="M25 32v2m14-2v2" stroke={hair} strokeWidth="2.7" strokeLinecap="round"/>
      <path d="M29 40q3 3 6 0" stroke="#ae6255" strokeWidth="1.6" strokeLinecap="round"/>
      {glasses && <g stroke="#493b43" strokeWidth="1.5"><circle cx="24.5" cy="33" r="5.5"/><circle cx="39.5" cy="33" r="5.5"/><path d="M30 33q2-2 4 0"/></g>}
    </svg>
  )
}

// 기본 프로필과 같은 스타일로 그린 정적 회계 담당 아이콘
function TreasurerPortrait() {
  return <svg viewBox="0 0 80 80" fill="none" className="h-full w-full">
    <rect width="80" height="80" fill="#dce8ff"/>
    <circle cx="40" cy="40" r="33" fill="#bcd4ff"/>
    <path d="M12 22h6m-3-3v6m48-6h5m-2.5-2.5v5" stroke="white" strokeWidth="1.8" strokeLinecap="round"/>
    <ellipse cx="40" cy="10" rx="18" ry="4" stroke="#5476fb" strokeWidth="2.3"/>
    <path d="M23 26Q5 19 8 45Q10 59 4 70Q20 70 25 43M57 26Q75 19 72 45Q70 59 76 70Q60 70 55 43" fill="#42408f"/>
    <path d="M10 53Q14 37 13 32M70 53Q66 37 67 32" stroke="#7977d8" strokeWidth="3" strokeLinecap="round"/>
    <path d="m19 24 6 5-7 7-4-8zm42 0-6 5 7 7 4-8z" fill="#428cff"/>
    <path d="M14 82Q15 61 40 61Q65 61 66 82" fill="#f9fbff"/>
    <path d="M33 54h14v10l-7 8-7-8" fill="#f1b7a6"/>
    <path d="m24 64 9-4 7 10 7-10 9 4-9 16H33z" fill="#23355c"/>
    <path d="m35 69 5 2 5-2-3 5 1 6h-6l1-6z" fill="#51aeff"/>
    <path d="M18 48C14 26 23 15 40 15S66 26 62 48L57 54H23" fill="#484494"/>
    <path d="M21 41C14 39 15 50 23 50M59 41C66 39 65 50 57 50" fill="#f6baaa"/>
    <path d="M21 36C20 20 60 20 59 36V45C59 54 50 62 40 62S21 54 21 45" fill="#ffe2ca"/>
    <path d="M20 50Q10 28 31 19Q30 15 26 14Q38 12 41 17C61 16 69 37 58 50L55 34Q51 32 47 27Q45 34 37 38L38 32Q32 38 24 38Z" fill="#514eaa"/>
    <path d="M23 30Q28 21 39 21M46 21Q51 22 54 25" stroke="#7978d6" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="m23 32 6-4m-4 7 6-4" stroke="#75ddff" strokeWidth="2" strokeLinecap="round"/>
    <path d="m27 41 7 1m12 0 7-1" stroke="#443878" strokeWidth="1.6" strokeLinecap="round"/>
    {[31,49].map(x => <g key={x}><ellipse cx={x} cy="46" rx="2.7" ry="3.5" fill="#32428d"/><circle cx={x+.6} cy="45" r="1" fill="white"/></g>)}
    <path d="M37 54q3 2.5 6 0" stroke="#ae6255" strokeWidth="1.6" strokeLinecap="round"/>
    <path d="M25 50h3m24 0h3" stroke="#f7b8ae" strokeWidth="2.5" strokeLinecap="round"/>
  </svg>
}

export function Avatar({ name, size = 'md', className = '' }) {
  const treasurer = /^(?:하야세)?유우카$/.test(String(name).replaceAll(' ', ''))
  const preset = treasurer || name === '윤서' || name === '한결'
  return (
    <div className={`flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-bold text-white ${SIZES[size]} ${className}`}
      style={preset ? undefined : { background: avatarColors(name) }} aria-hidden="true">
      {treasurer ? <TreasurerPortrait/> : preset ? <Portrait glasses={name === '한결'} /> : Array.from(String(name || '?').trim())[0] || '?'}
    </div>
  )
}
