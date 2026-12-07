import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { formatGuestSearchName } from "../api/guestDisplay";
import { getDocumentUrl, listGuestDocuments } from "../api/guestDocumentsApi";
import { formatSuspensionDate, getActiveSuspensions } from "../api/suspensionApi";
import { getGuestPage, type Guest } from "../features/guests/guestApi";
import { guestDocumentsQueryKey } from "./guest/guestDocumentsQuery";

const PAGE_SIZE = 20;

function SuspendedGuestPhoto({ guest }: { guest: Guest }) {
  const documents = useQuery({
    queryKey: guestDocumentsQueryKey(guest.id),
    queryFn: () => listGuestDocuments(guest.id),
  });
  const photo = documents.data?.find((document) => document.kind === "PHOTO");
  const photoUrl = useQuery({
    queryKey: ["guest-document-url", photo?.storagePath],
    queryFn: () => getDocumentUrl(photo!),
    enabled: photo !== undefined,
    staleTime: 5 * 60 * 1000,
  });
  const src = photo ? photoUrl.data : guest.profilePhotoUrl || undefined;
  return src ? (
    <img
      className="dashboard-suspension-photo"
      src={src}
      alt=""
    />
  ) : (
    <span
      className="dashboard-suspension-photo dashboard-suspension-photo--empty"
      aria-hidden="true"
    />
  );
}

function SuspendedGuestList() {
  const [page, setPage] = useState(0);
  const guests = useQuery({
    queryKey: ["dashboard", "suspended-guests", page],
    queryFn: () => getGuestPage(null, page, PAGE_SIZE, true),
  });
  const guestIds = guests.data?.guests.map((guest) => guest.id) ?? [];
  const suspensions = useQuery({
    queryKey: ["suspensions", "active", guestIds],
    queryFn: () => getActiveSuspensions(guestIds),
    enabled: guestIds.length > 0,
  });
  const byGuest = new Map((suspensions.data ?? []).map((item) => [item.guestId, item]));

  if (guests.isPending) return <p className="dashboard-list-message">Loading suspended guests…</p>;
  if (guests.isError)
    return (
      <p
        className="dashboard-list-message dashboard-list-message--error"
        role="alert"
      >
        Unable to load suspended guests.
      </p>
    );
  if (guests.data.guests.length === 0 && page === 0)
    return <p className="dashboard-list-message">No guests are currently suspended.</p>;

  return (
    <>
      {suspensions.isError && (
        <p
          className="dashboard-list-message dashboard-list-message--error"
          role="alert"
        >
          Unable to load suspension dates.
        </p>
      )}
      <ul className="dashboard-suspension-list">
        {guests.data.guests.map((guest) => {
          const suspension = byGuest.get(guest.id);
          return (
            <li
              className="dashboard-suspension-row"
              key={guest.id}
            >
              <SuspendedGuestPhoto guest={guest} />
              <Link
                to="/guests/$guestId"
                params={{ guestId: String(guest.id) }}
                search={{ tab: "Suspension" }}
                className="dashboard-guest-link"
              >
                {formatGuestSearchName(guest)}
              </Link>
              <div className="dashboard-suspension-details">
                <span className="dashboard-suspension-date">
                  {suspension
                    ? suspension.returnsOn === null
                      ? "Indefinite"
                      : `Until ${formatSuspensionDate(suspension.returnsOn)}`
                    : suspensions.isError
                      ? "Date unavailable"
                      : suspensions.isPending
                        ? "Loading…"
                        : "Status changed"}
                </span>
                {suspension?.reason && (
                  <span className="dashboard-suspension-reason">{suspension.reason}</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {(guests.data.totalPages > 1 || page > 0) && (
        <div className="dashboard-suspension-pagination">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {Math.max(guests.data.totalPages, 1)}
          </span>
          <button
            type="button"
            disabled={page + 1 >= guests.data.totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

export default function DashboardSuspendedGuests() {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="ui-card dashboard-suspensions"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="dashboard-panel-title">Suspended Guests</summary>
      {open && <SuspendedGuestList />}
    </details>
  );
}
