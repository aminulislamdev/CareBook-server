declare global {
  namespace Express {
    interface Request {
      /** Correlation ID set by the request-id middleware. */
      requestId?: string;
      /**
       * Authenticated principal. Populated only by the authentication
       * middleware once Better Auth integration is implemented (UD-03).
       */
      user?: {
        id: string;
        role: "patient" | "doctor" | "clinic" | "admin";
        status: string;
      };
    }
  }
}

export {};
