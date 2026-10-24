import axios from "axios";

const configuredApiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
const apiBaseUrl = `${configuredApiUrl.replace(/\/$/, "")}/api`;

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  // The backend sets XSRF-TOKEN using CookieCsrfTokenRepository and expects
  // its value in the X-XSRF-TOKEN header for state-changing requests.
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
});
