import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { emailOTP } from 'better-auth/plugins'
import { prisma } from './db'
import { withOrg } from './scope'
import { writeAudit } from './audit'
import { provisionConsumerWorkspace } from './provision'

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  emailAndPassword: { enabled: false },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 30,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
    customRules: {
      '/sign-in/email-otp': { window: 60, max: 5 },
      '/email-otp/send-verification-otp': { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          try {
            // shortcut: self-serve users become consumers; invited staff need the
            // invitation flow so they join an existing org instead (T-003 email provider).
            await provisionConsumerWorkspace({ id: user.id, name: user.name })
          } catch {
            console.error('[auth] could not provision a consumer workspace')
          }
        },
      },
    },
    session: {
      create: {
        after: async (session) => {
          try {
            const membership = await prisma.membership.findFirst({
              where: { userId: session.userId },
            })
            if (!membership) return
            await withOrg(membership.orgId, (tx) =>
              writeAudit(
                tx,
                { orgId: membership.orgId, userId: session.userId },
                {
                  action: 'auth.login',
                  targetType: 'session',
                  targetId: session.id,
                  ip: session.ipAddress ?? null,
                  userAgent: session.userAgent ?? null,
                },
              ),
            )
          } catch {
            // Never echo identifiers from a failed audit write.
            console.error('[audit] could not write login event')
          }
        },
      },
    },
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      async sendVerificationOTP({ email, otp, type }) {
        // shortcut: dev-only delivery, swap for an email provider before any real user (T-003).
        if (process.env.NODE_ENV === 'production') {
          throw new Error('Email OTP delivery is not configured')
        }
        console.info(`[auth] ${type} code for ${email}: ${otp}`)
      },
    }),
  ],
})
