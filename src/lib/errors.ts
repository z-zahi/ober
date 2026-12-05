/**
 * An error whose message is written for the rider and is safe to show on screen.
 * `code` says what went wrong (for example `maps/network`); `detail` keeps the technical cause for the log.
 * Anything else that gets thrown is unexpected and is shown as a general message instead.
 */
export class AppError extends Error {
  readonly code: string;
  readonly detail?: unknown;

  constructor(code: string, message: string, detail?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.detail = detail;
  }
}

export const UNEXPECTED_ERROR = 'Something went wrong. Please try again.';
/** Shown when Supabase cannot be reached or refuses a change. */
export const STORAGE_ERROR = 'We could not reach the Ober server. Check your internet connection and try again.';

/** The text to show the rider for anything that was caught. */
export function messageFor(error: unknown, fallback: string = UNEXPECTED_ERROR): string {
  if (!(error instanceof AppError)) console.warn('[ober] unexpected error', error);
  return error instanceof AppError ? error.message : fallback;
}

/** Logs a failed Supabase call and returns the message the providers hand back to the screen. */
export function storageFailure(error: unknown): string {
  console.warn('[ober] storage error', error);
  return STORAGE_ERROR;
}
