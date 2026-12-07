import { Outlet } from "@tanstack/react-router";
import "./layouts.css";

export function AuthLayout() {
  return (
    <main className="auth-layout">
      <div className="auth-layout__panel">
        <Outlet />
      </div>
    </main>
  );
}
