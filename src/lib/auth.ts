import { mcp } from '@better-auth/mcp'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { jwt } from 'better-auth/plugins'
import { db } from '@/db'
import * as schema from '@/db/schema'
import { createGroup, personalGroupName } from './groups'
import { assertValidInviteCode } from './invite-code'

const baseURL = process.env.BETTER_AUTH_URL
if (!baseURL) throw new Error('BETTER_AUTH_URL is not set')

export const issuer = baseURL
export const mcpResource = `${issuer}/api/mcp`

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      console.info(`[password-reset] ${user.email} ${url}`)
    },
  },
  session: {
    expiresIn: 365 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  advanced: { database: { generateId: 'uuid' } },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          createGroup(user.id, personalGroupName(user.name))
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email') {
        assertValidInviteCode(ctx.body?.inviteCode, process.env.INVITE_CODE)
      }
    }),
  },
  plugins: [
    jwt({ jwt: { issuer } }),
    mcp({
      loginPage: '/login',
      consentPage: '/oauth/consent',
      resource: mcpResource,
      scopes: ['offline_access'],
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
    }),
    nextCookies(),
  ],
})
