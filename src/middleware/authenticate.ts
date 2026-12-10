import type { IncomingHttpHeaders } from "node:http";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../lib/auth.ts";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.ts";
import {
  userProfileRepository,
  type UserProfileDocument,
  type UserRole
} from "../modules/identity/identity.model.ts";

/** Idle limits from UR-SEC-01. */
export const IDLE_MS_BY_ROLE: Record<UserRole, number> = {
  patient: 30 * 60_000,
  doctor: 30 * 60_000, // ASSUMPTION: UR-SEC-01 does not specify a doctor limit yet.
  clinic: 15 * 60_000,
  admin: 15 * 60_000
};

export type AuthenticatedUser = {
  id: string;
  role: UserRole;
  status: UserProfileDocument["status"];
  clinicId: string | null;
  verificationState: UserProfileDocument["verificationState"];
};

export type SessionView = {
  userId: string;
  updatedAt: Date;
  expiresAt: Date;
};

export type SessionReader = (headers: IncomingHttpHeaders) => Promise<SessionView | null>;

export type AuthenticateDependencies = {
  readSession?: SessionReader;
  findProfile?: (userId: string) => Promise<UserProfileDocument | null>;
  now?: () => Date;
};

export function isIdleExpired(role: UserRole, lastActivityAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - lastActivityAt.getTime() > IDLE_MS_BY_ROLE[role];
}

export function isSessionExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

/** Reads the session without refreshing it, so idle checks cannot extend themselves. */
const readSessionFromAuth: SessionReader = async (headers) => {
  const auth = await getAuth();
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(headers),
    query: { disableRefresh: true }
  });

  if (session === null) {
    return null;
  }

  return {
    userId: session.user.id,
    updatedAt: session.session.updatedAt,
    expiresAt: session.session.expiresAt
  };
};

/**
 * Single place that turns a session into an authenticated principal:
 * session validity, absolute expiry, linked profile, account status, idle policy.
 */
export async function resolveAuthenticatedUser(
  headers: IncomingHttpHeaders,
  dependencies: AuthenticateDependencies = {}
): Promise<AuthenticatedUser> {
  const readSession = dependencies.readSession ?? readSessionFromAuth;
  const findProfile = dependencies.findProfile ?? userProfileRepository.findById;
  const now = (dependencies.now ?? (() => new Date()))();

  const session = await readSession(headers);
  if (session === null) {
    throw new UnauthorizedError();
  }

  if (isSessionExpired(session.expiresAt, now)) {
    throw new UnauthorizedError("Your session has expired. Sign in again.");
  }

  const profile = await findProfile(session.userId);
  if (profile === null) {
    throw new UnauthorizedError("Your account profile is not provisioned.");
  }

  if (profile.status !== "active") {
    throw new ForbiddenError("Your account is not active.");
  }

  if (isIdleExpired(profile.role, session.updatedAt, now)) {
    throw new UnauthorizedError("Your session has expired. Sign in again.");
  }

  return {
    id: profile._id,
    role: profile.role,
    status: profile.status,
    clinicId: profile.clinicId ?? null,
    verificationState: profile.verificationState
  };
}

export function createAuthenticate(dependencies: AuthenticateDependencies = {}): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    resolveAuthenticatedUser(req.headers, dependencies)
      .then((user) => {
        req.user = user;
        next();
      })
      .catch(next);
  };
}

export const authenticate = createAuthenticate();
