
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "../components/navigation/Navbar";
import { Sidebar } from "../components/navigation/Sidebar";

export function MainLayout() {
  return (
    <div className="min-h-screen">
      <Navbar />

      <div style={{ display: "flex" }}>
        <Sidebar />

        <main className="flex-1 p-6">
            <h1>Main Layout Works!</h1>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
