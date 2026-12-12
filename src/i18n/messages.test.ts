import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isDraftLocale, LOCALES } from './config'

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    const dotted = prefix ? `${prefix}.${k}` : k
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, dotted))
    } else {
      keys.push(dotted)
    }
  }
  return keys.sort()
}

describe('i18n message catalogs', () => {
  const messagesDir = path.resolve(process.cwd(), 'src/messages')

  it('has all 6 locale files with identical key sets to en.json', () => {
    const enRaw = fs.readFileSync(path.join(messagesDir, 'en.json'), 'utf8')
    const enKeys = collectKeys(JSON.parse(enRaw) as Record<string, unknown>)

    for (const locale of LOCALES) {
      const filePath = path.join(messagesDir, `${locale}.json`)
      expect(fs.existsSync(filePath), `Missing locale file: ${locale}.json`).toBe(true)
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>
      const keys = collectKeys(data)
      expect(keys, `Key mismatch in ${locale}.json`).toEqual(enKeys)
    }
  })

  it('marks only bn, ta, te, mr as draft locales', () => {
    expect(isDraftLocale('en')).toBe(false)
    expect(isDraftLocale('hi')).toBe(false)
    expect(isDraftLocale('bn')).toBe(true)
    expect(isDraftLocale('ta')).toBe(true)
    expect(isDraftLocale('te')).toBe(true)
    expect(isDraftLocale('mr')).toBe(true)
  })
})
