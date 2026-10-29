import axios from "axios";

const configuredApiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
const apiBaseUrl = `${configuredApiUrl.replace(/\/$/, "")}/api`;

let csrfTokenRequest: Promise<void> | undefined;

/**
 * Logout invalidates Spring Security's CSRF token. Clear the SPA cache so the
 * next unsafe request obtains the replacement token instead of sending the
 * now-invalid value from the previous session.
 */
export function clearCsrfToken(): void {
  csrfTokenRequest = undefined;
}

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  // The backend sets XSRF-TOKEN using CookieCsrfTokenRepository and expects
  // its value in the X-XSRF-TOKEN header for state-changing requests.
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
});

async function getCsrfToken(): Promise<void> {
  if (!csrfTokenRequest) {
    csrfTokenRequest = api.get("/auth/csrf")
      .then(() => undefined)
      .finally(() => {
        csrfTokenRequest = undefined;
      });
  }

  return csrfTokenRequest;
}

api.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase();
  const requiresCsrf = method !== undefined && !["GET", "HEAD", "OPTIONS"].includes(method);

  if (requiresCsrf && config.url !== "/auth/csrf") {
    await getCsrfToken();
  }

  return config;
});
