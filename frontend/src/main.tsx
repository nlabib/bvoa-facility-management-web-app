// Must run before anything imports the Supabase client or the router.
import "./app/redirectRecoveryLink";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import "./index.css";

import { router } from "./app/router";
import { RESET_PASSWORD_PATH } from "./lib/recoveryLink";
import { supabase } from "./services/supabase";

// Any password-recovery sign-in (including PKCE links that carry no
// type=recovery in the URL) goes to the set-new-password page.
supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY" && router.state.location.pathname !== RESET_PASSWORD_PATH) {
    // Navigate outside the auth callback so it never blocks other Supabase calls.
    setTimeout(() => void router.navigate({ to: RESET_PASSWORD_PATH }), 0);
  }
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
