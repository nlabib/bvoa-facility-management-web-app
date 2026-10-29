import axios from "axios";

const configuredApiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
const apiBaseUrl = `${configuredApiUrl.replace(/\/$/, "")}/api`;

let csrfTokenRequest: Promise<string> | undefined;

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
});

export async function getCsrfToken(): Promise<string> {
  if (!csrfTokenRequest) {
    csrfTokenRequest = api.get<{ token: string }>("/auth/csrf")
      .then((response) => response.data.token)
      .finally(() => {
        csrfTokenRequest = undefined;
      });
  }

  return csrfTokenRequest;
}

api.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase();
  const requiresCsrf = method !== undefined && !["GET", "HEAD", "OPTIONS"].includes(method);

  if (requiresCsrf && config.url !== "/auth/csrf" && !config.headers.has("X-XSRF-TOKEN")) {
    config.headers.set("X-XSRF-TOKEN", await getCsrfToken());
  }

  return config;
});
