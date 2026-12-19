import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ArtworkImage from '../components/ArtworkImage'
import BoardForm from '../components/BoardForm'
import { ErrorMessage, Loading } from '../components/StateMessage'
import { sizedImage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useSlowHint } from '../lib/useSlowHint'

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Up to four artworks, cropped into a 2x2 cover. Empty slots stay as bare mat.
function Cover({ images }) {
  return (
    <div className="mat grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1.5 p-1.5">
      {[0, 1, 2, 3].map((slot) =>
        images[slot] ? (
          <ArtworkImage key={slot} src={sizedImage(images[slot], 400)} alt="" fit="cover" className="bg-wall" />
        ) : (
          <div key={slot} className="bg-wall/60" />
        ),
      )}
    </div>
  )
}

export default function BoardsPage() {
  const { request } = useAuth()
  const navigate = useNavigate()
  const [boards, setBoards] = useState(null)
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(false)
  const slow = useSlowHint(boards === null && !error)

  const load = useCallback(() => {
    setError(null)
    setBoards(null)
    request('/boards').then(setBoards).catch(setError)
  }, [request])

  useEffect(load, [load])

  async function createBoard(values) {
    const board = await request('/boards', { method: 'POST', body: values })
    navigate(`/boards/${board.id}`)
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-hairline pb-6">
        <h1 className="font-serif text-[clamp(2.5rem,6vw,4.25rem)] leading-none tracking-[-0.02em]">Your boards</h1>
        {!creating && boards?.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            New board
          </button>
        )}
      </div>

      {creating && (
        <section aria-labelledby="new-board" className="animate-settle border-b border-hairline py-8">
          <h2 id="new-board" className="mb-5 font-serif text-[1.75rem]">
            New board
          </h2>
          <BoardForm
            submitLabel="Create board"
            busyLabel="Creating…"
            onSubmit={createBoard}
            onCancel={() => setCreating(false)}
          />
        </section>
      )}

      {error && (
        <div className="mt-10">
          <ErrorMessage error={error} onRetry={load} />
        </div>
      )}
      {!error && boards === null && <Loading label="Loading your boards…" slow={slow} />}

      {boards?.length === 0 && !creating && (
        <div className="max-w-xl py-16">
          <p className="font-serif text-[1.5rem] leading-snug">You don&rsquo;t have any boards yet.</p>
          <p className="mt-3 text-graphite">
            Make a board for a project, then fill it with artworks from the collection.
          </p>
          <button type="button" className="btn btn-primary mt-6" onClick={() => setCreating(true)}>
            Create your first board
          </button>
        </div>
      )}

      {boards?.length > 0 && (
        <ul className="mt-10 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <li key={board.id}>
              <Link to={`/boards/${board.id}`} className="group block">
                <Cover images={board.cover_images} />
                <h2 className="mt-4 font-serif text-[1.5rem] leading-tight group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                  {board.title}
                </h2>
              </Link>
              {board.description && <p className="mt-1.5 line-clamp-2 text-[0.9375rem] text-graphite">{board.description}</p>}
              <p className="mt-2 text-[0.8125rem] text-graphite">
                {board.pin_count === 1 ? '1 artwork' : `${board.pin_count} artworks`}, made{' '}
                {dateFormat.format(new Date(board.created_at))}
                {board.share_token && ', shared'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
