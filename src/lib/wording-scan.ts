import { findWordingViolations } from './wording'

export type WordingFinding = {
  /** File or surface name, e.g. `src/messages/hi.json`. */
  source: string
  /** Dotted key, e.g. `consumer.result`. */
  path: string
  why: string[]
}

/**
 * Walks a message catalog and reports every forbidden consumer phrase with the
 * file and key, so CI can say exactly where the wording came from (T-018).
 */
export function scanMessageFiles(files: { source: string; data: unknown }[]): WordingFinding[] {
  const findings: WordingFinding[] = []

  const walk = (value: unknown, source: string, path: string) => {
    if (typeof value === 'string') {
      const why = findWordingViolations(value)
      if (why.length > 0) findings.push({ source, path, why })
      return
    }
    if (Array.isArray(value)) {
      value.forEach((entry, index) => walk(entry, source, `${path}[${index}]`))
      return
    }
    if (value && typeof value === 'object') {
      for (const [key, entry] of Object.entries(value)) {
        walk(entry, source, path ? `${path}.${key}` : key)
      }
    }
  }

  for (const file of files) walk(file.data, file.source, '')
  return findings
}
