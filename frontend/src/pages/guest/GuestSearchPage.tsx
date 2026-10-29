import { useState } from "react";
import axios from "axios";
import { Plus, Search } from "lucide-react";

import { useGuestPage } from "../../hooks/useGuests";
import CreateGuestModal from "./CreateGuestModal";
import "../../features/guest-list/guest-list.css";
import GuestSearchResults from "./GuestSearchResults";

export default function GuestSearchPage() {
  const [searchInput, setSearchInput] = useState("");
  const [searchName, setSearchName] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [expandedGuestId, setExpandedGuestId] = useState<number | null>(null);

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  const {
    data,
    isLoading,
    isError,
    isFetching,
    error,
  } = useGuestPage(searchName, page, pageSize);

  const guests = data?.guests ?? [];
  const firstGuestNumber = data && guests.length > 0 ? data.page * data.pageSize + 1 : 0;
  const lastGuestNumber = data && guests.length > 0 ? firstGuestNumber + guests.length - 1 : 0;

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
    setPage(0);
    setExpandedGuestId(null);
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

        {!isLoading && !isError && guests.length > 0 && <GuestSearchResults
          guests={guests}
          expandedGuestId={expandedGuestId}
          onToggleGuest={(guestId) => setExpandedGuestId(expandedGuestId === guestId ? null : guestId)}
        />}

        {isFetching && !isLoading && (
          <p className="mt-3 text-sm text-gray-400">
            Refreshing guests...
          </p>
        )}

        {!isLoading && !isError && data && data.totalGuests > 0 && (
          <nav aria-label="Guest pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              Showing {firstGuestNumber}–{lastGuestNumber} of {data.totalGuests} guests
            </span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1">
                <span>Per page</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                    setExpandedGuestId(null);
                  }}
                  className="rounded-md border border-gray-300 px-2 py-1"
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
              <button
                type="button"
                disabled={page === 0}
                onClick={() => {
                  setPage((p) => p - 1);
                  setExpandedGuestId(null);
                }}
                className="min-h-10 rounded-md border border-gray-300 px-3 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <span>
                Page {page + 1} of {Math.max(data.totalPages, 1)}
              </span>
              <button
                type="button"
                disabled={page + 1 >= data.totalPages}
                onClick={() => {
                  setPage((p) => p + 1);
                  setExpandedGuestId(null);
                }}
                className="min-h-10 rounded-md border border-gray-300 px-3 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </nav>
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
