import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { ChevronDown, Plus, X } from "lucide-react";
import {
  createPartnerProgram,
  deletePartnerProgram,
  listShelterPrograms,
  updatePartnerProgram,
  type ShelterProgram,
} from "../api/programApi";
import { getAdminAccess } from "../api/adminAccessApi";
import { RoomActionsMenu } from "../components/rooms/RoomActionsMenu";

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
  const [programType, setProgramType] = useState<"INTERNAL" | "EXTERNAL">(program?.programType ?? "INTERNAL");
  const [allocatedBins, setAllocatedBins] = useState(String(program?.allocatedBins ?? 0));
  const [enabled, setEnabled] = useState(program?.enabled ?? true);
  const update = useMutation({
    mutationFn: () => program
      ? updatePartnerProgram(program.id, {
          displayName: displayName.trim(),
          description: description.trim(),
          programType,
          allocatedBins: Number(allocatedBins),
          enabled,
        })
      : createPartnerProgram({
          code: code.trim(),
          displayName: displayName.trim(),
          description: description.trim(),
          programType,
          allocatedBins: Number(allocatedBins),
        }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["partner-programs"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-inventory"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bins"] }),
        queryClient.invalidateQueries({ queryKey: ["storage-bin-program-options"] }),
        queryClient.invalidateQueries({ queryKey: ["guest-program-options"] }),
      ]);
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="program-form-title"
        className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="program-form-title" className="text-xl font-semibold">{program ? "Edit program" : "Add program"}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 hover:bg-gray-100">
            <X size={20} />
          </button>
        </div>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate();
          }}
        >
          {!program && (
            <label className="block text-sm font-medium">
              Program code
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_"))}
                required
                maxLength={100}
                pattern="[A-Z][A-Z0-9_]{1,99}"
                placeholder="COMMUNITY_PARTNER"
                className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
              />
            </label>
          )}
          <label className="block text-sm font-medium">
            Program name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              maxLength={255}
              className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
            />
          </label>
          <label className="block text-sm font-medium">
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded-md border p-3 font-normal"
            />
          </label>
          <label className="block text-sm font-medium">
            Program type
            <select
              value={programType}
              onChange={(event) => setProgramType(event.target.value as "INTERNAL" | "EXTERNAL")}
              className="mt-1 h-10 w-full rounded-md border bg-white px-3 font-normal"
            >
              <option value="INTERNAL">Internal</option>
              <option value="EXTERNAL">External</option>
            </select>
          </label>
          <label className="block text-sm font-medium">
            Allocated bins
            <input
              type="number"
              min={0}
              step={1}
              required
              value={allocatedBins}
              onChange={(event) => setAllocatedBins(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
            />
            <span className="mt-1 block text-xs font-normal text-gray-500">
              Available physical bins will be assigned automatically. A program cannot enroll more participants than its allocated bins.
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            Active
          </label>
          {update.isError && (
            <p role="alert" className="text-sm text-red-600">
              {getErrorMessage(update.error, "Could not update the program.")}
            </p>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Cancel</button>
            <button
              type="submit"
              disabled={update.isPending || !displayName.trim() || allocatedBins === ""}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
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
  const filteredPrograms = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return (programs.data ?? []).filter((program) => {
      const matchesSearch = !term
        || program.displayName.toLocaleLowerCase().includes(term);
      const matchesStatus = statusFilter === "ALL"
        || (statusFilter === "ACTIVE" ? program.enabled : !program.enabled);
      return matchesSearch && matchesStatus;
    });
  }, [programs.data, search, statusFilter]);
  const canManagePrograms = access.data?.canManagePrograms === true;

  return (
    <main className="w-full space-y-6 p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Partner Programs</h1>
          <p className="mt-1 text-sm text-gray-600">View internal and external programs, enrollment, and bin usage.</p>
        </div>
        {canManagePrograms && (
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="flex h-10 items-center gap-2 rounded-md bg-blue-600 px-4 text-sm text-white hover:bg-blue-700"
          >
            <Plus size={18} />
            Add program
          </button>
        )}
      </header>

      <section aria-label="Program filters" className="flex flex-wrap gap-3">
        <label className="min-w-60 flex-1 text-sm font-medium text-gray-700">
          Search programs
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by program name"
            className="mt-1 h-10 w-full rounded-md border px-3 font-normal"
          />
        </label>
        <label className="w-full text-sm font-medium text-gray-700 sm:w-48">
          Status
          <span className="relative mt-1 block">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="h-10 w-full appearance-none rounded-md border bg-white py-2 pl-3 pr-10 font-normal"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              size={16}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
            />
          </span>
        </label>
      </section>

      {programs.isPending && <p className="text-gray-500">Loading programs…</p>}
      {programs.isError && (
        <p role="alert" className="text-red-600">
          {getErrorMessage(programs.error, "Could not load programs.")}
        </p>
      )}
      {programs.isSuccess && programs.data.length === 0 && (
        <p className="rounded-lg border bg-white p-4 text-gray-600">No programs are configured for this facility.</p>
      )}
      {programs.isSuccess && programs.data.length > 0 && filteredPrograms.length === 0 && (
        <p className="rounded-lg border bg-white p-4 text-gray-600">No programs match these filters.</p>
      )}
      {filteredPrograms.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Program name</th>
                <th scope="col" className="px-4 py-3 font-medium">Type</th>
                <th scope="col" className="px-4 py-3 font-medium">Description</th>
                <th scope="col" className="px-4 py-3 font-medium">Enrolled participants</th>
                <th scope="col" className="px-4 py-3 font-medium">Allocated bins</th>
                <th scope="col" className="px-4 py-3 font-medium">Bins occupied</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPrograms.map((program) => (
                <tr key={program.id} className="border-t border-gray-200 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{program.displayName}</td>
                  <td className="px-4 py-3 text-gray-700">{program.programType === "INTERNAL" ? "Internal" : "External"}</td>
                  <td className="max-w-72 px-4 py-3 text-gray-700">{program.description || "—"}</td>
                  <td className="px-4 py-3 text-gray-700">{program.enrolledParticipants}</td>
                  <td className="px-4 py-3 text-gray-700">{program.allocatedBins}</td>
                  <td className="px-4 py-3 text-gray-700">{program.binsOccupied}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${program.enabled ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}`}>
                      {program.enabled ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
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

      {programToEdit && <ProgramFormModal program={programToEdit} onClose={() => setProgramToEdit(null)} />}
      {isCreateOpen && <ProgramFormModal onClose={() => setIsCreateOpen(false)} />}
      {programToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-program-title"
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
          >
            <h2 id="delete-program-title" className="text-xl font-semibold">Delete {programToDelete.displayName}?</h2>
            <p className="mt-3 text-sm text-gray-600">
              This program can only be deleted if it has no allocated bins, participants, or guest-list history.
            </p>
            {remove.isError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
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
                Cancel
              </button>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(programToDelete.id)}
                className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
              >
                {remove.isPending ? "Deleting…" : "Delete program"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
