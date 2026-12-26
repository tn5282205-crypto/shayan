export const APP_LOGO_URL =
  '/assets/aistudio/3e1e7a4c-2f96-4f59-bbda-ba910896ebfe_7d5eb489.webp';

export const DEFAULT_DISPLAY_NAME = 'Shayan';
export const DEFAULT_USER_EMAIL = 'tn5282205@gmail.com';

export function resolveDisplayName(name: string, email: string): string {
  const trimmedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();
  if (
    normalizedEmail === DEFAULT_USER_EMAIL ||
    /^tariq\s+nawaz$/i.test(trimmedName)
  ) {
    return DEFAULT_DISPLAY_NAME;
  }
  return trimmedName || DEFAULT_DISPLAY_NAME;
}
