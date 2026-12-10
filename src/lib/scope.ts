import type { Prisma } from '@prisma/client'
import { prisma } from './db'

export type ScopedTx = Prisma.TransactionClient

/**
 * Runs work with the Postgres session variable that row-level security reads.
 * Every query on a PHI table must go through this (directly or via a caller
 * that already opened a scope). The base `prisma` client has no org context,
 * so RLS returns zero rows there by design.
 */
export async function withOrg<T>(orgId: string, fn: (tx: ScopedTx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_org', ${orgId}, true)`
    return fn(tx)
  })
}
