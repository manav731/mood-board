import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import BoardForm from '../components/BoardForm'
import PinCard from '../components/PinCard'
import SharePanel from '../components/SharePanel'
import { ErrorMessage, Loading } from '../components/StateMessage'
import WallText from '../components/WallText'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useSlowHint } from '../lib/useSlowHint'

export default function BoardPage() {
  const { id } = useParams()
  const { request } = useAuth()
  const notify = useToast()
  const navigate = useNavigate()

  const [board, setBoard] = useState(null)
  const [pins, setPins] = useState([])
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const slow = useSlowHint(!board && !error)

  const load = useCallback(() => {
    setError(null)
    request(`/boards/${id}`)
      .then((data) => {
        setBoard(data)
        setPins(data.pins)
      })
      .catch(setError)
  }, [id, request])

  useEffect(load, [load])

  // Drag with a mouse or finger, or with the keyboard: focus a grip, press
  // Space, move with the arrow keys, press Space again to drop.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const titleOf = (pinId) => pins.find((p) => p.id === pinId)?.title ?? 'artwork'
  const positionOf = (pinId) => pins.findIndex((p) => p.id === pinId) + 1
  const announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} is over position ${positionOf(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) =>
      over ? `${titleOf(active.id)} dropped at position ${positionOf(over.id)}.` : `${titleOf(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled.`,
  }

  async function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return
    const previous = pins
    const reordered = arrayMove(pins, pins.findIndex((p) => p.id === active.id), pins.findIndex((p) => p.id === over.id))
    setPins(reordered) // show the new order straight away
    try {
      await request(`/boards/${id}/pins/order`, { method: 'PUT', body: { pin_ids: reordered.map((p) => p.id) } })
    } catch (err) {
      setPins(previous) // put it back if the server said no
      notify(`Couldn’t save the new order. ${err.message}`, 'error')
    }
  }

  async function saveNote(pin, note) {
    const updated = await request(`/pins/${pin.id}`, { method: 'PATCH', body: { note } })
    setPins((current) => current.map((p) => (p.id === updated.id ? updated : p)))
  }

  async function removePin(pin) {
    const previous = pins
    setPins((current) => current.filter((p) => p.id !== pin.id))
    try {
      await request(`/pins/${pin.id}`, { method: 'DELETE' })
      notify(`Removed ${pin.title}`)
    } catch (err) {
      setPins(previous)
      notify(`Couldn’t remove ${pin.title}. ${err.message}`, 'error')
    }
  }

  async function updateBoard(values) {
    const updated = await request(`/boards/${id}`, { method: 'PUT', body: values })
    setBoard((b) => ({ ...b, ...updated }))
    setEditing(false)
    notify('Board updated')
  }

  async function deleteBoard() {
    setDeleting(true)
    try {
      await request(`/boards/${id}`, { method: 'DELETE' })
      notify(`Deleted ${board.title}`)
      navigate('/boards', { replace: true })
    } catch (err) {
      notify(err.message, 'error')
      setDeleting(false)
    }
  }

  async function share() {
    const { share_token } = await request(`/boards/${id}/share`, { method: 'POST' })
    setBoard((b) => ({ ...b, share_token }))
  }

  async function unshare() {
    await request(`/boards/${id}/share`, { method: 'DELETE' })
    setBoard((b) => ({ ...b, share_token: null }))
  }

  async function writeMood() {
    const { mood_summary } = await request(`/boards/${id}/mood`, { method: 'POST' })
    setBoard((b) => ({ ...b, mood_summary }))
  }

  if (error) {
    const missing = error.status === 404 || error.status === 403 || error.status === 400
    return (
      <div className="max-w-xl py-10">
        {missing ? (
          <>
            <h1 className="font-serif text-[2rem]">Board not found</h1>
            <p className="mt-3 text-graphite">It may have been deleted, or it belongs to someone else.</p>
            <Link to="/boards" className="btn mt-6">
              Back to your boards
            </Link>
          </>
        ) : (
          <ErrorMessage error={error} onRetry={load} />
        )}
      </div>
    )
  }

  if (!board) return <Loading label="Loading board…" slow={slow} />

  return (
    <>
      <p className="mb-6 text-[0.875rem]">
        <Link to="/boards" className="link text-graphite">
          Your boards
        </Link>
      </p>

      <header className="grid gap-10 border-b border-hairline pb-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
        <div>
          {editing ? (
            <BoardForm
              initial={{ title: board.title, description: board.description }}
              submitLabel="Save changes"
              busyLabel="Saving…"
              onSubmit={updateBoard}
              onCancel={() => setEditing(false)}
            />
          ) : (
            <>
              <h1 className="font-serif text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.95] tracking-[-0.025em] [overflow-wrap:anywhere]">
                {board.title}
              </h1>
              {board.description && (
                <p className="mt-5 max-w-[52ch] text-[1.0625rem] leading-relaxed text-graphite">{board.description}</p>
              )}
            </>
          )}

          {!editing && (
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.9375rem]">
              <span className="text-graphite">{pins.length === 1 ? '1 artwork' : `${pins.length} artworks`}</span>
              <Link to="/search" className="link">
                Add artworks
              </Link>
              <button type="button" className="link" onClick={() => setEditing(true)}>
                Edit title
              </button>
              <button type="button" className="link text-alarm" onClick={() => setConfirmDelete(true)}>
                Delete board
              </button>
            </div>
          )}

          {confirmDelete && (
            <div role="alertdialog" aria-labelledby="delete-question" className="animate-settle mt-5 max-w-xl border-l-2 border-alarm py-1 pl-4">
              <p id="delete-question">
                Delete {board.title} and its {pins.length === 1 ? 'artwork' : `${pins.length} artworks`}? This can&rsquo;t
                be undone.
              </p>
              <div className="mt-3 flex gap-3">
                <button type="button" className="btn border-alarm bg-alarm text-mat hover:bg-ink" onClick={deleteBoard} disabled={deleting}>
                  {deleting ? 'Deleting…' : 'Delete board'}
                </button>
                <button type="button" className="btn" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  Keep it
                </button>
              </div>
            </div>
          )}

          {!editing && (
            <div className="mt-6">
              <SharePanel token={board.share_token} onShare={share} onUnshare={unshare} />
            </div>
          )}
        </div>

        <WallText summary={board.mood_summary} pinCount={pins.length} onWrite={writeMood} />
      </header>

      {pins.length === 0 ? (
        <div className="max-w-xl py-16">
          <p className="font-serif text-[1.5rem] leading-snug">Nothing on this board yet.</p>
          <p className="mt-3 text-graphite">Search the collection and save the artworks that fit the project.</p>
          <Link to="/search" className="btn btn-primary mt-6">
            Search the collection
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-8 text-[0.875rem] text-graphite">Drag the grip on an artwork to change the order.</p>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
            accessibility={{ announcements }}
          >
            <SortableContext items={pins.map((p) => p.id)} strategy={rectSortingStrategy}>
              <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-12 sm:gap-x-8 md:grid-cols-3 xl:grid-cols-4">
                {pins.map((pin) => (
                  <PinCard key={pin.id} pin={pin} onSaveNote={saveNote} onRemove={removePin} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </>
      )}
    </>
  )
}
