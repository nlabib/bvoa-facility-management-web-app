/**
 * Sidebar component used for navigation to various pages
 */

import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { getAdminAccess } from "../../api/adminAccessApi";
import type { PermissionCode } from "../../api/permissionsApi";
import { usePermissions } from "../../lib/usePermissions";
import "./navigation.css";

/**
 * Pages in the side menu, each shown only to staff holding one of the
 * permissions its main data needs (an empty list means everyone).
 */
const navigationLinks: { to: string; label: string; requires: PermissionCode[] }[] = [
  { to: "/dashboard", label: "Dashboard", requires: [] },
  { to: "/reservations", label: "Guest List", requires: ["RESERVATION_READ"] },
  { to: "/storage-bins", label: "Storage Bins/Linens", requires: ["STORAGE_BIN_MANAGE"] },
  { to: "/rooms", label: "Rooms", requires: ["GUEST_READ"] },
  { to: "/partner-programs", label: "Programs", requires: ["RESERVATION_READ", "PROGRAM_MANAGE"] },
  { to: "/activities", label: "Activities & Events", requires: ["GUEST_READ"] },
  { to: "/reports", label: "Reports", requires: ["REPORT_VIEW"] },
  { to: "/guests", label: "Search for Guests", requires: ["GUEST_READ"] },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { can } = usePermissions();
  const adminAccess = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <div
          className="app-sidebar-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        id="app-sidebar"
        className={`app-sidebar ${isOpen ? "app-sidebar--open" : ""}`}
      >
        <div className="app-sidebar__header">
          <h2 className="app-sidebar__title">Navigation</h2>
          {/* The open drawer covers the navbar toggle, so it carries its own close button. */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="app-sidebar-close"
          >
            <X size={24} />
          </button>
        </div>
        <ul className="app-sidebar__menu">
          {navigationLinks
            .filter((link) => link.requires.length === 0 || can(...link.requires))
            .map((link) => (
              <li
                key={link.to}
                className="app-sidebar__item"
              >
                <Link
                  to={link.to}
                  onClick={onClose}
                  className="app-sidebar__link"
                >
                  {link.label}
                </Link>
              </li>
            ))}
        </ul>
        {adminAccess.data &&
          (adminAccess.data.canConfigureFacility || adminAccess.data.canManageStaff) && (
            <div className="app-sidebar__admin">
              <Link
                to="/admin"
                onClick={onClose}
                className="app-sidebar__link"
              >
                Admin
              </Link>
            </div>
          )}
      </aside>
    </>
  );
}

export { Sidebar };
