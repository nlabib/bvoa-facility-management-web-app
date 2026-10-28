/**
 * Sidebar component used for navigation to various pages
 */

import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

function Sidebar({ isOpen, onClose }: SidebarProps) {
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
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-gray-800 p-4 text-white transition-transform ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:z-auto lg:w-48 lg:translate-x-0 lg:h-dvh`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Navigation</h2>
          {/* The open drawer covers the navbar toggle, so it carries its own close button. */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="inline-flex h-11 w-11 items-center justify-center rounded hover:bg-gray-700 lg:hidden"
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
              to="/activities"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Activities
            </Link>
          </li>

          <li className="mb-2">
            <Link
              to="/reservations"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Guest list
            </Link>
          </li>
          <li className="mb-2">
            <Link
              to="/activities"
              onClick={onClose}
              className="flex min-h-11 items-center w-full cursor-pointer rounded p-2 hover:bg-gray-600"
            >
              Record activity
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
      </aside>
    </>
  );
}

export { Sidebar };
