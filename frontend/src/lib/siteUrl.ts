/**
 * The app's public base URL, used for links Supabase Auth puts in emails
 * (sign-up confirmation and so on). VITE_SITE_URL pins it for a deployment;
 * otherwise it is wherever the app is running. Supabase only honours the
 * redirect if it matches Authentication > URL Configuration > Redirect URLs.
 */
export function getSiteUrl(
  configured: string | undefined = import.meta.env.VITE_SITE_URL,
): string {
  const url = configured?.trim();
  return url ? url.replace(/\/+$/, "") : window.location.origin;
}
