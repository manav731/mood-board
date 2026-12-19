// Shared look for loading, empty and error states.
export function Loading({ label = 'Loading…', slow = false }) {
  return (
    <div role="status" className="py-16 text-graphite">
      <p>{label}</p>
      {slow && (
        <p className="mt-2 max-w-md text-[0.875rem]">
          The server sleeps when nobody has used it for a while. Waking it up can take up to a minute.
        </p>
      )}
    </div>
  )
}

export function ErrorMessage({ error, onRetry }) {
  return (
    <div role="alert" className="max-w-xl border-l-2 border-alarm py-2 pl-4">
      <p>{error?.message || 'Something went wrong.'}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="link mt-2 text-[0.9375rem]">
          Try again
        </button>
      )}
    </div>
  )
}
