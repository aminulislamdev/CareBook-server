function readPort(value: string | undefined): number {
  const port = Number(value ?? 4000);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value ?? "(missing)"}`);
  }

  return port;
}

/**
 * The only place process.env is read directly.
 * Add validated variables here as their features are approved.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: readPort(process.env.PORT)
};

export const isProduction = env.nodeEnv === "production";
