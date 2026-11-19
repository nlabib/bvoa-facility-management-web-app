/**
 * Sidebar component used for navigation to various pages
 */

import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { getAdminAccess } from "../../api/adminAccessApi";
import "./navigation.css";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function Sidebar({ isOpen, onClose }: SidebarProps) {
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
          <li className="app-sidebar__item">
            <Link
              to="/dashboard"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Dashboard
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/reservations"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Guest List
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/storage-bins"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Storage Bins
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/rooms"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Rooms
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/partner-programs"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Programs
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/linen-tracking"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Linen Tracking
            </Link>
          </li>
          <li className="mb-2">
            <Link
              to="/activities"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Activities &amp; Events
            </Link>
          </li>
          <li className="app-sidebar__item">
            <Link
              to="/reporting"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Facility Reporting
            </Link>
          </li>

          <li className="app-sidebar__item">
            <Link
              to="/guests"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Search for Guests
            </Link>
          </li>
        </ul>
        {adminAccess.data
          && (adminAccess.data.canConfigureFacility || adminAccess.data.canManageStaff)
          && <div className="app-sidebar__admin">
            <Link
              to="/admin"
              onClick={onClose}
              className="app-sidebar__link"
            >
              Admin
            </Link>
          </div>}
      </aside>
    </>
  );
}

export { Sidebar };
