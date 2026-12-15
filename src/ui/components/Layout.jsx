// [담당: 곽수호] 작업 메뉴와 페르소나 바로가기
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, Link } from 'react-router'
import { House, Settings, Folders, UsersRound, Plus, Cable, ChevronRight, UserRound, CircleCheck, FlaskConical } from 'lucide-react'
import { useApp } from '../AppContext.jsx'
import { useAsync } from '../hooks.js'
import { listPersonas } from '../../persona/persona.js'
import { providerLabel } from '../providerChoice.js'
import { Icon } from './Icons.jsx'
import { Avatar } from './Avatar.jsx'
import { MODE_LABELS } from '../workspace.js'
import mark from '../../assets/logo.svg?inline'

const NAV = [
  { to: '/', label: '홈', icon: House },
  { to: '/chats', label: '작업방', icon: Folders },
  { to: '/personas', label: '페르소나', icon: UsersRound },
]

export function ThemeButton() {
  const { theme, toggleTheme } = useApp()
  const dark = theme === 'dark'
  return (
    <button className="icon-btn" onClick={toggleTheme} aria-label={dark ? '밝은 화면으로' : '어두운 화면으로'} title={dark ? '밝은 화면으로' : '어두운 화면으로'}>
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  )
}

function AccountButton() {
  const { user, cloudEnabled } = useApp()
  if (!cloudEnabled) return null
  const photo = user?.user_metadata?.avatar_url
  return (
    <Link to="/settings#account" className="icon-btn overflow-hidden" aria-label={user ? '계정' : '로그인'} title={user ? user.email : '로그인'}>
      {photo ? <img src={photo} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" /> : <Icon name="user" />}
    </Link>
  )
}

export function Logo() {
  return <Link to="/" className="flex items-center gap-2.5 text-[19px] font-extrabold tracking-[-0.045em]">
    <img src={mark} alt="" width="32" height="32" />OpenSourceT3
  </Link>
}

function Menu({ mobile, path }) {
  return <nav className={mobile ? 'mobile-nav' : 'desk-nav'} aria-label={mobile ? '모바일 메뉴' : '주 메뉴'}>
    {[...NAV, ...(mobile ? [{to:'/settings', label:'설정', icon:Settings}] : [])].map(({to, label, icon:Glyph}) => {
      const active = (to === '/chats' && path.startsWith('/chat/')) ||
        (to === '/personas' && (path.startsWith('/characters/') || path.startsWith('/create')))
      return <NavLink to={to} key={to} className={({isActive}) => isActive || active ? 'selected' : ''}>
        <Glyph size={mobile ? 21 : 19} strokeWidth={1.85} />{label}
      </NavLink>
    })}
  </nav>
}

export function Layout() {
  const { pathname } = useLocation()
  const fullscreen = pathname.startsWith('/chat/')
  useEffect(() => {
    if (document.documentElement.scrollTop > 0 && !window.location.hash.endsWith('#account')) window.scrollTo(0, 0)
  }, [pathname])
  const { dataVersion, configured, settings, user, readyProviders } = useApp()
  const { data: people } = useAsync(listPersonas, [dataVersion])
  const provider = settings.current || readyProviders[0]
  const Connection = configured ? (provider === 'test' ? FlaskConical : CircleCheck) : Cable
  return (
    <div className="min-h-dvh md:flex">
      <aside className={'side-rail' + (fullscreen ? ' in-room' : '')}>
        <div className="px-2.5"><Logo /></div>
        <Link to="/new" className="btn btn-primary my-7 w-full"><Plus size={18}/>새 작업</Link>
        <Menu path={pathname}/>
        <div className="mt-6 flex min-h-0 flex-col border-t border-stone-200 pt-5 dark:border-stone-800">
          <div className="mb-2 flex items-center justify-between pl-3 pr-1 text-xs font-semibold text-stone-500 dark:text-stone-400">
            내 페르소나
            <Link className="icon-btn size-7" to="/create" aria-label="새 페르소나"><Plus size={16}/></Link>
          </div>
          <div className="overflow-y-auto">
            {people?.map(({id,persona}) => (
              <Link key={id} to={`/characters/${id}`} className="person-link">
                <Avatar name={persona.character.name} size="sm" className="size-8"/>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{persona.character.name}</p>
                  <p className="truncate text-xs text-stone-500 dark:text-stone-400">{MODE_LABELS[persona.supervision?.mode] && persona.supervision?.mode !== 'off' ? MODE_LABELS[persona.supervision.mode] : '슈퍼바이징 끔'}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
        <div className="mt-auto pt-5">
          <Link className="connect-link" to="/setup">
            <Connection size={17}/><span className="flex-1">{configured ? providerLabel(provider) : 'AI 연결하기'}</span><ChevronRight size={15}/>
          </Link>
          <div className="mt-3 flex items-center">
            <NavLink to="/settings" className="flex flex-1 items-center gap-2.5 pl-3 text-sm font-medium text-stone-600 hover:text-brand-600 dark:text-stone-300">
              {user ? <UserRound size={18}/> : <Settings size={18}/>}설정
            </NavLink>
            <AccountButton/><ThemeButton/>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {!fullscreen && (
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-stone-200 bg-white/95 px-4 backdrop-blur md:hidden dark:border-stone-800 dark:bg-stone-950/95">
            <Logo />
            <div className="flex items-center">
              <Link to="/new" className="icon-btn" aria-label="새 작업"><Plus size={21}/></Link>
              <ThemeButton /><AccountButton />
            </div>
          </header>
        )}
        <main className={`min-w-0 flex-1 ${fullscreen ? '' : 'pb-20 md:pb-0'}`}><Outlet /></main>
        {!fullscreen && <Menu mobile path={pathname}/>}
      </div>
    </div>
  )
}

/** 화면 제목 줄 (뒤로 가기 버튼 선택) */
export function PageHeader({ title, back, actions, subtitle }) {
  return (
    <div className="mb-5 flex items-center gap-2">
      {back && (
        <Link to={back} className="icon-btn -ml-2" aria-label="뒤로">
          <Icon name="back" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold tracking-tight md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

/** 본문 가운데 정렬 상자 */
export function Page({ children, wide }) {
  return <div className={`mx-auto w-full px-4 py-5 md:px-8 md:py-8 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{children}</div>
}
