import axios from "axios";
import { supabase } from "./supabase";

const configuredApiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
const apiBaseUrl = `${configuredApiUrl.replace(/\/$/, "")}/api`;

export const api = axios.create({
  baseURL: apiBaseUrl,
});

// The API is stateless: each request carries the Supabase access token, which
// supabase-js refreshes before it expires.
api.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    config.headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }
  return config;
});
