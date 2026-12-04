import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Plus, X } from "lucide-react";
import {
  createPartnerProgram,
  deletePartnerProgram,
  listShelterPrograms,
  updatePartnerProgram,
  type ShelterProgram,
} from "./programApi";
import { getAdminAccess } from "../../api/adminAccessApi";
import { RoomActionsMenu } from "../../components/rooms/RoomActionsMenu";
import {
  getStorageBinInventory,
  setPartnerProgramBinAllocation,
  type StorageBinInventoryItem,
} from "../../api/storageBinApi";
import "./programs.css";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? fallback;
  }
  return fallback;
}

function ProgramFormModal({ program, onClose }: { program?: ShelterProgram; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(program?.code ?? "");
  const [displayName, setDisplayName] = useState(program?.displayName ?? "");
  const [description, setDescription] = useState(program?.description ?? "");
  const [programType, setProgramType] = useState<"INTERNAL" | "EXTERNAL">(
    program?.programType ?? "INTERNAL",
  );
  const [allocatedBins, setAllocatedBins] = useState(String(program?.allocatedBins ?? 0));
  const [enabled, setEnabled] = useState(program?.enabled ?? true);
  const [hasCheckInDeadline, setHasCheckInDeadline] = useState(
    program?.checkInDeadline !== null && program?.checkInDeadline !== undefined,
  );
  const [checkInDeadline, setCheckInDeadline] = useState(
    program?.checkInDeadline?.slice(0, 5) ?? "",
  );
  const bins = useQuery({
    queryKey: ["storage-bin-inventory"],
    queryFn: getStorageBinInventory,
  });
  const [selectedBinIdsOverride, setSelectedBinIdsOverride] = useState<number[] | null>(null);
  const initiallyAllocatedBinIds = useMemo(
    () =>
      program
        ? (bins.data ?? []).filter((bin) => bin.programId === program.id).map((bin) => bin.id)
        : [],
    [bins.data, program],
  );
  const selectedBinIds = selectedBinIdsOverride ?? initiallyAllocatedBinIds;
  const setSelectedBinIds = (updater: (current: number[]) => number[]) => {
    setSelectedBinIdsOverride(updater(selectedBinIds));
  };

  const update = useMutation({
    mutationFn: async () => {
      const targetCount = Number(allocatedBins);
      if (program) {
        await setPartnerProgramBinAllocation(program.id, selectedBinIds, targetCount);
        await updatePartnerProgram(program.id, {
          displayName: displayName.trim(),
          description: description.trim(),
          programType,
          allocatedBins: targetCount,
          enabled,
          checkInDeadline: hasCheckInDeadline ? checkInDeadline : null,
        });
        return;
      }
      const created = await createPartnerProgram({
        code: code.trim(),
        displayName: displayName.trim(),
        description: description.trim(),
        programType,
        allocatedBins: 0,
        checkInDeadline: hasCheckInDeadline ? checkInDeadline : null,
      });
      await setPartnerProgramBinAllocation(created.id, selectedBinIds, targetCount);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["partner-programs"] }),
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-program-options"] }),
        queryClient.invalidateQueries({ queryKey: ["guest-program-options"] }),
      ]);
      onClose();
    },
  });

  return (
    <div className="program-modal-overlay">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="program-form-title"
        className="program-modal"
      >
        <div className="program-modal__header">
          <h2
            id="program-form-title"
            className="program-modal__title"
          >
            {program ? "Edit Program" : "Add Program"}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="program-modal__close-button"
          >
            <X size={20} />
          </button>
        </div>
        <form
          className="program-form"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate();
          }}
        >
          {!program && (
            <label className="program-form__label">
              Program code
              <input
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))
                }
                required
                maxLength={100}
                pattern="[A-Z][A-Z0-9_]{1,99}"
                placeholder="COMMUNITY_PARTNER"
                className="program-form__input"
              />
            </label>
          )}
          <label className="program-form__label">
            Program name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              maxLength={255}
              className="program-form__input"
            />
          </label>
          <fieldset className="program-form__fieldset">
            <legend className="program-form__legend">Check-in deadline</legend>
            <label className="program-form__checkbox-label">
              <input
                type="checkbox"
                checked={!hasCheckInDeadline}
                onChange={(event) => setHasCheckInDeadline(!event.target.checked)}
              />
              No check-in deadline — keep the program’s bed/bin reserved
            </label>
            {hasCheckInDeadline && (
              <label className="program-form__label program-form__label--deadline">
                Guests must check in by
                <input
                  type="time"
                  value={checkInDeadline}
                  onChange={(event) => setCheckInDeadline(event.target.value)}
                  required
                  className="program-form__input"
                />
                <span className="program-form__hint">
                  Un-checked-in guests are released at this facility-local time.
                </span>
              </label>
            )}
          </fieldset>
          <label className="program-form__label">
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className="program-form__textarea"
            />
          </label>
          <label className="program-form__label">
            Program type
            <select
              value={programType}
              onChange={(event) => setProgramType(event.target.value as "INTERNAL" | "EXTERNAL")}
              className="program-form__input program-form__select"
            >
              <option value="INTERNAL">Internal</option>
              <option value="EXTERNAL">External</option>
            </select>
          </label>
          <label className="program-form__label">
            Allocated bins
            <input
              type="number"
              min={0}
              step={1}
              required
              value={allocatedBins}
              onChange={(event) => setAllocatedBins(event.target.value)}
              className="program-form__input"
            />
            <span className="program-form__hint">
              Select exactly this many physical bins below. A program cannot enroll more
              participants than its allocated bins.
            </span>
          </label>
          {bins.isPending && <p className="program-form__hint">Loading available bins…</p>}
          {bins.isError && (
            <p
              role="alert"
              className="program-form__error"
            >
              Could not load storage bins.
            </p>
          )}
          {bins.isSuccess && (
            <fieldset className="program-form__fieldset">
              <legend className="program-form__legend">Allocate physical bins</legend>
              <p className="program-form__hint">
                {selectedBinIds.length} of {allocatedBins === "" ? 0 : Number(allocatedBins)} bins
                selected
              </p>
              <div className="program-form__bins">
                {bins.data.map((bin: StorageBinInventoryItem) => {
                  const assignedToAnotherProgram =
                    bin.programId !== null && bin.programId !== program?.id;
                  const checked = selectedBinIds.includes(bin.id);
                  const checkedButInUse = checked && !bin.available;
                  return (
                    <label
                      key={bin.id}
                      className={`program-form__bin${assignedToAnotherProgram ? " program-form__bin--disabled" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={
                          assignedToAnotherProgram ||
                          checkedButInUse ||
                          update.isPending ||
                          (selectedBinIds.length >= Number(allocatedBins) && !checked)
                        }
                        onChange={(event) =>
                          setSelectedBinIds((current) =>
                            event.target.checked
                              ? [...current, bin.id]
                              : current.filter((id) => id !== bin.id),
                          )
                        }
                      />
                      <span>{bin.binNumber ?? `Bin ${bin.id}`}</span>
                      {assignedToAnotherProgram && (
                        <small>{bin.programName ?? "Assigned program"}</small>
                      )}
                      {checkedButInUse && <small>In use — cannot remove</small>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <label className="program-form__checkbox-label">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
            />
            Active
          </label>
          {update.isError && (
            <p
              role="alert"
              className="program-form__error"
            >
              {getErrorMessage(update.error, "Could not update the program.")}
            </p>
          )}
          <div className="program-form__actions">
            <button
              type="button"
              onClick={onClose}
              className="program-button program-button--secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                update.isPending ||
                !displayName.trim() ||
                allocatedBins === "" ||
                selectedBinIds.length !== Number(allocatedBins) ||
                (hasCheckInDeadline && !checkInDeadline)
              }
              className="program-button program-button--primary"
            >
              {update.isPending ? "Saving…" : program ? "Save changes" : "Add program"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function PartnerProgramsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [programToEdit, setProgramToEdit] = useState<ShelterProgram | null>(null);
  const [programToDelete, setProgramToDelete] = useState<ShelterProgram | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const queryClient = useQueryClient();
  const programs = useQuery({
    queryKey: ["partner-programs"],
    queryFn: listShelterPrograms,
  });
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const remove = useMutation({
    mutationFn: (programId: number) => deletePartnerProgram(programId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["partner-programs"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-program-options"] }),
        queryClient.invalidateQueries({ queryKey: ["guest-program-options"] }),
      ]);
      setProgramToDelete(null);
    },
  });
  const searchedPrograms = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return (programs.data ?? []).filter(
      (program) => !term || program.displayName.toLocaleLowerCase().includes(term),
    );
  }, [programs.data, search]);
  const activeCount = searchedPrograms.filter((program) => program.enabled).length;
  const filteredPrograms = searchedPrograms.filter(
    (program) =>
      statusFilter === "ALL" || (statusFilter === "ACTIVE" ? program.enabled : !program.enabled),
  );
  const canManagePrograms = access.data?.canManagePrograms === true;

  return (
    <main className="programs-page">
      <header className="programs-page__header">
        <div>
          <h1 className="programs-page__title">Partner Programs</h1>
          <p className="programs-page__intro">
            View internal and external programs, enrollment, and bin usage.
          </p>
        </div>
        {canManagePrograms && (
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="programs-page__add"
          >
            <Plus size={18} />
            Add program
          </button>
        )}
      </header>

      <section
        aria-label="Program filters"
        className="programs-filters"
      >
        <label className="programs-filters__label">
          Search programs
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by program name"
            className="programs-filters__input"
          />
        </label>
      </section>
      <div
        className="programs-status-filters"
        role="group"
        aria-label="Filter programs by status"
      >
        <p className="programs-status-filters__copy">Filter programs by status.</p>
        <div className="programs-status-filters__list">
          {(
            [
              ["ALL", "All", searchedPrograms.length],
              ["ACTIVE", "Active", activeCount],
              ["INACTIVE", "Inactive", searchedPrograms.length - activeCount],
            ] as [StatusFilter, string, number][]
          ).map(([status, label, count]) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              aria-pressed={statusFilter === status}
              className={`programs-status-filter${statusFilter === status ? " programs-status-filter--active" : ""}`}
            >
              {label} · {count}
            </button>
          ))}
        </div>
      </div>

      {programs.isPending && <p className="programs-page__loading">Loading programs…</p>}
      {programs.isError && (
        <p
          role="alert"
          className="programs-page__error"
        >
          {getErrorMessage(programs.error, "Could not load programs.")}
        </p>
      )}
      {programs.isSuccess && programs.data.length === 0 && (
        <p className="programs-page__empty">No programs are configured for this facility.</p>
      )}
      {programs.isSuccess && programs.data.length > 0 && filteredPrograms.length === 0 && (
        <p className="programs-page__empty">No programs match these filters.</p>
      )}
      {filteredPrograms.length > 0 && (
        <div className="programs-table-wrap">
          <table className="programs-table">
            <thead>
              <tr>
                <th scope="col">Program Name</th>
                <th scope="col">Type</th>
                <th scope="col">Description</th>
                <th scope="col">Enrolled Participants</th>
                <th scope="col">Allocated Bins</th>
                <th scope="col">Bins Occupied</th>
                <th scope="col">Check-In Deadline</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPrograms.map((program) => (
                <tr key={program.id}>
                  <td className="programs-table__name">{program.displayName}</td>
                  <td className="programs-table__text">
                    {program.programType === "INTERNAL" ? "Internal" : "External"}
                  </td>
                  <td className="programs-table__description">{program.description || "—"}</td>
                  <td className="programs-table__text">{program.enrolledParticipants}</td>
                  <td className="programs-table__text">{program.allocatedBins}</td>
                  <td className="programs-table__text">{program.binsOccupied}</td>
                  <td className="programs-table__text">
                    {program.checkInDeadline
                      ? `${program.checkInDeadline.slice(0, 5)} local`
                      : "No deadline"}
                  </td>
                  <td>
                    <span
                      className={`programs-status ${program.enabled ? "programs-status--active" : "programs-status--inactive"}`}
                    >
                      {program.enabled ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    {canManagePrograms && (
                      <RoomActionsMenu
                        item={{ name: program.displayName }}
                        onEdit={() => setProgramToEdit(program)}
                        onDelete={() => {
                          remove.reset();
                          setProgramToDelete(program);
                        }}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {programToEdit && (
        <ProgramFormModal
          program={programToEdit}
          onClose={() => setProgramToEdit(null)}
        />
      )}
      {isCreateOpen && <ProgramFormModal onClose={() => setIsCreateOpen(false)} />}
      {programToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-program-title"
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
          >
            <h2
              id="delete-program-title"
              className="text-xl font-semibold"
            >
              Delete {programToDelete.displayName}?
            </h2>
            <p className="mt-3 text-sm text-gray-600">
              This will permanently delete the program, its bin allocations, participant records,
              and guest-list history. Do you want to continue?
            </p>
            {remove.isError && (
              <p
                role="alert"
                className="mt-3 text-sm text-red-600"
              >
                {getErrorMessage(remove.error, "Could not delete the program.")}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => setProgramToDelete(null)}
                className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
              >
                No, keep program
              </button>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(programToDelete.id)}
                className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
              >
                {remove.isPending ? "Deleting…" : "Yes, delete program"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
