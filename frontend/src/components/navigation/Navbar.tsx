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
import "./navigation.css";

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
    <nav className="app-navbar">
      <div className="app-navbar__content">
        <div className="app-navbar__identity">
          <button
            type="button"
            onClick={onToggleNav}
            aria-label={isNavOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={isNavOpen}
            aria-controls="app-sidebar"
            className="app-nav-toggle"
          >
            {isNavOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
          <div className="app-navbar__identity">
            <img
              src="/bvoa-logo.png"
              alt="Bigger Vision of Athens"
              className="app-navbar__logo"
            />
            <div>
              <div className="app-navbar__title">
                <strong>BVoA Facility Management</strong>
                {facility?.name && <span className="app-navbar__facility"> — {facility.name}</span>}
              </div>
              {facility?.address && <div className="app-navbar__address">{facility.address}</div>}
            </div>
          </div>
        </div>
        <ul className="app-navbar__actions">
          <li className="app-navbar__home">
            <Link
              to="/dashboard"
              className="app-navbar__action"
            >
              Home
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={() => void handleChangeFacility()}
              className="app-navbar__action"
            >
              Change facility
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="app-navbar__action"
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
