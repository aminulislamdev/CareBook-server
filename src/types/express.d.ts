declare global {
  namespace Express {
    interface Request {
      /** Correlation ID set by the request-id middleware. */
      requestId?: string;
      /** Authenticated principal, set only by the authenticate middleware. */
      user?: {
        id: string;
        role: "patient" | "doctor" | "clinic" | "admin";
        status: "pending" | "active" | "suspended" | "deactivated";
        clinicId: string | null;
        verificationState: "not_submitted" | "pending" | "verified" | "rejected" | "revoked" | "not_required";
      };
    }
  }
}

export {};
