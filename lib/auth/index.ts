import "@/lib/server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { env } from "@/lib/config/env";
import * as schema from "@/db/schema";

/**
 * Better Auth: email+password only for MVP. Sign-ups disabled; the seed
 * script (`scripts/seed.ts`) is the only way to provision users until the
 * admin UI lands. Role lives on the user row, surfaced on the session.
 */
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.APP_BASE_URL, env.BETTER_AUTH_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    // Sign-ups are off in normal runtime. The seed script sets
    // BUN_ALLOW_SEED_SIGNUP=1 in its own invocation env to provision the
    // single admin; this var must NEVER appear in `.env` / Vercel envs.
    disableSignUp: process.env.BUN_ALLOW_SEED_SIGNUP !== "1",
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh once per day
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "user", input: false },
    },
  },
  plugins: [nextCookies()],
});

export type Auth = typeof auth;
export type Session = Awaited<ReturnType<typeof auth.api.getSession>>;
