import { useState } from "react";
import axios from "axios";
import { Plus, Search } from "lucide-react";

import { useGuests, useGuestSearch } from "../../hooks/useGuests";
import CreateGuestModal from "./CreateGuestModal";
import "../../features/guest-list/guest-list.css";
import GuestSearchResults from "./GuestSearchResults";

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
      </div>

      {/* Create Guest Modal */}
      <CreateGuestModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

    </div>
  );
}
