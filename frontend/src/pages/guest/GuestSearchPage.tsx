import { useState } from "react";
import axios from "axios";
import { Plus, Search } from "lucide-react";

import { useGuestPage } from "../../features/guests/useGuests";
import CreateGuestModal from "./CreateGuestModal";
import "../../features/guest-list/guest-list.css";
import GuestSearchResults from "./GuestSearchResults";
import { usePermissions } from "../../lib/usePermissions";
import "./guest-search.css";

export default function GuestSearchPage() {
  const [searchInput, setSearchInput] = useState("");
  const [searchName, setSearchName] = useState<string | null>(null);
  const [suspendedOnly, setSuspendedOnly] = useState(false);

  const { can } = usePermissions();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [expandedGuestId, setExpandedGuestId] = useState<number | null>(null);

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  const { data, isLoading, isError, isFetching, error } = useGuestPage(searchName, page, pageSize, suspendedOnly);

  const guests = data?.guests ?? [];
  const firstGuestNumber = data && guests.length > 0 ? data.page * data.pageSize + 1 : 0;
  const lastGuestNumber = data && guests.length > 0 ? firstGuestNumber + guests.length - 1 : 0;

  const errorStatus = axios.isAxiosError(error) ? error.response?.status : undefined;
  const errorMessage =
    errorStatus === 401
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
    <div className="guest-search-page">
      {/* Search and Create Guest */}
      <div className="guest-search-page__toolbar">
        <form
          onSubmit={handleSearch}
          className="guest-search-page__form"
        >
          <input
            type="text"
            placeholder="Search for guests..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="guest-search-page__input"
          />

          <button
            type="submit"
            aria-label="Search guests"
            className="guest-search-page__search-button"
          >
            <Search size={20} />
          </button>
        </form>

        {can("GUEST_CREATE") && (
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="guest-search-page__create-button"
          >
            <Plus size={18} />
            <span className="guest-search-page__create-label">Create Guest</span>
          </button>
        )}
      </div>

      {/* Guest Results */}
      <div className="guest-search-page__results">
        <div className="guest-search-page__results-header">
          <h2 className="guest-search-page__heading">Guests</h2>
          <button type="button" className="guest-search-page__filter-button" aria-pressed={suspendedOnly} onClick={() => { setSuspendedOnly((value) => !value); setPage(0); setExpandedGuestId(null); }}>
            Suspended only
          </button>
        </div>

        {isLoading && <p className="guest-search-page__loading">Loading guests...</p>}

        {isError && (
          <p
            role="alert"
            className="guest-search-page__error"
          >
            {errorMessage}
          </p>
        )}

        {!isLoading && !isError && guests.length === 0 && (
          <p className="guest-search-page__empty">No guests found.</p>
        )}

        {!isLoading && !isError && guests.length > 0 && (
          <GuestSearchResults
            guests={guests}
            expandedGuestId={expandedGuestId}
            onToggleGuest={(guestId) =>
              setExpandedGuestId(expandedGuestId === guestId ? null : guestId)
            }
          />
        )}

        {isFetching && !isLoading && (
          <p className="guest-search-page__refreshing">Refreshing guests...</p>
        )}

        {!isLoading && !isError && data && data.totalGuests > 0 && (
          <nav
            aria-label="Guest pages"
            className="guest-search-page__pagination"
          >
            <span>
              Showing {firstGuestNumber}–{lastGuestNumber} of {data.totalGuests} guests
            </span>
            <div className="guest-search-page__pagination-controls">
              <label className="guest-search-page__page-size">
                <span>Per page</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                    setExpandedGuestId(null);
                  }}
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
                className="guest-search-page__pagination-button"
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
                className="guest-search-page__pagination-button"
              >
                Next
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* Create Guest Modal */}
      {isCreateOpen && <CreateGuestModal onClose={() => setIsCreateOpen(false)} />}
    </div>
  );
}
