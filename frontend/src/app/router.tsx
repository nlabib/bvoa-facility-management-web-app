import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import { AuthLayout } from "../layouts/AuthLayout";
import { MainLayout } from "../layouts/MainLayout";

import LoginPage from "../pages/LoginPage";
import DashboardPage from "../pages/DashboardPage";
import ActivityLogPage from "../pages/ActivityLogPage";
import GuestSearchPage from "../pages/guest/GuestSearchPage";
import GuestProfilePage from "../pages/guest/GuestProfilePage";
import GuestListPage from "../features/guest-list/GuestListPage";
import AdminPage from "../pages/AdminPage";
import StorageBinsPage from "../pages/StorageBinsPage";
import LinenTrackingPage from "../pages/LinenTrackingPage";
import SuspensionManagementPage from "../pages/SuspensionManagementPage";
import { getCurrentStaffMember } from "../services/auth";
import { getAdminAccess } from "../api/adminAccessApi";

// Root route
const rootRoute = createRootRoute({
  component: () => <Outlet />,
});

// Layout routes
const authLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "auth",
  component: AuthLayout,
});

const mainLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "main",
  component: MainLayout,
  beforeLoad: async () => {
    try {
      await getCurrentStaffMember();
    } catch {
      throw redirect({ to: "/login" });
    }
  },
});

// Index route
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/login" });
  },
});

// Authentication routes
const loginRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "/login",
  component: LoginPage,
});

// Application routes
const dashboardRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/dashboard",
  component: DashboardPage,
});

const activityRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/activities",
  component: ActivityLogPage,
});

const guestsRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/guests",
  component: GuestSearchPage,
});

const guestProfileRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/guests/$guestId",
  component: GuestProfilePage,
  validateSearch: (search: Record<string, unknown>): { from?: "guest-list"; tab?: "Suspension" } => ({
    from: search.from === "guest-list" ? "guest-list" : undefined,
    // Lets "Apply Suspension" buttons elsewhere open the profile on that tab.
    tab: search.tab === "Suspension" ? "Suspension" : undefined,
  }),
});

const reservationListRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/reservations",
  component: GuestListPage,
});

const adminRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/admin",
  component: AdminPage,
  beforeLoad: async () => {
    const access = await getAdminAccess().catch(() => null);
    if (!access || (!access.canConfigureFacility && !access.canManageStaff)) {
      throw redirect({ to: "/dashboard" });
    }
  },
});

const storageBinsRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/storage-bins",
  component: StorageBinsPage,
});

const linenTrackingRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/linen-tracking",
  component: LinenTrackingPage,
});

const suspensionManagementRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/suspensions",
  component: SuspensionManagementPage,
});

// Combine routes
const routeTree = rootRoute.addChildren([
  indexRoute,
  authLayoutRoute.addChildren([
    loginRoute,
  ]),
  mainLayoutRoute.addChildren([
    dashboardRoute,
    activityRoute,
    guestsRoute,
    guestProfileRoute,
    reservationListRoute,
    adminRoute,
    storageBinsRoute,
    linenTrackingRoute,
    suspensionManagementRoute,
  ]),
]);

// Create router
export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

// TypeScript registration
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
