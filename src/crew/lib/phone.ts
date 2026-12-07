/**
 * Mirrors the API rule in backend/app/schemas.py (normalize_phone): digits
 * with an optional leading +, spaces, brackets and dashes; 8 to 15 digits.
 */
export function isPlausiblePhone(value: string): boolean {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "").length;
  return /^\+?[0-9 ()-]+$/.test(trimmed) && digits >= 8 && digits <= 15;
}
