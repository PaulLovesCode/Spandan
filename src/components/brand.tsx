import Link from 'next/link'

/** Wordmark: a heartbeat that returns to its baseline. */
export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="Spandan home">
      <span className="grid size-9 place-items-center rounded-[0.6rem] bg-brand text-brand-ink">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className="size-5"
        >
          <path d="M3 17h5l3-7 5 14 3-7h10" />
        </svg>
      </span>
      <span className="font-display text-[1.35rem] leading-none tracking-[-0.01em]">Spandan</span>
    </Link>
  )
}
