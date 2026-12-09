type NodeEnv = "development" | "test" | "production";

const NODE_ENV_VALUES: readonly NodeEnv[] = ["development", "test", "production"];
const MIN_SECRET_LENGTH = 32;

export class EnvironmentError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(
      `Invalid environment configuration:\n${issues.map((issue) => `  - ${issue}`).join("\n")}\n` +
        "Copy apps/api/.env.example to apps/api/.env and fill the required values."
    );
    this.name = "EnvironmentError";
    this.issues = issues;
  }
}

const issues: string[] = [];

function readValue(name: string): string | undefined {
  const raw = process.env[name];
  if (raw === undefined) {
    return undefined;
  }

  const value = raw.trim();
  return value.length > 0 ? value : undefined;
}

function parseNodeEnv(): NodeEnv {
  const value = readValue("NODE_ENV");
  if (value === undefined) {
    return "development";
  }

  if (!NODE_ENV_VALUES.includes(value as NodeEnv)) {
    issues.push(`NODE_ENV must be one of: ${NODE_ENV_VALUES.join(", ")}. Received "${value}".`);
    return "development";
  }

  return value as NodeEnv;
}

const nodeEnv = parseNodeEnv();
const isProduction = nodeEnv === "production";

function parsePort(): number {
  const value = readValue("PORT");
  if (value === undefined) {
    return 8000;
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    issues.push(`PORT must be an integer between 1 and 65535. Received "${value}".`);
    return 8000;
  }

  return port;
}

const port = parsePort();

function parseUrl(name: string, fallback: string, requiredInProduction: boolean): string {
  const value = readValue(name);

  if (value === undefined) {
    if (requiredInProduction && isProduction) {
      issues.push(`${name} is required in production.`);
    }
    return fallback;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      issues.push(`${name} must use http or https.`);
      return fallback;
    }
    return value.replace(/\/+$/, "");
  } catch {
    issues.push(`${name} must be a valid absolute URL.`);
    return fallback;
  }
}

function parseOptionalUrl(name: string): string | undefined {
  const value = readValue(name);
  if (value === undefined) {
    return undefined;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      issues.push(`${name} must use http or https when provided.`);
      return undefined;
    }
    return value.replace(/\/+$/, "");
  } catch {
    issues.push(`${name} must be a valid absolute URL when provided.`);
    return undefined;
  }
}

function parseMongoUri(): string | undefined {
  const value = readValue("MONGODB_URI");
  if (value === undefined) {
    return undefined;
  }

  if (!value.startsWith("mongodb://") && !value.startsWith("mongodb+srv://")) {
    issues.push("MONGODB_URI must start with mongodb:// or mongodb+srv:// when provided.");
    return undefined;
  }

  return value;
}

function parseMongoDbName(): string | undefined {
  const value = readValue("MONGODB_DB_NAME");
  if (value === undefined) {
    return undefined;
  }

  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
    issues.push("MONGODB_DB_NAME must be 1-64 characters using letters, numbers, underscores, or hyphens.");
    return undefined;
  }

  return value;
}

function parseBetterAuthSecret(): string | undefined {
  const value = readValue("BETTER_AUTH_SECRET");
  if (value === undefined) {
    return undefined;
  }

  if (value.length < MIN_SECRET_LENGTH) {
    issues.push(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters when provided.`);
    return undefined;
  }

  return value;
}

const apiBaseUrl = parseUrl("API_BASE_URL", `http://localhost:${port}`, true);
const frontendUrl = parseUrl("FRONTEND_URL", "http://localhost:3000", true);
const mongodbUri = parseMongoUri();
const mongodbDbName = parseMongoDbName();

if (mongodbUri !== undefined && readValue("MONGODB_DB_NAME") === undefined) {
  issues.push("MONGODB_DB_NAME is required when MONGODB_URI is provided.");
}
const betterAuthUrl = parseOptionalUrl("BETTER_AUTH_URL");
const betterAuthSecret = parseBetterAuthSecret();

if (issues.length > 0) {
  throw new EnvironmentError(issues);
}

/**
 * The only place process.env is read directly.
 * Required now: NODE_ENV (defaulted), PORT (defaulted), API_BASE_URL and
 * FRONTEND_URL in production. MONGODB_URI/MONGODB_DB_NAME,
 * BETTER_AUTH_SECRET, and BETTER_AUTH_URL are validated when present but are
 * not required until their stages are implemented.
 */
export const env = Object.freeze({
  nodeEnv,
  isDevelopment: nodeEnv === "development",
  isTest: nodeEnv === "test",
  isProduction,
  port,
  apiBaseUrl,
  frontendUrl,
  mongodbUri,
  mongodbDbName,
  betterAuthUrl,
  betterAuthSecret
});

/**
 * Safe, loggable summary. Never log `env` directly because it contains
 * secret values.
 */
export function describeEnv(): Record<string, string | number | boolean | null> {
  return {
    nodeEnv: env.nodeEnv,
    port: env.port,
    apiBaseUrl: env.apiBaseUrl,
    frontendUrl: env.frontendUrl,
    mongodbConfigured: env.mongodbUri !== undefined,
    mongodbDbNameConfigured: env.mongodbDbName !== undefined,
    betterAuthUrl: env.betterAuthUrl ?? null,
    betterAuthConfigured: env.betterAuthSecret !== undefined
  };
}
