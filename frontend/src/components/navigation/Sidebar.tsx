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
          className="app-sidebar-backdrop fixed inset-0 z-30 bg-black/40"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        id="app-sidebar"
        className={`app-sidebar fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-gray-800 p-4 text-white transition-transform ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Navigation</h2>
          {/* The open drawer covers the navbar toggle, so it carries its own close button. */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="app-sidebar-close inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded hover:bg-gray-700"
          >
            <X size={24} />
          </button>
        </div>
        <ul className="text-sm">
          <li className="mb-2">
            <Link
              to="/dashboard"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Dashboard
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/reservations"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Guest List
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/storage-bins"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Storage Bins
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/rooms"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Rooms
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/partner-programs"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Programs
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/activities"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Activities &amp; Events
            </Link>
          </li>
          <li className="mb-2">
            <Link
              to="/guests"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Search for Guests
            </Link>
          </li>
        </ul>
        {adminAccess.data
          && (adminAccess.data.canConfigureFacility || adminAccess.data.canManageStaff)
          && <div className="mt-auto border-t border-gray-700 pt-4 text-sm">
            <Link
              to="/admin"
              onClick={onClose}
              className="flex min-h-11 w-full items-center rounded p-2 hover:bg-gray-600"
            >
              Admin
            </Link>
          </div>}
      </aside>
    </>
  );
}

export { Sidebar };
