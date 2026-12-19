import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from './api'

// Keeps the login token and current user for the whole app.
// The token is a JWT from the backend, kept in localStorage so a refresh keeps
// you signed in. See the README for the trade-off versus httpOnly cookies.

const TOKEN_KEY = 'moodboard.token'
const AuthContext = createContext(null)

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

function writeToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage can be blocked (private mode in some browsers): stay signed in for this tab only.
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readToken)
  const [user, setUser] = useState(null)
  // "checking" until we know whether a saved token is still valid.
  const [status, setStatus] = useState(token ? 'checking' : 'signed-out')

  const signIn = useCallback((data) => {
    writeToken(data.token)
    setToken(data.token)
    setUser(data.user)
    setStatus('signed-in')
  }, [])

  const logout = useCallback(() => {
    writeToken(null)
    setToken(null)
    setUser(null)
    setStatus('signed-out')
  }, [])

  // On first load, confirm the saved token with the backend.
  useEffect(() => {
    if (!token || status !== 'checking') return
    const controller = new AbortController()
    api('/auth/me', { token, signal: controller.signal })
      .then((me) => {
        setUser(me)
        setStatus('signed-in')
      })
      .catch((error) => {
        if (error.name === 'AbortError') return
        if (error.status === 401) logout()
        else setStatus('signed-in') // server asleep or offline: keep the token, pages will retry
      })
    return () => controller.abort()
  }, [token, status, logout])

  // Authenticated request helper for pages. A 401 means the token expired or
  // was rejected, so we sign out and the router sends the user to /login.
  const request = useCallback(
    async (path, options = {}) => {
      try {
        return await api(path, { ...options, token })
      } catch (error) {
        if (error.status === 401 && token) logout()
        throw error
      }
    },
    [token, logout],
  )

  const value = useMemo(
    () => ({ token, user, status, signIn, logout, request }),
    [token, user, status, signIn, logout, request],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
