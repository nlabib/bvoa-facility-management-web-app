import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { Navbar } from "../components/navigation/Navbar";
import { Sidebar } from "../components/navigation/Sidebar";
import { getCurrentStaffMember } from "../services/auth";
import "./layouts.css";

export function MainLayout() {
  const [isNavOpen, setIsNavOpen] = useState(false);
  const currentStaff = useQuery({
    queryKey: ["current-staff-member"],
    queryFn: getCurrentStaffMember,
  });

  return (
    <div className="app-layout">
      <Navbar
        isNavOpen={isNavOpen}
        onToggleNav={() => setIsNavOpen((open) => !open)}
      />

      <div className="app-layout__body">
        <Sidebar
          isOpen={isNavOpen}
          onClose={() => setIsNavOpen(false)}
        />

        <main className="app-layout__content">
          {currentStaff.data && !currentStaff.data.approved && (
            <p
              role="status"
              className="app-layout__approval-notice"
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
