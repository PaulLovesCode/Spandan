export default function NotFound() {
  return (
    <div className="rounded-card border border-line bg-surface p-6">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-ink-muted">
        The page you asked for does not exist, or you do not have access to it.
      </p>
    </div>
  )
}
