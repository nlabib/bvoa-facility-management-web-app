/**
 * Navbar component that renders the navigation bar for the application.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Home, LogOut, Menu, Repeat2, X } from "lucide-react";
import { signOut } from "../../services/auth";
import { getFacilityConfiguration } from "../../api/facilityConfigurationApi";
import { clearSelectedFacility } from "../../services/rpc";
import "./navigation.css";

interface NavbarProps {
  isNavOpen: boolean;
  onToggleNav: () => void;
}

function Navbar({ isNavOpen, onToggleNav }: NavbarProps) {
  const navbarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const navbar = navbarRef.current;
    const layout = navbar?.parentElement;
    if (!navbar || !layout) return;
    const updateHeight = () =>
      layout.style.setProperty("--app-navbar-height", `${navbar.offsetHeight}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(navbar);
    return () => {
      observer.disconnect();
      layout.style.removeProperty("--app-navbar-height");
    };
  }, []);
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
    <nav
      ref={navbarRef}
      className="app-navbar"
    >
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
                {facility?.name && (
                  <span className="app-navbar__facility">
                    <span className="app-navbar__separator"> — </span>
                    {facility.name}
                  </span>
                )}
              </div>
              {facility?.address && <div className="app-navbar__address">{facility.address}</div>}
            </div>
          </div>
        </div>
        <ul className="app-navbar__actions">
          <li>
            <Link
              to="/dashboard"
              className="app-navbar__action"
            >
              <Home
                className="app-navbar__action-icon"
                size={20}
                aria-hidden="true"
              />
              <span className="app-navbar__action-label">Home</span>
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={() => void handleChangeFacility()}
              className="app-navbar__action"
              aria-label="Change facility"
            >
              <Repeat2
                className="app-navbar__action-icon"
                size={20}
                aria-hidden="true"
              />
              <span className="app-navbar__action-label">Change facility</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="app-navbar__action"
              aria-label={isSigningOut ? "Logging out" : "Logout"}
            >
              <LogOut
                className="app-navbar__action-icon"
                size={20}
                aria-hidden="true"
              />
              <span className="app-navbar__action-label">
                {isSigningOut ? "Logging out…" : "Logout"}
              </span>
            </button>
          </li>
        </ul>
      </div>
    </nav>
  );
}

export { Navbar };
