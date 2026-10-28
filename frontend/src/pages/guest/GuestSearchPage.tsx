import { Fragment, useState } from "react";
import { Link } from "@tanstack/react-router";
import axios from "axios";
import { Plus, Search } from "lucide-react";

import { useGuests, useGuestSearch } from "../../hooks/useGuests";
import CreateGuestModal from "./CreateGuestModal";
import { formatGuestSearchName } from "../../api/guestDisplay";
import "../../features/guest-list/guest-list.css";

export default function GuestSearchPage() {
  const [searchInput, setSearchInput] = useState("");
  const [searchName, setSearchName] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [expandedGuestId, setExpandedGuestId] = useState<number | null>(null);

  const allGuestsQuery = useGuests(searchName === null);

  const searchQuery = useGuestSearch(
    searchName ?? "",
    searchName !== null
  );

  const activeQuery =
    searchName === null ? allGuestsQuery : searchQuery;

  const {
    data: guests = [],
    isLoading,
    isError,
    isFetching,
    error,
  } = activeQuery;
  const errorStatus = axios.isAxiosError(error) ? error.response?.status : undefined;
  const errorMessage = errorStatus === 401
    ? "You are not authorized to view guests. Please sign in again."
    : errorStatus === 403
      ? "You are not authorized to view the guest list. Your account does not have the required permissions."
      : "Failed to load guests.";

  function handleSearch(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    const name = searchInput.trim();

    setSearchName(name === "" ? null : name);
  }

  return (
    <div className="w-full p-6">
      {/* Search and Create Guest */}
      <div className="flex w-full items-center justify-between gap-4">
        <form
          onSubmit={handleSearch}
          className="flex w-full max-w-md min-w-0"
        >
          <input
            type="text"
            placeholder="Search for guests..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-l-md border border-gray-300 px-3 text-sm outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            aria-label="Search guests"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-r-md bg-blue-600 text-white hover:bg-blue-700"
          >
            <Search size={20} />
          </button>
        </form>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-blue-600 px-3 text-sm text-white hover:bg-blue-700 lg:px-4"
        >
          <Plus size={18} />
          <span className="hidden lg:inline">
            Create Guest
          </span>
        </button>
      </div>

      {/* Guest Results */}
      <div className="mt-8">
        <h2 className="mb-4 text-xl font-semibold text-gray-800">
          Guests
        </h2>

        {isLoading && (
          <p className="text-gray-500">
            Loading guests...
          </p>
        )}

        {isError && (
          <p role="alert" className="text-red-500">
            {errorMessage}
          </p>
        )}

        {!isLoading && !isError && guests.length === 0 && (
          <p className="text-gray-500">
            No guests found.
          </p>
        )}

        {!isLoading && !isError && guests.length > 0 && (
          <div className="rounded-lg border border-gray-200">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="bg-gray-100 text-gray-700">
                <tr>
                  <th className="w-24 px-4 py-3 font-medium">
                    ID
                  </th>

                  <th className="px-4 py-3 font-medium">
                    Guest Name
                  </th>

                </tr>
              </thead>

              <tbody>
                {guests.map((guest) => <Fragment key={guest.id}>
                  <tr className="border-t border-gray-200 hover:bg-gray-50">
                    <td className="w-24 px-4 py-3 text-gray-600">
                      {guest.id}
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedGuestId(expandedGuestId === guest.id ? null : guest.id)}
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
                        <Link
                          to="/guests/$guestId"
                          params={{ guestId: String(guest.id) }}
                          search={{ from: undefined }}
                          className="rounded border bg-white px-2 py-1"
                        >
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
        )}

        {isFetching && !isLoading && (
          <p className="mt-3 text-sm text-gray-400">
            Refreshing guests...
          </p>
        )}
      </div>

      {/* Create Guest Modal */}
      <CreateGuestModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

    </div>
  );
}
