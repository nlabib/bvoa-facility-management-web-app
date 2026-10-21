import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";

import { AuthLayout } from "../layouts/AuthLayout";
import { MainLayout } from "../layouts/MainLayout";

import LoginPage from "../pages/LoginPage";
import DashboardPage from "../pages/DashboardPage";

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

// Combine routes
const routeTree = rootRoute.addChildren([
  authLayoutRoute.addChildren([
    loginRoute,
  ]),
  mainLayoutRoute.addChildren([
    dashboardRoute,
  ]),
]);

// Create router
export const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
  defaultPreload: "intent",
});

// TypeScript registration
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
