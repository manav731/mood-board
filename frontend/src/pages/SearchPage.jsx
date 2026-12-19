import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import ArtworkImage from '../components/ArtworkImage'
import SaveToBoard from '../components/SaveToBoard'
import { ErrorMessage, Loading } from '../components/StateMessage'
import WallLabel from '../components/WallLabel'
import { useAuth } from '../lib/auth'
import { useToast } from '../lib/toast'
import { useSlowHint } from '../lib/useSlowHint'

const PAGE_SIZE = 12
const SUGGESTIONS = ['Hokusai', 'lighthouse', 'winter', 'Georgia O’Keeffe', 'gardens', 'night']
const numberFormat = new Intl.NumberFormat('en-GB')

export default function SearchPage() {
  const { request } = useAuth()
  const notify = useToast()
  // The query and page live in the URL, so results survive a refresh and the back button works.
  const [params, setParams] = useSearchParams()
  const query = params.get('q')?.trim() ?? ''
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)

  const [input, setInput] = useState(query)
  const [inputError, setInputError] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [boards, setBoards] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const slow = useSlowHint(loading)

  useEffect(() => setInput(query), [query])

  // Your boards, for the "Save to board" menus.
  useEffect(() => {
    request('/boards').then(setBoards).catch(() => setBoards([]))
  }, [request])

  // Run the search whenever the query or page in the URL changes.
  useEffect(() => {
    if (!query) {
      setResult(null)
      setError(null)
      return
    }
    const controller = new AbortController() // cancels this request if the user searches again first
    setLoading(true)
    setError(null)
    request(`/search?${new URLSearchParams({ q: query, page, limit: PAGE_SIZE })}`, { signal: controller.signal })
      .then((data) => {
        setResult(data)
        setLoading(false)
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setError(err)
        setLoading(false)
      })
    return () => controller.abort()
  }, [query, page, request, attempt])

  function submit(event) {
    event.preventDefault()
    const q = input.trim()
    if (!q) return setInputError('Type an artist, a subject or a mood.')
    if (q.length > 100) return setInputError('Keep the search under 100 characters.')
    setInputError('')
    setParams({ q })
  }

  function goToPage(next) {
    setParams({ q: query, page: String(next) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveToBoard(artwork, boardId) {
    try {
      await request(`/boards/${boardId}/pins`, { method: 'POST', body: { external_id: artwork.id } })
    } catch (err) {
      if (err.code !== 'already_pinned') throw err // already there counts as saved
    }
    // Mark it saved in the results and bump the board's count, without reloading.
    setResult((r) => ({
      ...r,
      results: r.results.map((a) => (a.id === artwork.id ? { ...a, saved_in: [...a.saved_in, boardId] } : a)),
    }))
    const board = boards.find((b) => b.id === boardId)
    notify(`Saved to ${board?.title ?? 'board'}`)
  }

  async function createBoard(title) {
    const board = await request('/boards', { method: 'POST', body: { title } })
    setBoards((current) => [board, ...(current ?? [])])
    return board
  }

  const totalPages = result?.pagination.total_pages ?? 0

  return (
    <>
      <h1 className="sr-only">Search the collection</h1>
      <form onSubmit={submit} role="search" noValidate className="border-b border-ink pb-3">
        <label htmlFor="search" className="block text-[0.9375rem] text-graphite">
          Search the Art Institute of Chicago&rsquo;s collection
        </label>
        <div className="mt-2 flex items-end gap-4">
          <input
            id="search"
            type="search"
            className="min-w-0 flex-1 bg-transparent font-serif text-[clamp(2rem,6vw,4rem)] leading-tight tracking-[-0.02em] placeholder:text-hairline focus:outline-none"
            placeholder="Artist, subject or mood"
            value={input}
            maxLength={100}
            autoFocus={!query}
            onChange={(e) => {
              setInput(e.target.value)
              setInputError('')
            }}
            aria-invalid={Boolean(inputError)}
            aria-describedby={inputError ? 'search-error' : undefined}
          />
          <button type="submit" className="btn btn-primary mb-2">
            Search
          </button>
        </div>
      </form>
      {inputError && (
        <p id="search-error" className="mt-2 text-[0.875rem] text-alarm">
          {inputError}
        </p>
      )}

      {!query && (
        <div className="py-10">
          <p className="text-graphite">Not sure where to start? Try one of these.</p>
          <ul className="mt-4 flex flex-wrap gap-3">
            {SUGGESTIONS.map((word) => (
              <li key={word}>
                <button type="button" className="btn font-serif text-[1.0625rem] italic" onClick={() => setParams({ q: word })}>
                  {word}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {query && loading && <Loading label="Searching the collection…" slow={slow} />}
      {query && !loading && error && (
        <div className="mt-10">
          <ErrorMessage error={error} onRetry={() => setAttempt((n) => n + 1)} />
        </div>
      )}

      {query && !loading && !error && result && (
        <>
          <p className="mt-5 text-[0.9375rem] text-graphite" aria-live="polite">
            {result.pagination.total === 0
              ? ''
              : `${numberFormat.format(result.pagination.total)} ${result.pagination.total === 1 ? 'artwork' : 'artworks'} with pictures for “${result.query}”. Page ${page} of ${numberFormat.format(totalPages)}.`}
          </p>

          {result.results.length === 0 ? (
            <div className="max-w-xl py-12">
              <p className="font-serif text-[1.5rem] leading-snug">
                {page > 1 ? 'No more results.' : `Nothing in the collection matches “${result.query}”.`}
              </p>
              <p className="mt-3 text-graphite">Try a broader word, an artist&rsquo;s surname, or a colour.</p>
            </div>
          ) : (
            <ul className="mt-8 columns-1 gap-x-8 sm:columns-2 md:columns-3 xl:columns-4">
              {result.results.map((art) => (
                <li key={art.id} className="mb-12 break-inside-avoid">
                  <div className="mat p-4 sm:p-5">
                    {/* The style reserves the artwork's real shape before it loads, so the grid doesn't jump. */}
                    <ArtworkImage
                      src={art.image_url}
                      alt={art.alt_text || art.title}
                      lqip={art.lqip}
                      className="w-full"
                      style={{ aspectRatio: art.width && art.height ? `${art.width} / ${art.height}` : '4 / 5' }}
                    />
                  </div>
                  <div className="mt-4 space-y-3">
                    <WallLabel title={art.title} artist={art.artist} date={art.date_display} />
                    <SaveToBoard artwork={art} boards={boards} onSave={saveToBoard} onCreateBoard={createBoard} />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {totalPages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center justify-between border-t border-hairline pt-6">
              <button type="button" className="btn" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                Previous page
              </button>
              <span className="text-[0.9375rem] text-graphite">
                {page} of {numberFormat.format(totalPages)}
              </span>
              <button type="button" className="btn" disabled={page >= totalPages} onClick={() => goToPage(page + 1)}>
                Next page
              </button>
            </nav>
          )}
        </>
      )}
    </>
  )
}
