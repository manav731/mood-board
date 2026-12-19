import { useState } from 'react'

const TITLE_MAX = 80
const DESCRIPTION_MAX = 280

// Create or edit a board. Validates on the client with the same limits as the
// API; `onSubmit` returns a promise, and its error message is shown here.
export default function BoardForm({ initial = { title: '', description: '' }, submitLabel, busyLabel, onSubmit, onCancel, autoFocus = true }) {
  const [title, setTitle] = useState(initial.title)
  const [description, setDescription] = useState(initial.description)
  const [error, setError] = useState('')
  const [titleError, setTitleError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!title.trim()) return setTitleError('Give the board a title.')
    if (title.trim().length > TITLE_MAX) return setTitleError(`Keep the title under ${TITLE_MAX} characters.`)
    setBusy(true)
    try {
      await onSubmit({ title: title.trim(), description: description.trim() })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-xl space-y-4">
      <div>
        <label htmlFor="board-title" className="mb-1.5 block text-[0.9375rem]">
          Title
        </label>
        <input
          id="board-title"
          className="field font-serif text-[1.25rem]"
          value={title}
          maxLength={TITLE_MAX}
          autoFocus={autoFocus}
          placeholder="Spring campaign"
          onChange={(e) => {
            setTitle(e.target.value)
            setTitleError('')
          }}
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? 'board-title-error' : undefined}
        />
        {titleError && (
          <p id="board-title-error" className="mt-1.5 text-[0.875rem] text-alarm">
            {titleError}
          </p>
        )}
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="board-description" className="text-[0.9375rem]">
            Description <span className="text-graphite">(optional)</span>
          </label>
          <span className="text-[0.8125rem] text-graphite" aria-live="polite">
            {description.length}/{DESCRIPTION_MAX}
          </span>
        </div>
        <textarea
          id="board-description"
          className="field min-h-[5.5rem] resize-y"
          value={description}
          maxLength={DESCRIPTION_MAX}
          placeholder="What is this board for?"
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-[0.9375rem] text-alarm">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? busyLabel : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
