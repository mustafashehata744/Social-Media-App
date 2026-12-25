import { useState } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  src: string
  alt: string
  className?: string
  wrapperClassName?: string
}

/** Fades a photo in over its placeholder, so pictures settle in instead of popping mid-scroll. */
export default function Photo({ src, alt, className, wrapperClassName }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  return (
    <span className={cn('block overflow-hidden', state === 'loading' && 'skeleton', wrapperClassName)}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setState('ready')}
        onError={() => setState('failed')}
        className={cn(
          'transition-[opacity,transform] duration-500 ease-out',
          state === 'ready' ? 'scale-100 opacity-100' : 'scale-[1.03] opacity-0',
          className,
        )}
      />
    </span>
  )
}
