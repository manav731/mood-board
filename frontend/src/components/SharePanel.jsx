import { useState } from 'react'
import { useToast } from '../lib/toast'

// Turn the public read-only link on or off, and copy it.
export default function SharePanel({ token, onShare, onUnshare }) {
  const notify = useToast()
  const [busy, setBusy] = useState(false)
  const link = token ? `${window.location.origin}/s/${token}` : ''

  async function run(action, doneMessage) {
    setBusy(true)
    try {
      await action()
      notify(doneMessage)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      notify('Link copied')
    } catch {
      notify('Copy didn’t work. Select the link and copy it yourself.', 'error')
    }
  }

  if (!token) {
    return (
      <div>
        <button type="button" className="link text-[0.9375rem]" disabled={busy} onClick={() => run(onShare, 'Sharing is on')}>
          {busy ? 'Making a link…' : 'Share a read-only link'}
        </button>
      </div>
    )
  }

  return (
    <div className="animate-settle max-w-xl space-y-2">
      <label htmlFor="share-link" className="block text-[0.875rem] text-graphite">
        Anyone with this link can see the board, its artworks and notes. They can&rsquo;t change anything.
      </label>
      <div className="flex gap-2">
        <input id="share-link" readOnly value={link} className="field min-w-0 text-[0.875rem]" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn shrink-0" onClick={copy}>
          Copy link
        </button>
      </div>
      <button type="button" className="link text-[0.875rem] text-graphite" disabled={busy} onClick={() => run(onUnshare, 'Sharing is off. The old link no longer works.')}>
        {busy ? 'Turning off…' : 'Stop sharing'}
      </button>
    </div>
  )
}
