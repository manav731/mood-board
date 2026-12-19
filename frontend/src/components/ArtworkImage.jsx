import { useState } from 'react'

// An artwork image that fades in when loaded. If AIC gave us a tiny blurred
// preview (lqip), it shows underneath while the real image downloads.
// `fit="contain"` shows the whole artwork on its mat; "cover" crops to fill.
export default function ArtworkImage({ src, alt, lqip, fit = 'contain', className = '', style }) {
  const [state, setState] = useState('loading') // loading | loaded | failed

  if (state === 'failed') {
    return (
      <div
        style={style}
        aria-hidden={alt ? undefined : true}
        className={`flex items-center justify-center text-center text-[0.8125rem] text-graphite ${className}`}
      >
        Image unavailable
      </div>
    )
  }

  return (
    <div style={style} className={`relative overflow-hidden ${className}`}>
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
  )
}
