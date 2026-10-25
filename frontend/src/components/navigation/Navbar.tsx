/**
 * Navbar component that renders the navigation bar for the application.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { signOut } from "../../services/auth";

function Navbar() {
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      await navigate({ to: "/login" });
      setIsSigningOut(false);
    }
  };

  return (
    <nav className="bg-gray-800 text-white p-4">
      <div className="container mx-auto flex justify-between items-center">
        <div className="text-lg font-bold">BVOA Facility Management</div>
        <ul className="flex space-x-4">
          <li className="cursor-pointer">
            <Link to="/dashboard" className="hover:text-gray-400">
              Home
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="cursor-pointer hover:text-gray-400 disabled:cursor-not-allowed"
            >
              {isSigningOut ? "Logging out…" : "Logout"}
            </button>
          </li>
        </ul>
      </div>
    </nav>
  );
}

export { Navbar };
