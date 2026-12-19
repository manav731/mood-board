import { useState } from 'react'
import { useToast } from '../lib/toast'

// The AI-written "wall text" for a board, like the panel that introduces a
// room in a museum. It is clearly labelled as written by AI.
export default function WallText({ summary, pinCount, onWrite }) {
  const notify = useToast()
  const [busy, setBusy] = useState(false)
  const canWrite = pinCount >= 2

  async function write() {
    setBusy(true)
    try {
      await onWrite()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside aria-labelledby="wall-text" className="border-l border-ink pl-5 lg:pl-7">
      <h2 id="wall-text" className="font-serif text-[1.125rem] italic">
        Wall text
      </h2>
      {summary ? (
        <p className={`mt-2 font-serif text-[1.25rem] leading-[1.5] ${busy ? 'opacity-50' : ''}`}>{summary}</p>
      ) : (
        <p className="mt-2 text-[0.9375rem] text-graphite">
          {canWrite
            ? 'A short description of the board’s mood, written by AI from its artworks and your notes.'
            : 'Pin at least two artworks and AI can describe the board’s mood here.'}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-graphite">
        {canWrite && (
          <button type="button" className="link text-ink" onClick={write} disabled={busy}>
            {busy ? 'Writing…' : summary ? 'Rewrite' : 'Write wall text'}
          </button>
        )}
        {summary && <span>Written by AI. Check it before you share.</span>}
      </div>
    </aside>
  )
}
