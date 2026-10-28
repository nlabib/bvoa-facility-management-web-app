
import { useState } from "react";
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "../components/navigation/Navbar";
import { Sidebar } from "../components/navigation/Sidebar";

export function MainLayout() {
  const [isNavOpen, setIsNavOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <Navbar
        isNavOpen={isNavOpen}
        onToggleNav={() => setIsNavOpen((open) => !open)}
      />

      <div className="flex min-h-dvh">
        <Sidebar isOpen={isNavOpen} onClose={() => setIsNavOpen(false)} />

        <main className="flex-1 p-4 lg:p-6 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
