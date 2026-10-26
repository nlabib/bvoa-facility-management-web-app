import { useState } from "react";
import { Link } from "@tanstack/react-router";
import axios from "axios";
import { Search, Plus, Trash2 } from "lucide-react";

import { useDeleteGuest, useGuests, useGuestSearch } from "../../hooks/useGuests";
import CreateGuestModal from "./CreateGuestModal";
import DeleteGuestModal from "./DeleteGuestModal";
import type { Guest } from "../../api/guestApi";

export default function GuestSearchPage() {
  const [searchInput, setSearchInput] = useState("");
  const [searchName, setSearchName] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [guestToDelete, setGuestToDelete] = useState<Guest | null>(null);
  const deleteGuest = useDeleteGuest();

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

  function openDeleteConfirmation(guest: Guest) {
    deleteGuest.reset();
    setGuestToDelete(guest);
  }

  function closeDeleteConfirmation() {
    if (deleteGuest.isPending) return;
    setGuestToDelete(null);
    deleteGuest.reset();
  }

  async function handleDelete() {
    if (!guestToDelete) return;

    try {
      await deleteGuest.mutateAsync(guestToDelete.id);
      setGuestToDelete(null);
    } catch {
      // The confirmation modal displays the mutation error.
    }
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
          <div className="overflow-hidden rounded-lg border border-gray-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-100 text-gray-700">
                <tr>
                  <th className="px-4 py-3 font-medium">
                    ID
                  </th>

                  <th className="px-4 py-3 font-medium">
                    Guest Name
                  </th>

                  <th className="px-4 py-3 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {guests.map((guest) => (
                  <tr
                    key={guest.id}
                    className="border-t border-gray-200 hover:bg-gray-50"
                  >
                    <td className="px-4 py-3 text-gray-600">
                      {guest.id}
                    </td>

                    <td className="px-4 py-3">
                      <Link
                        to="/guests/$guestId"
                        params={{
                          guestId: String(guest.id),
                        }}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {guest.name}
                      </Link>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDeleteConfirmation(guest)}
                        aria-label={`Delete ${guest.name}`}
                        className="cursor-pointer rounded-md p-2 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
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

      {/* Delete Guest Modal */}
      <DeleteGuestModal
        isOpen={guestToDelete !== null}
        guestName={guestToDelete?.name ?? ""}
        isPending={deleteGuest.isPending}
        errorMessage={deleteGuest.isError ? "Failed to delete guest. Please try again." : null}
        onClose={closeDeleteConfirmation}
        onConfirm={handleDelete}
      />
    </div>
  );
}