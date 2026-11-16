import { recoveryRedirectTarget } from "../lib/recoveryLink";

// Imported first in main.tsx, before the Supabase client reads the link's
// token from the URL and before the router redirects "/" to /login. A
// password-recovery link that landed anywhere but /reset-password is moved
// there, so the person chooses a new password instead of being signed in.
const target = recoveryRedirectTarget(window.location);
if (target) window.history.replaceState(window.history.state, "", target);
