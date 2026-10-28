/**
 * Sidebar component used for navigation to various pages
 */

import { Link } from "@tanstack/react-router";

function Sidebar() {
  return (
    <aside className="w-48 h-dvh bg-gray-800 p-4 text-white">
      <h2 className="mb-4 text-lg font-bold">Navigation</h2>
      <ul className="text-sm">
        <li className="mb-2">
          <Link
            to="/dashboard"
            className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600"
          >
            Dashboard
          </Link>
        </li>

        <li className="mb-2">
          <Link
            to="/activities"
            className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600"
          >
            Activities
          </Link>
        </li>

        <li className="mb-2">
          <Link to="/reservations" className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600">
            Guest list
          </Link>
        </li>
        <li className="mb-2">
          <Link to="/activities" className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600">
            Record activity
          </Link>
        </li>
        <li className="mb-2">
          <Link
            to="/guests"
            className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600"
          >
            Search for Guests
          </Link>
        </li>
        <li className="mb-2">
          <Link to="/admin" className="block w-full cursor-pointer rounded p-2 hover:bg-gray-600">
            Admin
          </Link>
        </li>
      </ul>
    </aside>
  );
}

export { Sidebar };
