import Link from 'next/link'
import { Icon } from '@/components/icons'

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-xl justify-items-start gap-4 py-6">
      <p className="eyebrow">404</p>
      <h1 className="display text-4xl tracking-[-0.02em]">Page not found</h1>
      <p className="max-w-md text-sm leading-relaxed text-ink-muted">
        The page you asked for does not exist, or you do not have access to it.
      </p>
      <Link href="/" className="btn btn-secondary">
        Go to the home page
        <Icon name="arrow-right" className="size-4" />
      </Link>
    </div>
  )
}
