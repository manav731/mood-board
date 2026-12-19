import { createContext, useCallback, useContext, useRef, useState } from 'react'

// Short status messages ("Saved to Blue hour", "Couldn't remove the pin") shown
// at the bottom of the screen. aria-live makes screen readers announce them.

const ToastContext = createContext(() => {})

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)

  const notify = useCallback((message, tone = 'info') => {
    const id = nextId.current++
    setToasts((current) => [...current.slice(-2), { id, message, tone }])
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 4000)
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={`animate-settle pointer-events-auto max-w-md px-4 py-2.5 text-[0.9375rem] shadow-lg ${
              toast.tone === 'error' ? 'bg-alarm text-mat' : 'bg-ink text-mat'
            }`}
          >
            {toast.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
