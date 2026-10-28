import { useState } from "react";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";

import { useDeleteGuest, useEmergencyContacts, useGuest, useMergeGuest, usePotentialDuplicates } from "../../hooks/useGuests";
import DeleteGuestModal from "./DeleteGuestModal";
import EditGuestModal from "./EditGuestModal";
import GuestAttendanceHistory from "./GuestAttendanceHistory";

export default function GuestProfilePage() {
  const navigate = useNavigate();

  const { guestId } = useParams({
    from: "/main/guests/$guestId",
  });
  const { from } = useSearch({ from: "/main/guests/$guestId" });
  const backTo = from === "guest-list" ? "/reservations" : "/guests";
  const backLabel = from === "guest-list" ? "Back to Guest List" : "Back to Guests";

  const id = Number(guestId);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState("Profile");
  const deleteGuest = useDeleteGuest();
  const mergeGuest = useMergeGuest();

  const {
    data: guest,
    isLoading,
    isError,
  } = useGuest(id);
  const emergencyContacts = useEmergencyContacts(id);
  const potentialDuplicates = usePotentialDuplicates(id);

  const profileTabs = [
    "Profile",
    "Suspension",
    "Third Party Verification Letter",
    "Emergency Contacts",
    "Guest Survey",
    "Merge",
    "Delete",
  ];

  function openDeleteConfirmation() {
    deleteGuest.reset();
    setIsDeleting(false);
    setShowDeleteConfirm(true);
  }

  async function handleDelete() {
    setIsDeleting(true);
    try {
      await deleteGuest.mutateAsync(id);
      if (from === "guest-list") {
        await navigate({ to: "/reservations", replace: true });
      } else {
        await navigate({ to: "/guests", replace: true });
      }
    } catch {
      setIsDeleting(false);
      // The confirmation modal displays the mutation error.
    }
  }

  async function handleMerge(targetGuestId: number) {
    await mergeGuest.mutateAsync({ sourceGuestId: id, targetGuestId });
    await navigate({ to: "/guests/$guestId", params: { guestId: String(targetGuestId) }, search: { from } });
  }

  if (isLoading) {
    return (
      <div className="w-full p-6">
        <p className="text-gray-500">Loading guest...</p>
      </div>
    );
  }

  if (isDeleting && (isError || !guest)) {
    return (
      <div className="w-full p-6">
        <p className="text-gray-500">Deleting guest...</p>
      </div>
    );
  }

  if (isError || !guest) {
    return (
      <div className="w-full p-6">
        <p className="text-red-500">Guest not found.</p>

        <button
          type="button"
          onClick={() => navigate({ to: backTo })}
          className="mt-4 cursor-pointer text-blue-600 hover:underline"
        >
          {backLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full p-6">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigate({ to: backTo })}
        className="mb-6 flex cursor-pointer items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft size={18} />
        {backLabel}
      </button>

      {/* Profile header */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            {guest.name}
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Guest ID: {guest.id}
          </p>
        </div>
        <button type="button" onClick={() => setShowEditModal(true)} className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
          <Pencil size={18} />
          Edit Guest
        </button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {profileTabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`cursor-pointer rounded-md px-3 py-2 text-sm ${activeTab === tab ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "Profile" && <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-6 text-lg font-semibold text-gray-900">
          Guest Information
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <p className="mb-1 text-sm text-gray-500">
              Full Name
            </p>

            <p className="font-medium text-gray-900">
              {guest.name}
            </p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">
              Guest ID
            </p>

            <p className="font-medium text-gray-900">
              {guest.id}
            </p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">Middle name(s)</p>
            <p className="font-medium text-gray-900">{guest.middleName ?? "Not recorded"}</p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">Preferred name</p>
            <p className="font-medium text-gray-900">{guest.preferredName ?? "Not recorded"}</p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">Date of birth</p>
            <p className="font-medium text-gray-900">{guest.dateOfBirth ?? "Not recorded"}</p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">Gender</p>
            <p className="font-medium text-gray-900">{guest.gender ?? "Not recorded"}</p>
          </div>

          <div>
            <p className="mb-1 text-sm text-gray-500">Disability affects movement</p>
            <p className="font-medium text-gray-900">{guest.disabilityAffectsMovement ? "Yes" : "No"}</p>
          </div>
        </div>
      </div>}

      {activeTab === "Profile" && <GuestAttendanceHistory guestId={guest.id} />}

      {activeTab === "Emergency Contacts" && <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Emergency Contacts</h2>
        {emergencyContacts.data?.length ? <ul className="space-y-3">
          {emergencyContacts.data.map((contact) => <li key={contact.id} className="rounded border p-3">
            <p className="font-medium">{contact.name}{contact.primary ? " (Primary)" : ""}</p>
            <p className="text-sm text-gray-600">{[contact.relationship, contact.phoneNumber, contact.email].filter(Boolean).join(" · ")}</p>
          </li>)}
        </ul> : <p className="text-gray-500">No emergency contacts recorded.</p>}
      </div>}

      {activeTab === "Merge" && <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="mb-2 text-lg font-semibold text-gray-900">Potential duplicate profiles</h2>
        <p className="mb-4 text-sm text-gray-600">Matches use first name, last name, and date of birth when recorded.</p>
        {potentialDuplicates.data?.length ? <ul className="space-y-3">
          {potentialDuplicates.data.map((candidate) => <li key={candidate.id} className="flex items-center justify-between rounded border p-3">
            <span>{candidate.name} · ID {candidate.id}</span>
            <button type="button" onClick={() => handleMerge(candidate.id)} disabled={mergeGuest.isPending} className="cursor-pointer rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50">Merge into this profile</button>
          </li>)}
        </ul> : <p className="text-gray-500">No potential duplicates found.</p>}
      </div>}

      {["Suspension", "Third Party Verification Letter", "Guest Survey"].includes(activeTab) && <div className="rounded-lg border border-gray-200 bg-white p-6 text-gray-600">
        This section is reserved for the next approved workflow.
      </div>}

      {activeTab === "Delete" && <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <h2 className="mb-3 text-lg font-semibold text-red-900">Delete Guest</h2>
        <button type="button" onClick={openDeleteConfirmation} className="flex cursor-pointer items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"><Trash2 size={18} />Delete Guest</button>
      </div>}

      <EditGuestModal
        key={guest.id}
        guest={guest}
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
      />

      {/* Shared delete confirmation modal */}
      <DeleteGuestModal
        isOpen={showDeleteConfirm}
        guestName={guest.name}
        isPending={deleteGuest.isPending || isDeleting}
        errorMessage={deleteGuest.isError ? "Failed to delete guest. Please try again." : null}
        onClose={() => {
          if (deleteGuest.isPending || isDeleting) return;
          setShowDeleteConfirm(false);
          deleteGuest.reset();
        }}
        onConfirm={handleDelete}
      />
    </div>
  );
}
