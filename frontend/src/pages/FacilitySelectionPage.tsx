import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronRight, LoaderCircle } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { listAccessibleFacilities } from "../api/facilitySelectionApi";
import { FormError } from "../components/auth/AuthUi";
import { signOut } from "../services/auth";
import { clearSelectedFacility, selectFacility } from "../services/rpc";
import "./facility-pages.css";

export default function FacilitySelectionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const facilities = useQuery({ queryKey: ["accessible-facilities"], queryFn: listAccessibleFacilities });

  const chooseFacility = async (id: number) => {
    selectFacility(id);
    queryClient.clear();
    await navigate({ to: "/dashboard" });
  };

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

  return (
    <section aria-labelledby="facility-selection-heading">
      <div className="facility-selector__header">
        <div>
          <h1 id="facility-selection-heading" className="facility-page__title">Select a Facility</h1>
          <p className="facility-page__intro">Choose a facility you are assigned to continue.</p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={isSigningOut}
          className="facility-selector__logout"
        >
          {isSigningOut ? "Logging out…" : "Log out"}
        </button>
      </div>

      {facilities.isLoading && (
        <div role="status" className="facility-selector__loading">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" /> Loading facilities…
        </div>
      )}
      {facilities.isError && <div className="facility-selector__error"><FormError message="We could not load your facilities. Please try again." /></div>}
      {facilities.data?.length === 0 && (
        <p role="status" className="facility-selector__empty">
          You have not been assigned to a facility yet. Please contact an administrator.
        </p>
      )}
      {facilities.data && facilities.data.length > 0 && (
        <ul className="facility-selector__list" aria-label="Available facilities">
          {facilities.data.map((facility) => (
            <li key={facility.id}>
              <button
                type="button"
                onClick={() => void chooseFacility(facility.id)}
                className="facility-selector__button"
              >
                <Building2 aria-hidden="true" className="facility-selector__icon" />
                <span className="facility-selector__content">
                  <span className="facility-selector__name">{facility.name}</span>
                  <span className="facility-selector__address">{facility.address || "Address unavailable"}</span>
                </span>
                <ChevronRight aria-hidden="true" className="facility-selector__chevron" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
