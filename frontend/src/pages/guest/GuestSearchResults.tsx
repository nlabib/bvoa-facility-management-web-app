import { Fragment } from "react";
import { Link } from "@tanstack/react-router";

import type { Guest } from "../../api/guestApi";
import { formatGuestSearchName } from "../../api/guestDisplay";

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
  return (
    <div className="rounded-lg border border-gray-200">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="bg-gray-100 text-gray-700">
          <tr>
            <th className="w-24 px-4 py-3 font-medium">ID</th>
            <th className="px-4 py-3 font-medium">Guest Name</th>
          </tr>
        </thead>
        <tbody>
          {guests.map((guest) => <Fragment key={guest.id}>
            <tr className="border-t border-gray-200 hover:bg-gray-50">
              <td className="w-24 px-4 py-3 text-gray-600">{guest.id}</td>
              <td className="px-4 py-3">
                <button
                  type="button"
                  onClick={() => onToggleGuest(guest.id)}
                  aria-expanded={expandedGuestId === guest.id}
                  className="flex min-h-10 w-full cursor-pointer items-center text-left font-medium text-blue-600 hover:underline"
                >
                  {formatGuestSearchName(guest)}
                </button>
              </td>
            </tr>
            {expandedGuestId === guest.id && <tr className="guest-list-expanded-row">
              <td aria-hidden="true" className="w-24" />
              <td className="guest-list-expanded-cell">
                <div className="guest-list-expanded-panel">
                  <div className="flex flex-wrap gap-2">
                    <Link to="/guests/$guestId" params={{ guestId: String(guest.id) }} search={{ from: undefined }} className="rounded border bg-white px-2 py-1">
                      Guest Profile
                    </Link>
                    <button disabled title="Suspensions need a guest-discipline service" className="rounded border bg-white px-2 py-1 text-gray-400">Apply Suspension</button>
                    <button disabled title="Verification letters are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Third Party Verification</button>
                    <button disabled title="Emergency contacts are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Emergency Contacts</button>
                    <button disabled title="Intake surveys are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Intake Survey ✕</button>
                    <button disabled title="Profile merging is available from the profile page" className="rounded border bg-white px-2 py-1 text-gray-400">Merge</button>
                    <button disabled title="Profiles should be archived through an audited workflow" className="rounded border bg-white px-2 py-1 text-gray-400">Archive</button>
                  </div>
                </div>
              </td>
            </tr>}
          </Fragment>)}
        </tbody>
      </table>
    </div>
  );
}
