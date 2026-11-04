import { createClient } from "@supabase/supabase-js";

// The publishable key is safe in the browser: it only lets people use
// Supabase Auth; every data request goes through the API's own permission checks.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? "https://llfowvjwrpgebvgqoeiw.supabase.co";
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_jb3gxr7U5mzNiFbHO_TQxQ_KSxPwZVh";

/** Staff sign-in, sign-up, and password changes go through Supabase Auth. */
export const supabase = createClient(supabaseUrl, supabasePublishableKey);
