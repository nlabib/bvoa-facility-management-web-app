import { useState } from "react";
import { useGuestSearch } from "../guests/useGuests";
import { GUEST_SEARCH_RESULT_LIMIT } from "../guests/guestApi";
import { formatGuestSearchName } from "../../api/guestDisplay";

interface Props {
  listedGuestIds: Set<number>;
  onAddExisting: (id: number, name: string) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
}

export function GuestListSearch({ listedGuestIds, onAddExisting, onCreate }: Props) {
  const [term, setTerm] = useState("");
  const result = useGuestSearch(term.trim(), term.trim().length > 0);
  const cleanName = term.trim();
  const orderedGuests = [...(result.data ?? [])].sort(
    (a, b) => Number(listedGuestIds.has(a.id)) - Number(listedGuestIds.has(b.id)),
  );

  return (
    <section className="guest-list-search">
      <h2 className="guest-list-panel-title">Find or add a guest</h2>
      <p className="guest-list-search-description">
        Search profiles by name, then add the selected profile to this date’s guest list.
      </p>
      <input
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        placeholder="First, last, or preferred name"
        className="guest-list-search-input guest-list-search-input--spaced"
      />
      {cleanName && (
        <div className="guest-list-search-results">
          <button
            type="button"
            onClick={() => {
              void onCreate(cleanName)
                .then(() => setTerm(""))
                .catch(() => {});
            }}
            className="guest-list-search-create"
          >
            + Create profile and add “{cleanName}”
          </button>
          {result.isLoading && <p className="guest-list-search-message">Searching profiles…</p>}
          {orderedGuests.map((guest) => {
            const alreadyListed = listedGuestIds.has(guest.id);
            const displayName = formatGuestSearchName(guest);
            return (
              <div
                key={guest.id}
                className="guest-list-search-row"
              >
                <span>{displayName}</span>
                <button
                  type="button"
                  disabled={alreadyListed}
                  title={alreadyListed ? "Already on list" : "Add to guest list"}
                  onClick={() => {
                    void onAddExisting(guest.id, guest.name)
                      .then(() => setTerm(""))
                      .catch(() => {});
                  }}
                  className="guest-list-add-button"
                  aria-label={
                    alreadyListed
                      ? `${displayName} is already on the guest list`
                      : `Add ${displayName} to guest list`
                  }
                >
                  {alreadyListed ? "✓" : "+"}
                </button>
              </div>
            );
          })}
          {!result.isLoading && result.data?.length === 0 && (
            <p className="guest-list-search-message">No matching profiles.</p>
          )}
          {result.data?.length === GUEST_SEARCH_RESULT_LIMIT && (
            <p className="guest-list-search-message">
              Showing the first {GUEST_SEARCH_RESULT_LIMIT} matches. Type more of the name to narrow
              the list.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
