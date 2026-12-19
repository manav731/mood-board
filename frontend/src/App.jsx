import { Link, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import AuthPage from './pages/AuthPage'
import BoardPage from './pages/BoardPage'
import BoardsPage from './pages/BoardsPage'
import SearchPage from './pages/SearchPage'
import SharedBoardPage from './pages/SharedBoardPage'

function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24">
      <h1 className="font-serif text-[2.5rem]">Page not found</h1>
      <p className="mt-3 text-graphite">There&rsquo;s nothing at this address.</p>
      <Link to="/boards" className="btn mt-6">
        Go to your boards
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/s/:token" element={<SharedBoardPage />} />

      {/* Everything inside needs a login. */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/boards" replace />} />
          <Route path="/boards" element={<BoardsPage />} />
          <Route path="/boards/:id" element={<BoardPage />} />
          <Route path="/search" element={<SearchPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
