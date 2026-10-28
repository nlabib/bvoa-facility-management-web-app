import { useState } from "react";
import { useGuestSearch } from "../../hooks/useGuests";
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
  const orderedGuests = [...(result.data ?? [])].sort((a, b) =>
    Number(listedGuestIds.has(a.id)) - Number(listedGuestIds.has(b.id)));

  return <section className="guest-list-search">
    <h2 className="font-semibold">Find or add a guest</h2>
    <p className="mt-1 text-sm text-gray-600">Search profiles by name, then add the selected profile to this date’s guest list.</p>
    <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="First, last, or preferred name" className="guest-list-search-input mt-3" />
    {cleanName && <div className="guest-list-search-results">
      <button type="button" onClick={() => { void onCreate(cleanName).then(() => setTerm("")); }} className="guest-list-search-create">
        + Create profile and add “{cleanName}”
      </button>
      {result.isLoading && <p className="px-3 py-2 text-sm text-gray-500">Searching profiles…</p>}
      {orderedGuests.map((guest) => {
        const alreadyListed = listedGuestIds.has(guest.id);
        const displayName = formatGuestSearchName(guest);
        return <div key={guest.id} className="guest-list-search-row">
          <span>{displayName}</span>
          <button type="button" disabled={alreadyListed} title={alreadyListed ? "Already on list" : "Add to guest list"} onClick={() => { void onAddExisting(guest.id, guest.name).then(() => setTerm("")); }} className="guest-list-add-button" aria-label={alreadyListed ? `${displayName} is already on the guest list` : `Add ${displayName} to guest list`}>
            {alreadyListed ? "✓" : "+"}
          </button>
        </div>;
      })}
      {!result.isLoading && result.data?.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">No matching profiles.</p>}
    </div>}
  </section>;
}
