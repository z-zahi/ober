/** One message per invalid field of a form. An empty object means the form can be submitted. */
export type FieldErrors<Field extends string> = Partial<Record<Field, string>>;

/** The first message of a form's errors, or null when there are none. */
export function firstError(errors: FieldErrors<string>): string | null {
  return Object.values(errors)[0] ?? null;
}

export function hasErrors(errors: FieldErrors<string>): boolean {
  return Object.keys(errors).length > 0;
}
