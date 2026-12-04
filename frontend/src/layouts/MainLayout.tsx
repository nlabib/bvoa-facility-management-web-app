import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "../components/navigation/Navbar";
import { Sidebar } from "../components/navigation/Sidebar";
import { getCurrentStaffMember } from "../services/auth";

export function MainLayout() {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const currentStaff = useQuery({
    queryKey: ["current-staff-member"],
    queryFn: getCurrentStaffMember,
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar
        isNavOpen={isNavOpen}
        onToggleNav={() => setIsNavOpen((open) => !open)}
      />

      <div className="flex min-h-0 flex-1">
        <Sidebar
          isOpen={isNavOpen}
          onClose={() => setIsNavOpen(false)}
        />

        <main className="flex-1 p-4 lg:p-6 min-w-0">
          {currentStaff.data && !currentStaff.data.approved && (
            <p
              role="status"
              className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              Your account ({currentStaff.data.email}) is waiting for approval. An administrator
              needs to give you a role before you can see guests and other facility data.
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
