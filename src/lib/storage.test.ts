import { describe, expect, it } from 'vitest'
import { newStorageKey } from './storage'

describe('storage keys', () => {
  it('are a UUID plus a safe extension and never contain identifiers', () => {
    const key = newStorageKey('jpg')
    expect(key).toMatch(/^[0-9a-f-]{36}\.jpg$/)
    expect(key).not.toMatch(/patient|report|synthetic|@/i)
    expect(newStorageKey('jpg')).not.toBe(key)
  })

  it('refuses an unsafe extension', () => {
    expect(() => newStorageKey('../secret')).toThrow()
  })
})
