import { randomUUID } from 'node:crypto'
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const bucket = process.env.S3_BUCKET ?? 'spandan-dev'
const region = process.env.S3_REGION ?? 'ap-south-1'

let client: S3Client | null = null

function s3(): S3Client {
  if (!process.env.S3_ENDPOINT) throw new Error('S3_ENDPOINT is not configured')
  client ??= new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region,
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
    },
  })
  return client
}

/** Object keys are a UUID plus an extension, so a leaked key names no person. */
export function newStorageKey(extension: string): string {
  if (!/^[a-z0-9]{2,5}$/.test(extension)) throw new Error('Invalid storage extension')
  return `${randomUUID()}.${extension}`
}

async function ensureBucket(): Promise<void> {
  const api = s3()
  try {
    await api.send(new HeadBucketCommand({ Bucket: bucket }))
  } catch (error) {
    if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) {
      throw error
    }
    await api.send(new CreateBucketCommand({ Bucket: bucket }))
  }
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await ensureBucket()
  const sse = process.env.S3_SSE === 'off' ? undefined : 'AES256'
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      // Dev SeaweedFS cannot do SSE-S3; production must leave this at AES256.
      ...(sse ? { ServerSideEncryption: sse as 'AES256' } : {}),
    }),
  )
}

export async function signedReadUrl(key: string): Promise<string> {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: 300,
  })
}

/** S3 delete is idempotent: a missing key is a success. */
export async function deleteObject(key: string): Promise<void> {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
}

export async function getObject(key: string): Promise<Buffer> {
  const response = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }))
  if (!response.Body) throw new Error('Storage returned an empty object')
  return Buffer.from(await response.Body.transformToByteArray())
}
