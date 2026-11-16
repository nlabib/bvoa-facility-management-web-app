import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminAccess } from "../api/adminAccessApi";
import {
  assignStorageBinProgram,
  getStorageBinInventory,
  listBinProgramOptions,
  markStorageBinClean,
} from "../api/storageBinApi";
import "./storage-bins.css";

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
    <main className="storage-bins-page">
      <header>
        <h1 className="storage-bins-page__title">Storage Bins</h1>
        <p className="storage-bins-page__intro">
          Review bin availability, program allocations, and linen status. Set program bin allocations on the Programs page.
        </p>
      </header>

      {inventory.isPending && <p className="storage-bins-page__loading">Loading storage bins…</p>}
      {inventory.isError && <p role="alert" className="storage-bins-page__error">{errorMessage}</p>}
      {markClean.isError && (
        <p role="alert" className="storage-bins-page__error">
          {axios.isAxiosError(markClean.error) && markClean.error.response?.status === 409
            ? "This bin is currently assigned and cannot be marked clean."
            : "Could not update this bin’s cleaning status."}
        </p>
      )}
      {assignProgram.isError && (
        <p role="alert" className="storage-bins-page__error">
          {axios.isAxiosError(assignProgram.error) && assignProgram.error.response?.status === 409
            ? "This program has no unallocated bin capacity. Increase its allocated bins before assigning another bin."
            : "Could not update this bin’s program allocation."}
        </p>
      )}
      {programOptions.isError && access.data?.canManageStorageBins && (
        <p role="alert" className="storage-bins-page__error">Could not load programs for bin allocation.</p>
      )}
      {markClean.isSuccess && (
        <p role="status" className="storage-bins-page__success">Bin cleaning status updated.</p>
      )}

      {inventory.isSuccess && inventory.data.length === 0 && (
        <p className="storage-bins-page__empty">
          No storage bins are configured for this facility.
        </p>
      )}

      {inventory.isSuccess && inventory.data.length > 0 && (
        <div className="storage-bins-table-wrap">
          <table className="storage-bins-table">
            <thead>
              <tr>
                <th scope="col">Bin</th><th scope="col">Availability</th><th scope="col">Assigned program</th><th scope="col">Linen status</th><th scope="col">Last used</th><th scope="col">Last washed</th><th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {inventory.data.map((bin) => {
                const needsCleaning = bin.linensFresh !== true;
                const cleaningThisBin = markClean.isPending && markClean.variables === bin.id;
                return (
                  <tr key={bin.id}>
                    <td className="storage-bins-table__bin">
                      {bin.binNumber ?? `Bin ${bin.id}`}
                    </td>
                    <td><span className={bin.available ? "storage-bins-table__availability--available" : "storage-bins-table__availability--in-use"}>
                        {bin.available ? "Available" : "In use"}
                      </span>
                    </td>
                    <td>
                      {access.data?.canManageStorageBins ? (
                        <select
                          value={bin.programId ?? ""}
                          disabled={programOptions.isPending || assignProgram.isPending || !bin.available}
                          onChange={(event) => assignProgram.mutate({
                            binId: bin.id,
                            programId: event.target.value === "" ? null : Number(event.target.value),
                          })}
                          className="storage-bins-table__program-select"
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
                        <span className="storage-bins-table__text">{bin.programName ?? "—"}</span>
                      )}
                    </td>
                    <td><span className={needsCleaning ? "storage-bins-table__linen--needs-cleaning" : "storage-bins-table__linen--clean"}>
                        {needsCleaning ? "Needs cleaning" : "Clean"}
                      </span>
                    </td>
                    <td className="storage-bins-table__date">{displayDate(bin.lastUsedDate)}</td>
                    <td className="storage-bins-table__date">{displayDate(bin.lastWashedDate)}</td>
                    <td>
                      <button
                        type="button"
                        disabled={!bin.available || !needsCleaning || markClean.isPending}
                        onClick={() => markClean.mutate(bin.id)}
                        className="storage-bins-table__clean-button"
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
