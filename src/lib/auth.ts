import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { toNodeHandler } from "better-auth/node";
import { jwt } from "better-auth/plugins/jwt";
import { env } from "../config/env.ts";
import { connectDb, getDb } from "../database/mongo-client.ts";

/**
 * Session policy from WORKFLOW.md section 11 (UR-SEC-01).
 * Absolute lifetime is 12 hours; activity refreshes the session every 5 minutes.
 */
export const SESSION_POLICY = {
  absoluteSeconds: 12 * 60 * 60,
  updateAgeSeconds: 5 * 60
} as const;

async function createAuth() {
  if (env.betterAuthSecret === undefined) {
    throw new Error("BETTER_AUTH_SECRET is required to initialize authentication.");
  }

  const [db, client] = await Promise.all([getDb(), connectDb()]);

  return betterAuth({
    database: mongodbAdapter(db, { client }),
    secret: env.betterAuthSecret,
    ...(env.betterAuthUrl === undefined ? {} : { baseURL: env.betterAuthUrl }),
    trustedOrigins: [env.frontendUrl],
    emailAndPassword: { enabled: true },
    session: {
      expiresIn: SESSION_POLICY.absoluteSeconds,
      updateAge: SESSION_POLICY.updateAgeSeconds
    },
    plugins: [jwt()]
  });
}

type AuthInstance = Awaited<ReturnType<typeof createAuth>>;

let authPromise: Promise<AuthInstance> | null = null;
let handlerPromise: Promise<ReturnType<typeof toNodeHandler>> | null = null;

/** Lazily creates one Better Auth instance per process. */
export function getAuth(): Promise<AuthInstance> {
  authPromise ??= createAuth().catch((error: unknown) => {
    authPromise = null;
    throw error;
  });

  return authPromise;
}

/** Node/Express request handler for /api/auth/*. */
export function getAuthHandler(): Promise<ReturnType<typeof toNodeHandler>> {
  handlerPromise ??= getAuth()
    .then((auth) => toNodeHandler(auth))
    .catch((error: unknown) => {
      handlerPromise = null;
      throw error;
    });

  return handlerPromise;
}
