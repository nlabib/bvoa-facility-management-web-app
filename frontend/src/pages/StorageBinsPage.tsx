import axios from "axios";
import { Printer } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAdminAccess } from "../api/adminAccessApi";
import {
  assignStorageBinProgram,
  getStorageBinInventory,
  listBinProgramOptions,
  markAllAvailableStorageBinsClean,
  markStorageBinClean,
} from "../api/storageBinApi";
import { currentCalendarDate } from "../features/guest-list/workflow";
import "./storage-bins.css";

function displayDate(value: string | null) {
  if (!value) return "Never";
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

function daysSinceLastWash(value: string | null) {
  if (!value) return "Never washed";
  const [year, month, day] = value.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = currentCalendarDate().split("-").map(Number);
  const elapsedDays = Math.max(
    0,
    Math.floor(
      (Date.UTC(todayYear, todayMonth - 1, todayDay) - Date.UTC(year, month - 1, day)) / 86_400_000,
    ),
  );
  return `${elapsedDays} day${elapsedDays === 1 ? "" : "s"} since last wash`;
}

export default function StorageBinsPage() {
  const [showCleanAllConfirm, setShowCleanAllConfirm] = useState(false);
  const [binToMarkClean, setBinToMarkClean] = useState<number | null>(null);
  const [cleaningFilter, setCleaningFilter] = useState<"all" | "clean" | "needs-cleaning">("all");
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
      setBinToMarkClean(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
      ]);
    },
  });
  const markAllClean = useMutation({
    mutationFn: markAllAvailableStorageBinsClean,
    onSuccess: async () => {
      setShowCleanAllConfirm(false);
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
  const errorMessage =
    axios.isAxiosError(inventory.error) && inventory.error.response?.status === 403
      ? "You do not have permission to manage storage-bin inventory."
      : "Could not load storage-bin inventory.";
  const binsToClean = (inventory.data ?? []).filter(
    (bin) => bin.available && bin.linensFresh !== true,
  );
  const binsNeedingWash = (inventory.data ?? []).filter((bin) => bin.linensFresh !== true);
  const cleanBinCount = (inventory.data ?? []).filter((bin) => bin.linensFresh === true).length;
  const needsCleaningCount = (inventory.data ?? []).filter(
    (bin) => bin.linensFresh !== true,
  ).length;
  const visibleBins = (inventory.data ?? []).filter(
    (bin) =>
      cleaningFilter === "all" ||
      (cleaningFilter === "clean" ? bin.linensFresh === true : bin.linensFresh !== true),
  );
  const selectedBin = (inventory.data ?? []).find((bin) => bin.id === binToMarkClean);

  return (
    <main className="storage-bins-page">
      <header>
        <h1 className="storage-bins-page__title">Storage Bins/Linens</h1>
        <p className="storage-bins-page__intro">
          Review bin availability, program allocations, and linen status. Set program bin
          allocations on the Programs page.
        </p>
        {inventory.isSuccess && (
          <div className="storage-bins-page__header-actions">
            <button
              type="button"
              disabled={binsToClean.length === 0 || markAllClean.isPending}
              onClick={() => setShowCleanAllConfirm(true)}
              className="storage-bins-page__clean-all"
            >
              Clean all available bins{binsToClean.length ? ` (${binsToClean.length})` : ""}
            </button>
            <button
              type="button"
              disabled={binsNeedingWash.length === 0}
              onClick={() => window.print()}
              className="storage-bins-page__print"
            >
              <Printer size={16} aria-hidden="true" />
              Print Linens to Wash{binsNeedingWash.length ? ` (${binsNeedingWash.length})` : ""}
            </button>
          </div>
        )}
      </header>

      {inventory.isPending && <p className="storage-bins-page__loading">Loading storage bins…</p>}
      {inventory.isError && (
        <p
          role="alert"
          className="storage-bins-page__error"
        >
          {errorMessage}
        </p>
      )}
      {markClean.isError && (
        <p
          role="alert"
          className="storage-bins-page__error"
        >
          {axios.isAxiosError(markClean.error) && markClean.error.response?.status === 409
            ? "This bin is currently assigned and cannot be marked clean."
            : "Could not update this bin’s cleaning status."}
        </p>
      )}
      {assignProgram.isError && (
        <p
          role="alert"
          className="storage-bins-page__error"
        >
          {axios.isAxiosError(assignProgram.error) && assignProgram.error.response?.status === 409
            ? "This program has no unallocated bin capacity. Increase its allocated bins before assigning another bin."
            : "Could not update this bin’s program allocation."}
        </p>
      )}
      {programOptions.isError && access.data?.canManageStorageBins && (
        <p
          role="alert"
          className="storage-bins-page__error"
        >
          Could not load programs for bin allocation.
        </p>
      )}
      {markClean.isSuccess && (
        <p
          role="status"
          className="storage-bins-page__success"
        >
          Bin cleaning status updated.
        </p>
      )}
      {markAllClean.isError && (
        <p
          role="alert"
          className="storage-bins-page__error"
        >
          Could not update all available bins’ cleaning status.
        </p>
      )}
      {markAllClean.isSuccess && (
        <p
          role="status"
          className="storage-bins-page__success"
        >
          {markAllClean.data} available bin{markAllClean.data === 1 ? "" : "s"} marked clean.
        </p>
      )}

      {inventory.isSuccess && inventory.data.length === 0 && (
        <p className="storage-bins-page__empty">
          No storage bins are configured for this facility.
        </p>
      )}

      {inventory.isSuccess && inventory.data.length > 0 && (
        <>
          <div className="storage-bins-filters">
            <p className="storage-bins-filters__copy">Filter bins by linen status.</p>
            <div className="storage-bins-filter-list">
              <button
                type="button"
                onClick={() => setCleaningFilter("all")}
                aria-pressed={cleaningFilter === "all"}
                className={`storage-bins-filter${cleaningFilter === "all" ? " storage-bins-filter--active" : ""}`}
              >
                All · {inventory.data.length}
              </button>
              <button
                type="button"
                onClick={() => setCleaningFilter("clean")}
                aria-pressed={cleaningFilter === "clean"}
                className={`storage-bins-filter${cleaningFilter === "clean" ? " storage-bins-filter--active" : ""}`}
              >
                Clean · {cleanBinCount}
              </button>
              <button
                type="button"
                onClick={() => setCleaningFilter("needs-cleaning")}
                aria-pressed={cleaningFilter === "needs-cleaning"}
                className={`storage-bins-filter${cleaningFilter === "needs-cleaning" ? " storage-bins-filter--active" : ""}`}
              >
                Needs cleaning · {needsCleaningCount}
              </button>
            </div>
          </div>
          {visibleBins.length === 0 ? (
            <p className="storage-bins-page__empty">No bins match this linen-status filter.</p>
          ) : (
            <div className="storage-bins-table-wrap">
              <table className="storage-bins-table">
                <thead>
                  <tr>
                    <th scope="col">Bin</th>
                    <th scope="col">Availability</th>
                    <th scope="col">Assigned program</th>
                    <th scope="col">Linen status</th>
                    <th scope="col">Last used</th>
                    <th scope="col">Last washed</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleBins.map((bin) => {
                    const needsCleaning = bin.linensFresh !== true;
                    const cleaningThisBin = markClean.isPending && markClean.variables === bin.id;
                    return (
                      <tr key={bin.id}>
                        <td className="storage-bins-table__bin">
                          {bin.binNumber ?? `Bin ${bin.id}`}
                        </td>
                        <td>
                          <span
                            className={
                              bin.available
                                ? "storage-bins-table__availability--available"
                                : "storage-bins-table__availability--in-use"
                            }
                          >
                            {bin.available ? "Available" : "In use"}
                          </span>
                        </td>
                        <td>
                          {access.data?.canManageStorageBins ? (
                            <select
                              value={bin.programId ?? ""}
                              disabled={
                                programOptions.isPending ||
                                assignProgram.isPending ||
                                !bin.available
                              }
                              onChange={(event) =>
                                assignProgram.mutate({
                                  binId: bin.id,
                                  programId:
                                    event.target.value === "" ? null : Number(event.target.value),
                                })
                              }
                              className="storage-bins-table__program-select"
                              aria-label={`Program for bin ${bin.binNumber ?? bin.id}`}
                            >
                              <option value="">No program</option>
                              {(programOptions.data ?? []).map((program) => (
                                <option
                                  key={program.id}
                                  value={program.id}
                                  disabled={!program.enabled}
                                >
                                  {program.displayName}
                                  {program.enabled ? "" : " (Inactive)"}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="storage-bins-table__text">
                              {bin.programName ?? "—"}
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={
                              needsCleaning
                                ? "storage-bins-table__linen--needs-cleaning"
                                : "storage-bins-table__linen--clean"
                            }
                          >
                            {needsCleaning ? "Needs cleaning" : "Clean"}
                          </span>
                        </td>
                        <td className="storage-bins-table__date">
                          <div>{displayDate(bin.lastUsedDate)}</div>
                          <div className="storage-bins-table__wash-age">
                            {daysSinceLastWash(bin.lastWashedDate)}
                          </div>
                        </td>
                        <td className="storage-bins-table__date">
                          {displayDate(bin.lastWashedDate)}
                        </td>
                        <td>
                          <button
                            type="button"
                            disabled={!bin.available || !needsCleaning || markClean.isPending}
                            onClick={() => setBinToMarkClean(bin.id)}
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
        </>
      )}

      {showCleanAllConfirm && (
        <div
          className="storage-bins-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clean-all-bins-title"
        >
          <section className="storage-bins-dialog">
            <h2 id="clean-all-bins-title">Mark all available bins clean?</h2>
            <p>
              This marks {binsToClean.length} available bin{binsToClean.length === 1 ? "" : "s"} as
              clean. Bins currently in use will not be changed.
            </p>
            <div className="storage-bins-dialog__actions">
              <button
                type="button"
                disabled={markAllClean.isPending}
                onClick={() => setShowCleanAllConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={markAllClean.isPending}
                onClick={() => markAllClean.mutate()}
                className="storage-bins-dialog__confirm"
              >
                {markAllClean.isPending ? "Cleaning…" : "Yes, clean all"}
              </button>
            </div>
          </section>
        </div>
      )}

      {selectedBin && (
        <div
          className="storage-bins-dialog-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clean-bin-title"
        >
          <section className="storage-bins-dialog">
            <h2 id="clean-bin-title">
              Mark {selectedBin.binNumber ?? `Bin ${selectedBin.id}`} clean?
            </h2>
            <p>This confirms the linens have been washed and are ready for use.</p>
            <div className="storage-bins-dialog__actions">
              <button
                type="button"
                disabled={markClean.isPending}
                onClick={() => setBinToMarkClean(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={markClean.isPending}
                onClick={() => markClean.mutate(selectedBin.id)}
                className="storage-bins-dialog__confirm"
              >
                {markClean.isPending ? "Saving…" : "Mark Clean"}
              </button>
            </div>
          </section>
        </div>
      )}

      <section
        className="storage-bins-print-root"
        aria-hidden="true"
      >
        <h1>Storage Bins/Linens — Linens to Wash</h1>
        <p>
          Generated {new Date().toLocaleDateString()} · {binsNeedingWash.length} bin
          {binsNeedingWash.length === 1 ? "" : "s"}
        </p>
        {binsNeedingWash.length === 0 ? (
          <p>All bins have clean linens.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Bin</th>
                <th>Last Used</th>
                <th>Last Washed</th>
                <th>Days Since Last Wash</th>
              </tr>
            </thead>
            <tbody>
              {binsNeedingWash.map((bin) => (
                <tr key={bin.id}>
                  <td>{bin.binNumber ?? `Bin ${bin.id}`}</td>
                  <td>{displayDate(bin.lastUsedDate)}</td>
                  <td>{displayDate(bin.lastWashedDate)}</td>
                  <td>{daysSinceLastWash(bin.lastWashedDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
