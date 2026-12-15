// [담당: 곽수호] 홈의 문서, 체크 표시, 펜 장식
export function WorkArt() {
  return <svg className="work-art" viewBox="0 0 400 190" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="folder" x1=".1" x2=".7" y1="0" y2="1"><stop stopColor="#9a91ff"/><stop offset="1" stopColor="#4f42d8"/></linearGradient>
      <linearGradient id="leaf" x1=".1" y1=".1" x2=".95" y2=".75"><stop stopColor="#fff"/><stop offset="1" stopColor="#f1f0ff"/></linearGradient>
      <linearGradient id="checkmark" x1=".3" y1="0" x2=".8" y2="1"><stop stopColor="#49e0cd"/><stop offset="1" stopColor="#12ab9d"/></linearGradient>
      <filter id="cast" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#4939c8" floodOpacity=".18"/></filter>
    </defs>
    <path d="M18 158C-17 70 111 27 143 81S348 15 401 64" stroke="#a4a3ff" strokeDasharray="4 6" strokeLinecap="round" strokeWidth="1.6"/>
    <path d="M8 188C31 87 231 134 272 67S366 8 426 2" stroke="#fff" strokeWidth="1.8" opacity=".7"/>
    <g transform="translate(139,24) rotate(-11,86,89)" filter="url(#cast)">
      <path d="M2 37Q2 26 14 26H56L71 41H144Q155 41 155 52V157H2Z" fill="url(#folder)" stroke="#6959eb" strokeWidth="3"/>
      <rect x="23" y="19" width="123" height="149" rx="10" fill="#c9c6ff" transform="rotate(7 23 19)"/>
    </g>
    <g transform="translate(182,17) rotate(11,61,76)" filter="url(#cast)">
      <path d="M0 13Q0 0 13 0H90L121 30V149H0Z" fill="url(#leaf)"/>
      <path d="M90 0V20Q90 30 100 30H121Z" fill="#c2bcff"/>
      <path d="M20 31H62" stroke="#7869e9" strokeWidth="9" strokeLinecap="round"/>
      <path d="M20 54H98M20 68H79M20 82H85" stroke="#d7d5f3" strokeWidth="6" strokeLinecap="round"/>
      <path d="M20 113V107M37 113V99M54 113V104M71 113V92" stroke="#897ef1" strokeLinecap="round" strokeWidth="9"/>
    </g>
    <g filter="url(#cast)">
      <path d="M124 104Q125 92 138 90L266 105Q276 106 274 117L252 179H117Z" fill="url(#folder)"/>
      <path d="M148 107L181 111" stroke="#cbc5ff" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="154" cy="70" r="23" fill="url(#checkmark)" stroke="#93f5e7" strokeWidth="2.5"/>
      <path d="M144 70L151 77L165 63" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
    <g transform="translate(331 48) rotate(36)" filter="url(#cast)">
      <rect height="94" width="15" rx="6" fill="#fab057"/><path d="M0 17H15V87H0Z" fill="#ffc674"/><path d="M0 19H5V87H0Z" fill="#ffdb92"/>
      <path d="M0 87L7.5 105L15 87Z" fill="#fff4cc"/><path d="M5 99L7.5 105L10 99Z" fill="#403a78"/>
      <path d="M0 14H15" stroke="#f9eee0" strokeWidth="5"/>
    </g>
    <path d="M94 28Q95 41 107 42Q95 43 94 56Q93 43 81 42Q93 41 94 28" fill="#8877f4"/>
    <path d="M344 14Q345 24 355 25Q345 26 344 36Q343 26 333 25Q343 24 344 14" fill="#fff"/>
    <circle cx="65" cy="92" r="4" fill="#ffc777"/><circle cx="371" cy="80" r="4" fill="#8074ea"/>
  </svg>
}
