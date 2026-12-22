import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ArtworkImage from '../components/ArtworkImage'
import { ErrorMessage, Loading } from '../components/StateMessage'
import WallLabel from '../components/WallLabel'
import { api } from '../lib/api'
import { useSlowHint } from '../lib/useSlowHint'

// Public, read-only view of a shared board. No login, no editing.
export default function SharedBoardPage() {
  const { token } = useParams()
  const [board, setBoard] = useState(null)
  const [error, setError] = useState(null)
  const slow = useSlowHint(!board && !error)

  const load = useCallback(() => {
    setError(null)
    api(`/public/boards/${encodeURIComponent(token)}`).then(setBoard).catch(setError)
  }, [token])

  useEffect(load, [load])

  return (
    <div className="mx-auto min-h-dvh max-w-[1320px] px-5 pb-24 pt-8 sm:px-8">
      <p className="font-serif text-[1.6rem] italic leading-none">
        <Link to="/">Mood Board</Link>
      </p>

      <main className="mt-12">
        {error &&
          (error.status === 404 || error.status === 400 ? (
            <div className="max-w-xl">
              <h1 className="font-serif text-[2rem]">This board isn&rsquo;t shared</h1>
              <p className="mt-3 text-graphite">The link may be wrong, or its owner has stopped sharing it.</p>
            </div>
          ) : (
            <ErrorMessage error={error} onRetry={load} />
          ))}

        {!board && !error && <Loading label="Loading board…" slow={slow} />}

        {board && (
          <>
            <header className="grid gap-10 border-b border-hairline pb-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
              <div>
                <h1 className="font-serif text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.95] tracking-[-0.025em] [overflow-wrap:anywhere]">
                  {board.title}
                </h1>
                {board.description && (
                  <p className="mt-5 max-w-[52ch] text-[1.0625rem] leading-relaxed text-graphite">{board.description}</p>
                )}
                <p className="mt-6 text-[0.9375rem] text-graphite">
                  {board.pin_count === 1 ? '1 artwork' : `${board.pin_count} artworks`}. Shared read-only.
                </p>
              </div>
              {board.mood_summary && (
                <aside aria-labelledby="wall-text" className="border-l border-ink pl-5 lg:pl-7">
                  <h2 id="wall-text" className="font-serif text-[1.125rem] italic">
                    Wall text
                  </h2>
                  <p className="mt-2 font-serif text-[1.25rem] leading-[1.5]">{board.mood_summary}</p>
                  <p className="mt-3 text-[0.8125rem] text-graphite">Written by AI.</p>
                </aside>
              )}
            </header>

            {board.pins.length === 0 ? (
              <p className="py-16 text-graphite">This board has no artworks yet.</p>
            ) : (
              <ul className="mt-10 grid grid-cols-2 gap-x-5 gap-y-12 sm:gap-x-8 md:grid-cols-3 xl:grid-cols-4">
                {board.pins.map((pin) => (
                  <li key={`${pin.title}-${pin.image_url}`}>
                    <div className="mat">
                      <ArtworkImage src={pin.image_url} alt={pin.alt_text || pin.title} lqip={pin.lqip} className="aspect-[4/5] p-5 sm:p-6" />
                    </div>
                    <div className="mt-4">
                      <WallLabel title={pin.title} artist={pin.artist} date={pin.date_display} />
                      {pin.note && (
                        <p className="mt-3 whitespace-pre-line border-l border-hairline pl-3 text-[0.9375rem] leading-relaxed">
                          {pin.note}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>

      <footer className="mt-20 border-t border-hairline pt-5 text-[0.8125rem] text-graphite">
        Artworks from the Art Institute of Chicago public API. Pictures from Wikimedia Commons.{' '}
        <Link to="/register" className="link">
          Make your own board
        </Link>
      </footer>
    </div>
  )
}
