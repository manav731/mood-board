import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useSlowHint } from '../lib/useSlowHint'
import { Loading } from './StateMessage'

// Wraps every page that needs a login. Signed-out visitors go to /login, and
// come back to the page they asked for after signing in.
export default function ProtectedRoute() {
  const { status } = useAuth()
  const location = useLocation()
  const slow = useSlowHint(status === 'checking')

  if (status === 'checking') {
    return (
      <div className="px-5 sm:px-8">
        <Loading label="Checking your session…" slow={slow} />
      </div>
    )
  }
  if (status === 'signed-out') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
