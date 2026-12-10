import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { emailOTP } from 'better-auth/plugins'
import { prisma } from './db'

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
