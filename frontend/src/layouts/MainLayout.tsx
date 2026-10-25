
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "../components/navigation/Navbar";
import { Sidebar } from "../components/navigation/Sidebar";

export function MainLayout() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="flex min-h-dvh">
        <Sidebar />

        <main className="flex-1 p-6 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
