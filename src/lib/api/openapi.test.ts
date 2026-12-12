import { describe, expect, it } from 'vitest'
import { openApiDocument } from './openapi'

describe('published OpenAPI document', () => {
  it('describes both v1 endpoints and the bearer key', () => {
    const doc = openApiDocument() as {
      openapi: string
      info: { description: string }
      components: { securitySchemes: { ApiKeyAuth: { type: string; scheme: string } } }
      paths: Record<string, unknown>
    }

    expect(doc.openapi).toBe('3.1.0')
    expect(Object.keys(doc.paths).sort()).toEqual(['/studies', '/studies/{id}'])
    expect(doc.components.securitySchemes.ApiKeyAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    })
    expect(doc.info.description).toContain('Idempotency-Key')
    expect(doc.info.description).toContain('60 submissions/min')
  })
})
