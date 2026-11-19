
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getFacilityConfiguration } from "../api/facilityConfigurationApi";
import { getStorageBinInventory, markStorageBinClean, type StorageBinInventoryItem } from "../api/storageBinApi";
import { getReservations, type Reservation } from "../api/reservationApi";
import { currentServiceDate } from "../features/guest-list/workflow";

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 403) return "You do not have permission to view linen tracking.";
    return error.response?.data?.message ?? error.message;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

function guestName(reservation: Reservation): string {
  if (reservation.preferredName && reservation.lastName) {
    return `${reservation.preferredName} ${reservation.lastName}`;
  }
  return reservation.requestedName;
}

function bedLabel(bin: StorageBinInventoryItem): number {
  return bin.binNumber ?? bin.id;
}

export default function LinenTrackingPage() {
  const queryClient = useQueryClient();
  const serviceDate = currentServiceDate();

  const inventory = useQuery({
    queryKey: ["storage-bin-inventory"],
    queryFn: getStorageBinInventory,
  });
  const reservations = useQuery({
    queryKey: ["reservations", serviceDate],
    queryFn: () => getReservations(serviceDate),
  });
  // Only facility admins can read the configuration; the location just shows "–" otherwise.
  const facility = useQuery({
    queryKey: ["facility-configuration"],
    queryFn: getFacilityConfiguration,
    retry: false,
  });

  const markClean = useMutation({
    mutationFn: (bin: StorageBinInventoryItem) => markStorageBinClean(bin.id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", "bin-summary"] }),
      ]),
  });

  // Bin id -> guest name for tonight's guest list. Names are optional; linen status still shows without them.
  const occupants = new Map(
    (reservations.data ?? [])
      .filter((r) => r.assignedBinId != null)
      .map((r) => [r.assignedBinId, guestName(r)] as const),
  );

  const bins = inventory.data ?? [];
  const counts = inventory.isSuccess
    ? {
        clean: String(bins.filter((bin) => bin.linensFresh === true).length),
        dirty: String(bins.filter((bin) => bin.linensFresh !== true).length),
        total: String(bins.length),
      }
    : { clean: inventory.isError ? "–" : "…", dirty: inventory.isError ? "–" : "…", total: inventory.isError ? "–" : "…" };

  const location = facility.data?.address || facility.data?.name || (facility.isPending ? "…" : "–");

  return (
    <div className="w-full max-w-5xl space-y-6 font-serif">
      <header>
        <h1 className="text-2xl font-normal text-gray-900">Linen Tracking</h1>
        <p className="mt-4 text-sm text-gray-500">Shelter Location: {location}</p>
      </header>

      <div className="flex flex-wrap gap-6 text-sm" aria-label="Linen totals">
        <span>
          <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#0a84ff]" aria-hidden="true" />
          Clean: {counts.clean}/{counts.total}
        </span>
        <span>
          <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#ff1f1f]" aria-hidden="true" />
          Dirty: {counts.dirty}/{counts.total}
        </span>
      </div>

      {markClean.isError && (
        <p role="alert" className="text-red-600">
          {axios.isAxiosError(markClean.error) && markClean.error.response?.status === 409
            ? `Bed ${bedLabel(markClean.variables)} is in use and cannot be marked clean.`
            : errorMessage(markClean.error)}
        </p>
      )}
      {markClean.isSuccess && (
        <p role="status" className="text-green-700">Bed {bedLabel(markClean.variables)} linen marked clean.</p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-left">
          <thead>
            <tr className="border-b-2 border-[#a9aebb] text-base sm:text-lg">
              <th scope="col" className="w-1/5 py-3 font-semibold">Bed #</th>
              <th scope="col" className="py-3 text-center font-semibold">In Use by</th>
              <th scope="col" className="w-1/5 py-3 text-center font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="text-sm sm:text-base">
            {inventory.isPending && (
              <tr><td colSpan={3} className="py-4 text-gray-600">Loading…</td></tr>
            )}
            {inventory.isError && (
              <tr><td colSpan={3} role="alert" className="py-4 text-red-600">{errorMessage(inventory.error)}</td></tr>
            )}
            {inventory.isSuccess && bins.length === 0 && (
              <tr><td colSpan={3} className="py-4 text-gray-600">No storage bins are set up for this facility.</td></tr>
            )}
            {bins.map((bin) => {
              const label = bedLabel(bin);
              const clean = bin.linensFresh === true;
              const inUse = !bin.available;
              const occupant = occupants.get(bin.id);
              const saving = markClean.isPending && markClean.variables?.id === bin.id;
              // The backend marks linen dirty itself when the guest checks out, so only Dirty -> Clean is a user action.
              const title = clean
                ? "Marked dirty automatically when its guest checks out"
                : inUse
                  ? "Can't mark clean while a guest is using this bed"
                  : "Click to mark clean";

              return (
                <tr key={bin.id} className="border-b-2 border-[#a9aebb]">
                  <td className="py-4">{label}</td>
                  <td className={`py-4 text-center ${occupant ? "" : "text-gray-600"}`}>
                    {/* An assigned bin is in use even if tonight's list doesn't show who has it. */}
                    {occupant ?? (inUse ? "In use" : "N/A")}
                  </td>
                  <td className="py-4 text-center">
                    <button
                      type="button"
                      title={title}
                      disabled={clean || inUse || markClean.isPending}
                      onClick={() => markClean.mutate(bin)}
                      aria-label={clean ? `Bed ${label} linen: Clean` : `Bed ${label} linen: Dirty. Mark clean`}
                      className={`min-w-24 rounded-sm px-2.5 py-1.5 text-xs text-white enabled:cursor-pointer enabled:hover:brightness-90 disabled:cursor-default ${
                        clean ? "bg-[#0a84ff]" : "bg-[#ff1f1f]"
                      } ${!clean && inUse ? "opacity-60" : ""}`}
                    >
                      {saving ? "Saving…" : clean ? "Clean" : "Dirty"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
