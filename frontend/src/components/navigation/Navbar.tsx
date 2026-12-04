/**
 * Navbar component that renders the navigation bar for the application.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Menu, X } from "lucide-react";
import { signOut } from "../../services/auth";
import { getFacilityConfiguration } from "../../api/facilityConfigurationApi";
import { clearSelectedFacility } from "../../services/rpc";

interface NavbarProps {
  isNavOpen: boolean;
  onToggleNav: () => void;
}

function Navbar({ isNavOpen, onToggleNav }: NavbarProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { data: facility } = useQuery({
    queryKey: ["facility-configuration"],
    queryFn: getFacilityConfiguration,
  });

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      clearSelectedFacility();
      queryClient.clear();
      await navigate({ to: "/login" });
      setIsSigningOut(false);
    }
  };

  const handleChangeFacility = async () => {
    clearSelectedFacility();
    queryClient.clear();
    await navigate({ to: "/select-facility" });
  };

  return (
    <nav className="sticky top-0 z-50 bg-gray-800 p-4 text-white">
      <div className="flex w-full items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleNav}
            aria-label={isNavOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={isNavOpen}
            aria-controls="app-sidebar"
            className="app-nav-toggle inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded hover:bg-gray-700"
          >
            {isNavOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
          <div className="flex items-center gap-2">
            <img
              src="/bvoa-logo.png"
              alt="Bigger Vision of Athens"
              className="h-10 w-10 object-contain"
            />
            <div>
              <div className="text-lg">
                <span className="font-bold">BVoA Facility Management</span>
                {facility?.name && (
                  <span className="font-normal text-gray-200"> — {facility.name}</span>
                )}
              </div>
              {facility?.address && (
                <div className="text-xs font-normal text-gray-300">{facility.address}</div>
              )}
            </div>
          </div>
        </div>
        <ul className="flex space-x-4">
          <li className="cursor-pointer">
            <Link
              to="/dashboard"
              className="inline-flex items-center min-h-11 px-2 hover:text-gray-400"
            >
              Home
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={() => void handleChangeFacility()}
              className="inline-flex min-h-11 items-center px-2 cursor-pointer hover:text-gray-400"
            >
              Change facility
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="inline-flex items-center min-h-11 px-2 cursor-pointer hover:text-gray-400 disabled:cursor-not-allowed"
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
