import { useEffect, useRef, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import ArtworkImage from './ArtworkImage'
import WallLabel from './WallLabel'

const NOTE_MAX = 500

function GripIcon() {
  return (
    <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden="true" fill="currentColor">
      {[3, 10, 17].map((y) => (
        <g key={y}>
          <circle cx="4" cy={y} r="1.6" />
          <circle cx="10" cy={y} r="1.6" />
        </g>
      ))}
    </svg>
  )
}

// The note under a pin: read mode shows the text, edit mode a textarea.
// Saving waits for the server, so if it fails the text is still there to retry.
function PinNote({ note, onSave }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef(null)

  useEffect(() => {
    if (editing) textareaRef.current?.focus()
  }, [editing])

  function startEditing() {
    setDraft(note)
    setError('')
    setEditing(true)
  }

  async function save() {
    if (draft.trim() === note) return setEditing(false)
    setSaving(true)
    setError('')
    try {
      await onSave(draft.trim())
      setEditing(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') setEditing(false)
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save()
  }

  if (!editing) {
    return note ? (
      <div className="mt-3 border-l border-hairline pl-3">
        <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed">{note}</p>
        <button type="button" className="link mt-1 text-[0.8125rem] text-graphite" onClick={startEditing}>
          Edit note
        </button>
      </div>
    ) : (
      <button type="button" className="link mt-3 text-[0.875rem] text-graphite" onClick={startEditing}>
        Add a note
      </button>
    )
  }

  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <textarea
        ref={textareaRef}
        aria-label="Note"
        className="field min-h-[5rem] resize-y text-[0.9375rem]"
        value={draft}
        maxLength={NOTE_MAX}
        placeholder="Why this one? Colour, light, a detail to borrow…"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      {error && <p className="text-[0.8125rem] text-alarm">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary min-h-9 px-3 text-[0.875rem]" disabled={saving}>
          {saving ? 'Saving…' : 'Save note'}
        </button>
        <button type="button" className="link text-[0.875rem]" onClick={() => setEditing(false)} disabled={saving}>
          Cancel
        </button>
        <span className="ml-auto text-[0.75rem] text-graphite">
          {draft.length}/{NOTE_MAX}
        </span>
      </div>
    </form>
  )
}

export default function PinCard({ pin, onSaveNote, onRemove }) {
  const [confirming, setConfirming] = useState(false)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: pin.id,
  })

  // Ask once before removing; the question disappears after a few seconds.
  useEffect(() => {
    if (!confirming) return
    const timer = setTimeout(() => setConfirming(false), 8000)
    return () => clearTimeout(timer)
  }, [confirming])

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`relative ${isDragging ? 'z-20' : ''}`}
    >
      <div
        className={`mat relative transition-[box-shadow,rotate] duration-150 ${
          isDragging ? 'rotate-1 shadow-[0_24px_40px_-16px_rgb(40_30_20/0.45)]' : ''
        }`}
      >
        <ArtworkImage src={pin.image_url} alt={pin.alt_text || pin.title} lqip={pin.lqip} className="aspect-[4/5] p-5 sm:p-6" />
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Move ${pin.title}`}
          className="absolute right-1.5 top-1.5 flex h-9 w-9 cursor-grab touch-none items-center justify-center text-graphite hover:text-ink active:cursor-grabbing"
        >
          <GripIcon />
        </button>
      </div>

      <div className="mt-4">
        <WallLabel title={pin.title} artist={pin.artist} date={pin.date_display} />
        <PinNote note={pin.note} onSave={(note) => onSaveNote(pin, note)} />
        <div className="mt-3">
          {confirming ? (
            <span className="text-[0.8125rem]">
              Remove from board?{' '}
              <button type="button" className="link text-alarm" onClick={() => onRemove(pin)}>
                Remove
              </button>{' '}
              <button type="button" className="link text-graphite" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="link text-[0.8125rem] text-graphite" onClick={() => setConfirming(true)}>
              Remove
            </button>
          )}
        </div>
      </div>
    </li>
  )
}
