import { useEffect, useId, useRef, useState } from 'react'

// "Save to board" button with a small menu of your boards. Boards that already
// hold this artwork are marked Saved. You can also make a new board from here.
export default function SaveToBoard({ artwork, boards, onSave, onCreateBoard }) {
  const [open, setOpen] = useState(false)
  const [busyBoard, setBusyBoard] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [error, setError] = useState('')
  const wrapperRef = useRef(null)
  const menuId = useId()
  const savedCount = artwork.saved_in.length

  // Close on Escape or a click outside the menu.
  useEffect(() => {
    if (!open) return
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    function onPointer(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  async function save(board) {
    setBusyBoard(board.id)
    setError('')
    try {
      await onSave(artwork, board)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyBoard(null)
    }
  }

  async function createAndSave(event) {
    event.preventDefault()
    const title = newTitle.trim()
    if (!title) return setError('Give the new board a title.')
    setBusyBoard('new')
    setError('')
    try {
      const board = await onCreateBoard(title)
      await onSave(artwork, board)
      setNewTitle('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyBoard(null)
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        className={`btn min-h-9 px-3 text-[0.875rem] ${savedCount ? 'border-gallery text-gallery hover:bg-gallery hover:text-mat' : ''}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        {savedCount ? `Saved to ${savedCount === 1 ? '1 board' : `${savedCount} boards`}` : 'Save to board'}
      </button>

      {open && (
        <div
          id={menuId}
          className="animate-settle absolute left-0 top-full z-30 mt-2 w-72 border border-hairline bg-mat p-2 shadow-[0_18px_40px_-18px_rgb(40_30_20/0.5)]"
        >
          {boards === null ? (
            <p className="p-2 text-[0.875rem] text-graphite">Loading your boards…</p>
          ) : (
            boards.length > 0 && (
              <ul className="max-h-60 overflow-y-auto">
                {boards.map((board) => {
                  const saved = artwork.saved_in.includes(board.id)
                  return (
                    <li key={board.id}>
                      <button
                        type="button"
                        disabled={saved || busyBoard !== null}
                        onClick={() => save(board)}
                        className="flex w-full items-center justify-between gap-3 px-2 py-2 text-left text-[0.9375rem] hover:bg-wall disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <span className="truncate font-serif text-[1.0625rem]">{board.title}</span>
                        <span className={`shrink-0 text-[0.8125rem] ${saved ? 'text-gallery' : 'text-graphite'}`}>
                          {saved ? 'Saved' : busyBoard === board.id ? 'Saving…' : 'Save'}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          )}

          <form onSubmit={createAndSave} className="mt-1 border-t border-hairline px-2 pb-1 pt-3">
            <label htmlFor={`${menuId}-new`} className="block text-[0.8125rem] text-graphite">
              {boards?.length ? 'Or save to a new board' : 'Save to a new board'}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id={`${menuId}-new`}
                className="field min-h-9 min-w-0 py-1 text-[0.875rem]"
                placeholder="Board title"
                maxLength={80}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <button type="submit" className="btn min-h-9 shrink-0 px-3 text-[0.875rem]" disabled={busyBoard !== null}>
                {busyBoard === 'new' ? 'Saving…' : 'Create'}
              </button>
            </div>
          </form>

          {error && (
            <p role="alert" className="px-2 pt-2 text-[0.8125rem] text-alarm">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
