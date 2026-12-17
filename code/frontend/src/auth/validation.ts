// The backend's auth rules, checked early for a quicker message. The backend still enforces them.
// Each check returns a message, or null when the value is fine.

export const MAX_EMAIL_LENGTH = 255;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_DISPLAY_NAME_LENGTH = 120;

// The same loose shape the backend accepts
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validateEmail(value: string): string | null {
  const email = value.trim();
  if (!email) return 'Email is required.';
  if (email.length > MAX_EMAIL_LENGTH) return `Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`;
  if (!EMAIL_PATTERN.test(email)) return 'Email must look like name@example.com.';
  return null;
}

// Signup only: login skips it, so a short guess fails as wrong rather than as the wrong shape
export function validatePassword(value: string): string | null {
  if (!value) return 'Password is required.';
  if (value.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (value.length > MAX_PASSWORD_LENGTH) return `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`;
  if (!value.trim()) return "Password can't be only spaces.";
  return null;
}

// Optional, so blank is fine
export function validateDisplayName(value: string): string | null {
  return value.trim().length > MAX_DISPLAY_NAME_LENGTH
    ? `Display name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`
    : null;
}
