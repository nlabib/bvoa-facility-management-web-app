export const RESET_PASSWORD_PATH = "/reset-password";

interface UrlParts {
  pathname: string;
  search: string;
  hash: string;
}

function urlParams({ search, hash }: Pick<UrlParts, "search" | "hash">): URLSearchParams {
  const params = new URLSearchParams(search);
  new URLSearchParams(hash.replace(/^#/, "")).forEach((value, key) => params.set(key, value));
  return params;
}

/**
 * Where a password-recovery link should really go. Supabase falls back to the
 * Site URL (often the root) when the requested redirect isn't allowed, so a
 * recovery link (type=recovery) can land on / or /login. Returns the
 * /reset-password URL keeping the link's parameters, or null to stay put.
 */
export function recoveryRedirectTarget(url: UrlParts): string | null {
  if (url.pathname === RESET_PASSWORD_PATH) return null;
  if (urlParams(url).get("type") !== "recovery") return null;
  return `${RESET_PASSWORD_PATH}${url.search}${url.hash}`;
}

/** The error Supabase puts in the URL when a link is expired, already used, or invalid. */
export function linkErrorFromUrl(url: Pick<UrlParts, "search" | "hash">): string | null {
  const params = urlParams(url);
  return params.get("error_description") ?? params.get("error_code") ?? params.get("error");
}
