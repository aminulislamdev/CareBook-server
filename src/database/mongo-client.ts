import { MongoClient, type Db, type MongoClientOptions } from "mongodb";
import { env } from "../config/env.ts";
import { logger } from "../lib/logger.ts";

const CLIENT_OPTIONS: MongoClientOptions = {
  appName: "forcarebook-api",
  maxPoolSize: 5,
  minPoolSize: 0,
  maxIdleTimeMS: 30_000,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 10_000,
  socketTimeoutMS: 30_000,
  waitQueueTimeoutMS: 10_000,
  retryWrites: true
};

const PING_TIMEOUT_MS = 2_000;

let client: MongoClient | null = null;
let clientPromise: Promise<MongoClient> | null = null;

function getConfig(): { uri: string; dbName: string } {
  if (env.mongodbUri === undefined || env.mongodbDbName === undefined) {
    throw new Error("MongoDB is not configured: set MONGODB_URI and MONGODB_DB_NAME.");
  }

  return { uri: env.mongodbUri, dbName: env.mongodbDbName };
}

export function isMongoConfigured(): boolean {
  return env.mongodbUri !== undefined && env.mongodbDbName !== undefined;
}

/**
 * Returns one cached client per process. Serverless instances reuse it
 * across invocations; a long-running server connects once at startup.
 */
export async function connectDb(): Promise<MongoClient> {
  if (clientPromise !== null) {
    return clientPromise;
  }

  const { uri } = getConfig();
  const candidate = new MongoClient(uri, CLIENT_OPTIONS);

  const promise = candidate
    .connect()
    .then((connected) => {
      client = connected;
      logger.info("MongoDB connected");
      return connected;
    })
    .catch(async (error: unknown) => {
      clientPromise = null;
      await candidate.close().catch(() => undefined);
      throw error;
    });

  clientPromise = promise;
  return promise;
}

export async function getDb(): Promise<Db> {
  const { dbName } = getConfig();
  const connected = await connectDb();
  return connected.db(dbName);
}

/** Readiness check. Returns a boolean only - never connection details. */
export async function pingDb(timeoutMs = PING_TIMEOUT_MS): Promise<boolean> {
  if (!isMongoConfigured()) {
    return false;
  }

  let timer: NodeJS.Timeout | undefined;

  try {
    const db = await getDb();
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("MongoDB ping timed out")), timeoutMs);
      timer.unref();
    });

    await Promise.race([db.command({ ping: 1 }), timeout]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/** Idempotent shutdown. Pending connections are awaited before closing. */
export async function closeDb(): Promise<void> {
  const pending = clientPromise;
  clientPromise = null;

  if (pending !== null) {
    try {
      await pending;
    } catch {
      // A failed connection has nothing left to close.
    }
  }

  const current = client;
  client = null;

  if (current !== null) {
    await current.close();
    logger.info("MongoDB connection closed");
  }
}
