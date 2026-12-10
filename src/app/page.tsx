export default function HomePage() {
  return (
    <div className="grid gap-8">
      <section className="grid gap-4">
        <p className="inline-flex w-fit rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
          Early build · not a live medical service
        </p>
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
          AI-assisted ECG analysis, with a doctor in the loop
        </h1>
        <p className="max-w-2xl text-ink-muted">
          Spandan reads ECG reports for labs, clinics, and patients in India. It highlights what may
          need attention, states what it could not assess, and never replaces a clinician’s review.
        </p>
      </section>

      <section aria-labelledby="how-it-works" className="grid gap-4">
        <h2 id="how-it-works" className="text-xl font-semibold">
          How it works
        </h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            {
              step: '1',
              title: 'Upload',
              body: 'A lab sends an ECG file. A patient sends a clear photo of a printed report.',
            },
            {
              step: '2',
              title: 'Check quality',
              body: 'Blurred, cropped, or unreadable input is refused instead of guessed at.',
            },
            {
              step: '3',
              title: 'Review',
              body: 'A cardiologist verifies the AI-assisted analysis before anyone relies on it.',
            },
          ].map((item) => (
            <li key={item.step} className="rounded-card border border-line bg-surface p-4">
              <span className="text-xs font-semibold text-ink-muted">Step {item.step}</span>
              <h3 className="mt-1 font-medium">{item.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-card border border-triage-amber/40 bg-surface p-4">
        <h2 className="font-semibold">If this is an emergency</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Chest pain, breathlessness, fainting, or a very fast or slow heartbeat needs medical help
          now. Call 108 or go to the nearest emergency department. Do not wait for this app.
        </p>
      </section>
    </div>
  )
}
