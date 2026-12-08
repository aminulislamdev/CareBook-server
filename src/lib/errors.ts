/**
 * Application error with a stable machine code and HTTP status.
 * Unknown errors are converted to INTERNAL_ERROR by the error handler.
 */
export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly title: string;
  readonly retryable: boolean;

  constructor(code: string, message: string, status = 400, title = "Request failed", retryable = false) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.title = title;
    this.retryable = retryable;
  }
}

export class ValidationError extends AppError {
  constructor(message = "The request contains invalid fields.") {
    super("VALIDATION_ERROR", message, 400, "Some fields need attention");
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Sign in to continue.") {
    super("UNAUTHENTICATED", message, 401, "Sign in required");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have access to this action.") {
    super("FORBIDDEN", message, 403, "Access denied");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.") {
    super("NOT_FOUND", message, 404, "Not found");
  }
}

export class ConflictError extends AppError {
  constructor(code: string, message: string, title = "Conflict") {
    super(code, message, 409, title);
  }
}
