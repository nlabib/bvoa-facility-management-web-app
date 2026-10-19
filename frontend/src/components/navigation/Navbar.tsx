/**
 * Navbar component that renders the navigation bar for the application.
 */
import { Link } from "@tanstack/react-router";

function Navbar() {
  return (
    <nav className="bg-gray-800 text-white p-4">
      <div className="container mx-auto flex justify-between items-center">
        <div className="text-lg font-bold">My App</div>
        <ul className="flex space-x-4">
          <li className="cursor-pointer">
            <Link to="/dashboard" className="hover:text-gray-400">
              Home
            </Link>
          </li>
          <li className="cursor-pointer">
            <Link to="/login" className="hover:text-gray-400">
              Logout
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}

export { Navbar };