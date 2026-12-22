import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'

const navClass = ({ isActive }) =>
  `py-1 text-[0.9375rem] border-b ${isActive ? 'border-ink' : 'border-transparent hover:border-hairline'}`

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:bg-mat focus:p-2">
        Skip to content
      </a>
      <header className="border-b border-hairline">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-8 gap-y-2 px-5 py-4 sm:px-8">
          <Link to="/boards" className="font-serif text-[1.6rem] leading-none italic tracking-[-0.01em]">
            Mood Board
          </Link>
          <nav aria-label="Main" className="flex gap-6">
            <NavLink to="/boards" className={navClass}>
              Boards
            </NavLink>
            <NavLink to="/search" className={navClass}>
              Search the collection
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-4 text-[0.875rem] text-graphite">
            {user && <span className="hidden max-w-[16rem] truncate sm:inline">{user.email}</span>}
            <button type="button" onClick={handleLogout} className="link text-ink">
              Log out
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1320px] flex-1 px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
        <Outlet />
      </main>
      <footer className="border-t border-hairline">
        <p className="mx-auto max-w-[1320px] px-5 py-5 text-[0.8125rem] text-graphite sm:px-8">
          Artworks from the{' '}
          <a className="link" href="https://www.artic.edu/" target="_blank" rel="noreferrer">
            Art Institute of Chicago
          </a>{' '}
          public API. Pictures from Wikimedia Commons where available.
        </p>
      </footer>
    </div>
  )
}
