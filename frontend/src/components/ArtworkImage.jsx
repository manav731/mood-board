import { useState } from 'react'

// An artwork image that fades in when loaded. AIC gives us a tiny blurred
// preview (lqip): it shows while the picture downloads, and stays in its place
// if the picture can't be loaded.
// `fit="contain"` shows the whole artwork on its mat; "cover" crops to fill.
export default function ArtworkImage({ src, alt, lqip, fit = 'contain', className = '', style }) {
  const [state, setState] = useState(src ? 'loading' : 'failed') // loading | loaded | failed

  if (state === 'failed' && lqip) {
    return (
      <div style={style} role="img" aria-label={`${alt} (blurred preview)`} className={`relative ${className}`}>
        <div className="h-full w-full overflow-hidden">
          <img src={lqip} alt="" className="h-full w-full scale-110 object-cover blur-md" />
        </div>
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap bg-mat px-1.5 text-[0.75rem] text-graphite">
          Colour preview only
        </span>
      </div>
    )
  }

  if (state === 'failed') {
    return (
      <div
        style={style}
        aria-hidden={alt ? undefined : true}
        className={`flex items-center justify-center text-center text-[0.8125rem] text-graphite ${className}`}
      >
        {alt ? 'No picture available' : null}
      </div>
    )
  }

  return (
    <div style={style} className={className}>
      <div className="relative h-full w-full overflow-hidden">
        {lqip && state === 'loading' && (
          <img src={lqip} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-md" />
        )}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          data-loaded={state === 'loaded'}
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
          className={`art-img relative h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
        />
      </div>
    </div>
  )
}
