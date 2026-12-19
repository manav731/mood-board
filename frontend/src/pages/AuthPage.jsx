import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useSlowHint } from '../lib/useSlowHint'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Same rules as the backend, checked here first so mistakes show instantly.
function validate({ email, password }, mode) {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address, like name@example.com.'

  if (!password) errors.password = 'Enter your password.'
  else if (mode === 'register') {
    if (password.length < 8) errors.password = 'Use at least 8 characters.'
    else if (new TextEncoder().encode(password).length > 72) errors.password = 'That password is too long.'
  }
  return errors
}

export default function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { status, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const slow = useSlowHint(submitting)

  const goTo = location.state?.from || '/boards'
  if (status === 'signed-in') return <Navigate to={goTo} replace />

  function update(field) {
    return (event) => {
      setValues((v) => ({ ...v, [field]: event.target.value }))
      if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const found = validate(values, mode)
    setErrors(found)
    setFormError('')
    if (Object.keys(found).length) return

    setSubmitting(true)
    try {
      const data = await api(isRegister ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: { email: values.email.trim(), password: values.password },
      })
      signIn(data)
      navigate(goTo, { replace: true })
    } catch (error) {
      // Field-level problems from the server go next to the field.
      const fieldErrors = {}
      for (const detail of error.details ?? []) fieldErrors[detail.field] = detail.message
      if (error.code === 'email_taken') fieldErrors.email = error.message
      setErrors(fieldErrors)
      if (!Object.keys(fieldErrors).length) setFormError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto grid min-h-dvh max-w-[1320px] items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:gap-24">
      <section>
        <h1 className="font-serif text-[clamp(3.5rem,11vw,8.5rem)] leading-[0.9] tracking-[-0.03em] italic">
          Mood Board
        </h1>
        <p className="mt-8 max-w-[34ch] font-serif text-[1.375rem] leading-[1.45] text-graphite">
          Search the Art Institute of Chicago&rsquo;s collection, pin the works that set the tone, and keep a
          board for every project.
        </p>
      </section>

      <section className="w-full max-w-md lg:justify-self-end">
        <h2 className="font-serif text-[2rem] leading-tight">{isRegister ? 'Create an account' : 'Log in'}</h2>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-[0.9375rem]">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className="field"
              value={values.email}
              onChange={update('email')}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
            />
            {errors.email && (
              <p id="email-error" className="mt-1.5 text-[0.875rem] text-alarm">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-[0.9375rem]">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              className="field"
              value={values.password}
              onChange={update('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : isRegister ? 'password-hint' : undefined}
            />
            {errors.password ? (
              <p id="password-error" className="mt-1.5 text-[0.875rem] text-alarm">
                {errors.password}
              </p>
            ) : (
              isRegister && (
                <p id="password-hint" className="mt-1.5 text-[0.875rem] text-graphite">
                  At least 8 characters.
                </p>
              )
            )}
          </div>

          {formError && (
            <p role="alert" className="border-l-2 border-alarm py-1 pl-3 text-[0.9375rem]">
              {formError}
            </p>
          )}

          <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
            {submitting ? (isRegister ? 'Creating account…' : 'Logging in…') : isRegister ? 'Create account' : 'Log in'}
          </button>
          {slow && (
            <p className="text-[0.875rem] text-graphite">
              The server sleeps when idle and can take up to a minute to wake. Hang on.
            </p>
          )}
        </form>

        <p className="mt-6 text-[0.9375rem] text-graphite">
          {isRegister ? 'Already have an account? ' : 'New here? '}
          <Link to={isRegister ? '/login' : '/register'} state={location.state} className="link text-ink">
            {isRegister ? 'Log in' : 'Create an account'}
          </Link>
        </p>
      </section>
    </div>
  )
}
