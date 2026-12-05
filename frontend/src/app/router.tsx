import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";

import { AuthLayout } from "../layouts/AuthLayout";
import { MainLayout } from "../layouts/MainLayout";

import LoginPage, { type LoginSearch } from "../pages/LoginPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import FacilitySelectionPage from "../pages/FacilitySelectionPage";
import DashboardPage from "../pages/DashboardPage";
import ReportingPage from "../pages/ReportingPage";
import ActivityLogPage from "../pages/ActivityLogPage";
import GuestSearchPage from "../pages/guest/GuestSearchPage";
import GuestProfilePage from "../pages/guest/GuestProfilePage";
import GuestListPage from "../features/guest-list/GuestListPage";
import AdminPage from "../pages/AdminPage";
import StorageBinsPage from "../pages/StorageBinsPage";
import LinenTrackingPage from "../pages/LinenTrackingPage";
import SuspensionManagementPage from "../pages/SuspensionManagementPage";
import RoomsPage from "../pages/RoomsPage";
import RoomDetailsPage from "../pages/RoomDetailsPage";
import PartnerProgramsPage from "../features/programs/PartnerProgramsPage";
import { getCurrentStaffMember } from "../services/auth";
import { getAdminAccess } from "../api/adminAccessApi";
import { facilityId } from "../services/rpc";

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
    if (facilityId === null) throw redirect({ to: "/select-facility" });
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
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    view: search.view === "forgot" ? "forgot" : undefined,
    notice: search.notice === "passwordReset" ? "passwordReset" : undefined,
  }),
});

// Opened from the password-reset email. Public: the link itself signs the person in.
const resetPasswordRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "/reset-password",
  component: ResetPasswordPage,
});

const facilitySelectionRoute = createRoute({
  getParentRoute: () => authLayoutRoute,
  path: "/select-facility",
  component: FacilitySelectionPage,
  beforeLoad: async () => {
    try {
      await getCurrentStaffMember();
    } catch {
      throw redirect({ to: "/login" });
    }
  },
});

// Application routes
const dashboardRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/dashboard",
  component: DashboardPage,
});

const reportingRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/reports",
  component: ReportingPage,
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
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    from?: "guest-list";
    tab?: "Suspension" | "Delete" | "Guest Survey" | "Emergency Contacts";
  } => ({
    from: search.from === "guest-list" ? "guest-list" : undefined,
    // Lets "Apply Suspension" buttons elsewhere open the profile on that tab.
    tab:
      search.tab === "Suspension" ||
      search.tab === "Delete" ||
      search.tab === "Guest Survey" ||
      search.tab === "Emergency Contacts"
        ? search.tab
        : undefined,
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

const roomsRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/rooms",
  component: RoomsPage,
});

const roomDetailsRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/rooms/$roomId",
  component: RoomDetailsPage,
});

const partnerProgramsRoute = createRoute({
  getParentRoute: () => mainLayoutRoute,
  path: "/partner-programs",
  component: PartnerProgramsPage,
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
  authLayoutRoute.addChildren([loginRoute, resetPasswordRoute, facilitySelectionRoute]),
  mainLayoutRoute.addChildren([
    dashboardRoute,
    reportingRoute,
    activityRoute,
    guestsRoute,
    guestProfileRoute,
    reservationListRoute,
    adminRoute,
    storageBinsRoute,
    roomsRoute,
    roomDetailsRoute,
    partnerProgramsRoute,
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
