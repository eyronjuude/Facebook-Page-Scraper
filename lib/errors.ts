/**
 * Normalized application error classes. External adapters MUST map their
 * SDK errors to these so business logic can branch on the cause without
 * leaking provider-specific details.
 */

export type ErrorCode =
  | "EXTERNAL_AUTH"
  | "EXTERNAL_RATE_LIMIT"
  | "EXTERNAL_VALIDATION"
  | "EXTERNAL_SERVICE"
  | "QUEUE_JOB"
  | "NOT_FOUND"
  | "PERMISSION"
  | "VALIDATION"
  | "UNKNOWN";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly cause?: unknown;
  readonly meta?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    opts: { cause?: unknown; meta?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.cause = opts.cause;
    this.meta = opts.meta;
  }

  toJSON() {
    return { name: this.name, code: this.code, message: this.message, meta: this.meta };
  }
}

export class ExternalAuthError extends AppError {
  constructor(message: string, meta?: Record<string, unknown>, cause?: unknown) {
    super("EXTERNAL_AUTH", message, { cause, meta });
  }
}

export class ExternalRateLimitError extends AppError {
  readonly retryAfterMs?: number;
  constructor(
    message: string,
    opts: { retryAfterMs?: number; meta?: Record<string, unknown>; cause?: unknown } = {},
  ) {
    super("EXTERNAL_RATE_LIMIT", message, { cause: opts.cause, meta: opts.meta });
    this.retryAfterMs = opts.retryAfterMs;
  }
}

export class ExternalValidationError extends AppError {
  constructor(message: string, meta?: Record<string, unknown>, cause?: unknown) {
    super("EXTERNAL_VALIDATION", message, { cause, meta });
  }
}

export class ExternalServiceError extends AppError {
  readonly status?: number;
  constructor(
    message: string,
    opts: { status?: number; meta?: Record<string, unknown>; cause?: unknown } = {},
  ) {
    super("EXTERNAL_SERVICE", message, { cause: opts.cause, meta: opts.meta });
    this.status = opts.status;
  }
}

export class QueueJobError extends AppError {
  constructor(message: string, meta?: Record<string, unknown>, cause?: unknown) {
    super("QUEUE_JOB", message, { cause, meta });
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, meta?: Record<string, unknown>) {
    super("NOT_FOUND", `${resource} not found`, { meta });
  }
}

export class PermissionError extends AppError {
  constructor(message = "Forbidden", meta?: Record<string, unknown>) {
    super("PERMISSION", message, { meta });
  }
}

export class ValidationError extends AppError {
  constructor(message: string, meta?: Record<string, unknown>) {
    super("VALIDATION", message, { meta });
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

/** Map an unknown error into a user-safe error code + message. Never leaks. */
export function describeError(err: unknown): { code: ErrorCode; message: string } {
  if (isAppError(err)) return { code: err.code, message: err.message };
  return { code: "UNKNOWN", message: "An unexpected error occurred." };
}
