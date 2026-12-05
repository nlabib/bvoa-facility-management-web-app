import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronRight, LoaderCircle } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  canCreateFacility,
  createFacility,
  listAccessibleFacilities,
} from "../api/facilitySelectionApi";
import { FormError } from "../components/auth/AuthUi";
import { signOut } from "../services/auth";
import { clearSelectedFacility, selectFacility } from "../services/rpc";
import "./facility-pages.css";

export default function FacilitySelectionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const facilities = useQuery({
    queryKey: ["accessible-facilities"],
    queryFn: listAccessibleFacilities,
  });
  const canCreate = useQuery({ queryKey: ["can-create-facility"], queryFn: canCreateFacility });
  const creation = useMutation({
    mutationFn: () => createFacility(name.trim(), address.trim()),
    onSuccess: async (facility) => {
      setName("");
      setAddress("");
      await queryClient.invalidateQueries({ queryKey: ["accessible-facilities"] });
      selectFacility(facility.id);
      queryClient.clear();
      await navigate({ to: "/dashboard" });
    },
  });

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
          <h1
            id="facility-selection-heading"
            className="facility-page__title"
          >
            Select a Facility
          </h1>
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
        <div
          role="status"
          className="facility-selector__loading"
        >
          <LoaderCircle
            aria-hidden="true"
            className="facility-selector__spinner"
          />{" "}
          Loading facilities…
        </div>
      )}
      {facilities.isError && (
        <div className="facility-selector__error">
          <FormError message="We could not load your facilities. Please try again." />
        </div>
      )}
      {facilities.data?.length === 0 && (
        <p
          role="status"
          className="facility-selector__empty"
        >
          You have not been assigned to a facility yet. Please contact an administrator.
        </p>
      )}
      {facilities.data && facilities.data.length > 0 && (
        <ul
          className="facility-selector__list"
          aria-label="Available facilities"
        >
          {facilities.data.map((facility) => (
            <li key={facility.id}>
              <button
                type="button"
                onClick={() => void chooseFacility(facility.id)}
                className="facility-selector__button"
              >
                <Building2
                  aria-hidden="true"
                  className="facility-selector__icon"
                />
                <span className="facility-selector__content">
                  <span className="facility-selector__name">{facility.name}</span>
                  <span className="facility-selector__address">
                    {facility.address || "Address unavailable"}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="facility-selector__chevron"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {canCreate.data && (
        <form
          className="facility-selector__create"
          onSubmit={(event) => {
            event.preventDefault();
            creation.mutate();
          }}
        >
          <h2>Create a facility</h2>
          <label htmlFor="new-facility-name">Name</label>
          <input
            id="new-facility-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={255}
          />
          <label htmlFor="new-facility-address">Address (optional)</label>
          <input
            id="new-facility-address"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            maxLength={255}
          />
          <button
            type="submit"
            disabled={creation.isPending || !name.trim()}
          >
            {creation.isPending ? "Creating…" : "Create facility"}
          </button>
          {creation.isError && (
            <FormError message="Could not create the facility. Please try again." />
          )}
        </form>
      )}
    </section>
  );
}
