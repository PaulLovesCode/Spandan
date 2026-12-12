/**
 * The published v1 contract. It is built from this module on every request so
 * the served document cannot drift from the code that owns it.
 */
export function openApiDocument(): Record<string, unknown> {
  const error = {
    type: 'object',
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', example: 'unsupported_format' },
          message: { type: 'string' },
        },
      },
    },
  }

  const study = {
    type: 'object',
    required: ['id', 'status', 'inputType', 'createdAt', 'report'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      status: {
        type: 'string',
        enum: ['uploaded', 'processing', 'quality_checked', 'analysed', 'failed'],
      },
      inputType: { type: 'string', enum: ['pdf', 'image', 'wfdb', 'csv', 'xml_scp', 'dicom'] },
      quality: { type: ['object', 'null'], additionalProperties: true },
      createdAt: { type: 'string', format: 'date-time' },
      report: {
        oneOf: [
          { type: 'null' },
          {
            type: 'object',
            properties: {
              status: { type: 'string', enum: ['draft', 'ai_only', 'verified'] },
              triageLevel: { type: 'string', enum: ['red', 'amber', 'green', 'unknown'] },
            },
          },
        ],
      },
    },
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Spandan Lab API',
      version: '1.0.0',
      description:
        'AI-assisted ECG analysis for labs in India. Decision support only: a report needs a doctor to review it before anyone may treat it as verified. Every POST needs an Idempotency-Key header; replaying the same key returns the original response with Idempotent-Replayed: true and creates nothing. Rate limits per key: 60 submissions/min and 600 reads/min; a 429 carries Retry-After. Errors carry a stable code and a human message. A lab submission must include the consent version it holds for that patient.',
    },
    servers: [{ url: '/api/v1' }],
    security: [{ ApiKeyAuth: [] }],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'http',
          scheme: 'bearer',
          description:
            'Send the key from the lab developer page as `Authorization: Bearer spd_...`. It is shown once at creation and can be revoked immediately.',
        },
      },
      schemas: { Study: study, Error: error },
    },
    paths: {
      '/studies': {
        post: {
          summary: 'Submit one ECG file for analysis',
          description:
            'Multipart form. One file per request; bulk is a client-side loop. The patient is matched by patientRef inside the key organisation, and created only when no patient has that reference.',
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['file', 'patientRef', 'patientName', 'consentVersion'],
                  properties: {
                    file: { type: 'string', format: 'binary' },
                    patientRef: { type: 'string', description: 'Lab accession or patient id' },
                    patientName: { type: 'string' },
                    ageYears: { type: 'integer', minimum: 0, maximum: 130 },
                    sex: { type: 'string', enum: ['female', 'male', 'other', 'unknown'] },
                    consentVersion: {
                      type: 'string',
                      description:
                        'The consent version the lab holds for this patient; the submission attests it.',
                    },
                  },
                },
              },
            },
          },
          parameters: [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: true,
              schema: { type: 'string', minLength: 8, maxLength: 128 },
            },
          ],
          responses: {
            '201': {
              description: 'Study accepted and queued.',
              headers: {
                'Idempotent-Replayed': {
                  schema: { type: 'string', enum: ['true'] },
                  description: 'Present when this is a replay.',
                },
              },
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { data: { $ref: '#/components/schemas/Study' } },
                  },
                },
              },
            },
            '400': {
              description: 'Missing or invalid field.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '401': {
              description: 'Missing, invalid, or revoked key.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '403': {
              description: 'Key lacks studies:write.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '409': {
              description: 'Idempotency key reused with a different request, or still processing.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '413': {
              description: 'File exceeds 20 MB.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '415': {
              description: 'Unsupported file type.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '422': {
              description: 'PDF is encrypted or unreadable.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '429': {
              description: 'Rate limited. Retry after the Retry-After header.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '503': {
              description: 'Storage unavailable. Retry.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
          },
        },
      },
      '/studies/{id}': {
        get: {
          summary: 'Read study status',
          description:
            'Status, quality result, and the latest report state. A study in another organisation returns 404.',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: {
            '200': {
              description: 'Study found.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { data: { $ref: '#/components/schemas/Study' } },
                  },
                },
              },
            },
            '401': {
              description: 'Missing, invalid, or revoked key.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '403': {
              description: 'Key lacks studies:read.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '404': {
              description: 'No such study for this key.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
            '429': {
              description: 'Rate limited. Retry after the Retry-After header.',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
            },
          },
        },
      },
    },
  }
}
