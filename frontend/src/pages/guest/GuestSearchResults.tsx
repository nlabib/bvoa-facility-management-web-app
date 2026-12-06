import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import type { Guest } from "../../features/guests/guestApi";
import { formatGuestSearchName } from "../../api/guestDisplay";
import { formatSuspensionDate, getActiveSuspensions } from "../../api/suspensionApi";
import { getSurveyPermissions } from "../../api/surveyApi";

interface GuestSearchResultsProps {
  guests: Guest[];
  expandedGuestId: number | null;
  onToggleGuest: (guestId: number) => void;
}

export default function GuestSearchResults({
  guests,
  expandedGuestId,
  onToggleGuest,
}: GuestSearchResultsProps) {
  const guestIds = guests.map((guest) => guest.id);
  const activeSuspensions = useQuery({
    queryKey: ["suspensions", "active", guestIds],
    queryFn: () => getActiveSuspensions(guestIds),
  });
  const surveyPermissions = useQuery({
    queryKey: ["survey-permissions"],
    queryFn: getSurveyPermissions,
    retry: false,
  });
  const canUseSurvey = surveyPermissions.data?.canAdminister === true || surveyPermissions.data?.canRead === true;
  const suspensionByGuest = new Map(
    (activeSuspensions.data ?? []).map((suspension) => [suspension.guestId, suspension]),
  );

  return (
    <div className="guest-search-results">
      <table className="guest-search-results__table">
        <thead>
          <tr>
            <th className="guest-search-results__id">ID</th>
            <th>Guest Name</th>
            <th className="guest-search-results__suspension">Active Suspension</th>
          </tr>
        </thead>
        <tbody>
          {guests.map((guest) => (
            <Fragment key={guest.id}>
              <tr>
                <td className="guest-search-results__id">{guest.id}</td>
                <td>
                  <button
                    type="button"
                    onClick={() => onToggleGuest(guest.id)}
                    aria-expanded={expandedGuestId === guest.id}
                    className="guest-list-name-button"
                  >
                    {formatGuestSearchName(guest)}
                  </button>
                </td>
                <td className="guest-search-results__suspension">
                  {suspensionByGuest.has(guest.id) ? (
                    <span
                      className="guest-search-results__suspension--active"
                      title={suspensionByGuest.get(guest.id)!.reason}
                    >
                      Until {formatSuspensionDate(suspensionByGuest.get(guest.id)!.returnsOn)}
                      <span className="guest-search-results__suspension-reason">
                        {suspensionByGuest.get(guest.id)!.reason}
                      </span>
                    </span>
                  ) : activeSuspensions.isError ? (
                    <span className="guest-search-results__suspension--empty">Unavailable</span>
                  ) : (
                    <span className="guest-search-results__suspension--empty">None</span>
                  )}
                </td>
              </tr>
              {expandedGuestId === guest.id && (
                <tr className="guest-list-expanded-row">
                  <td
                    aria-hidden="true"
                    className="w-24"
                  />
                  <td
                    colSpan={2}
                    className="guest-list-expanded-cell"
                  >
                    <div className="guest-list-expanded-panel">
                      <div className="guest-search-results__actions">
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ from: undefined }}
                          className="guest-search-results__action"
                        >
                          Guest Profile
                        </Link>
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ tab: "Suspension" }}
                          className="guest-search-results__action"
                        >
                          Apply Suspension
                        </Link>
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ tab: "Third Party Verification Letter" }}
                          className="guest-search-results__action"
                        >
                          Third Party Verification
                        </button>
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ tab: "Emergency Contacts" }}
                          className="guest-search-results__action"
                        >
                          Emergency Contacts
                        </Link>
                        {canUseSurvey ? (
                          <Link to="/guests/$guestId" params={{ guestId: String(guest.id) }} search={{ tab: "Guest Survey" }} className="guest-search-results__action">
                            Intake Survey
                          </Link>
                        ) : (
                          <button disabled title={surveyPermissions.isPending ? "Checking survey permissions" : "Survey access is unavailable"} className="guest-search-results__action guest-search-results__action--disabled">
                            Intake Survey
                          </button>
                        )}
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ tab: "Merge" }}
                          className="guest-search-results__action"
                        >
                          Merge
                        </Link>
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ tab: "Delete" }}
                          className="guest-search-results__action guest-search-results__action--delete"
                        >
                          Delete Guest
                        </Link>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
