import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminAccess } from "../api/adminAccessApi";
import {
  assignStorageBinProgram,
  getStorageBinInventory,
  listBinProgramOptions,
  markStorageBinClean,
} from "../api/storageBinApi";

function displayDate(value: string | null) {
  if (!value) return "Never";
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

export default function StorageBinsPage() {
  const queryClient = useQueryClient();
  const inventory = useQuery({
    queryKey: ["storage-bin-inventory"],
    queryFn: getStorageBinInventory,
  });
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const programOptions = useQuery({
    queryKey: ["storage-bin-program-options"],
    queryFn: listBinProgramOptions,
    enabled: access.data?.canManageStorageBins === true,
  });
  const markClean = useMutation({
    mutationFn: markStorageBinClean,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
      ]);
    },
  });
  const assignProgram = useMutation({
    mutationFn: ({ binId, programId }: { binId: number; programId: number | null }) =>
      assignStorageBinProgram(binId, programId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["partner-programs"] }),
        queryClient.invalidateQueries({ queryKey: ["guest-program-options"] }),
      ]);
    },
  });
  const errorMessage = axios.isAxiosError(inventory.error) && inventory.error.response?.status === 403
    ? "You do not have permission to manage storage-bin inventory."
    : "Could not load storage-bin inventory.";

  return (
    <main className="w-full space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-gray-900">Storage Bins</h1>
        <p className="mt-1 text-sm text-gray-600">
          Review bin availability, program allocations, and linen status. Set program bin allocations on the Programs page.
        </p>
      </header>

      {inventory.isPending && <p className="text-gray-500">Loading storage bins…</p>}
      {inventory.isError && <p role="alert" className="text-red-600">{errorMessage}</p>}
      {markClean.isError && (
        <p role="alert" className="text-red-600">
          {axios.isAxiosError(markClean.error) && markClean.error.response?.status === 409
            ? "This bin is currently assigned and cannot be marked clean."
            : "Could not update this bin’s cleaning status."}
        </p>
      )}
      {assignProgram.isError && (
        <p role="alert" className="text-red-600">
          {axios.isAxiosError(assignProgram.error) && assignProgram.error.response?.status === 409
            ? "This program has no unallocated bin capacity. Increase its allocated bins before assigning another bin."
            : "Could not update this bin’s program allocation."}
        </p>
      )}
      {programOptions.isError && access.data?.canManageStorageBins && (
        <p role="alert" className="text-red-600">Could not load programs for bin allocation.</p>
      )}
      {markClean.isSuccess && (
        <p role="status" className="text-green-700">Bin cleaning status updated.</p>
      )}

      {inventory.isSuccess && inventory.data.length === 0 && (
        <p className="rounded border border-gray-200 bg-white p-4 text-gray-600">
          No storage bins are configured for this facility.
        </p>
      )}

      {inventory.isSuccess && inventory.data.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Bin</th>
                <th scope="col" className="px-4 py-3 font-medium">Availability</th>
                <th scope="col" className="px-4 py-3 font-medium">Assigned program</th>
                <th scope="col" className="px-4 py-3 font-medium">Linen status</th>
                <th scope="col" className="px-4 py-3 font-medium">Last used</th>
                <th scope="col" className="px-4 py-3 font-medium">Last washed</th>
                <th scope="col" className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {inventory.data.map((bin) => {
                const needsCleaning = bin.linensFresh !== true;
                const cleaningThisBin = markClean.isPending && markClean.variables === bin.id;
                return (
                  <tr key={bin.id} className="border-t border-gray-200">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {bin.binNumber ?? `Bin ${bin.id}`}
                    </td>
                    <td className="px-4 py-3">
                      <span className={bin.available ? "text-green-700" : "text-blue-700"}>
                        {bin.available ? "Available" : "In use"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {access.data?.canManageStorageBins ? (
                        <select
                          value={bin.programId ?? ""}
                          disabled={programOptions.isPending || assignProgram.isPending || !bin.available}
                          onChange={(event) => assignProgram.mutate({
                            binId: bin.id,
                            programId: event.target.value === "" ? null : Number(event.target.value),
                          })}
                          className="max-w-64 rounded border bg-white px-2 py-1 disabled:cursor-not-allowed disabled:bg-gray-100"
                          aria-label={`Program for bin ${bin.binNumber ?? bin.id}`}
                        >
                          <option value="">No program</option>
                          {(programOptions.data ?? []).map((program) => (
                            <option key={program.id} value={program.id} disabled={!program.enabled}>
                              {program.displayName}{program.enabled ? "" : " (Inactive)"}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-gray-700">{bin.programName ?? "—"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={needsCleaning ? "text-amber-700" : "text-green-700"}>
                        {needsCleaning ? "Needs cleaning" : "Clean"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{displayDate(bin.lastUsedDate)}</td>
                    <td className="px-4 py-3 text-gray-600">{displayDate(bin.lastWashedDate)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={!bin.available || !needsCleaning || markClean.isPending}
                        onClick={() => markClean.mutate(bin.id)}
                        className="cursor-pointer rounded border border-gray-300 px-3 py-1.5 text-gray-800 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {cleaningThisBin ? "Saving…" : "Mark clean"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
