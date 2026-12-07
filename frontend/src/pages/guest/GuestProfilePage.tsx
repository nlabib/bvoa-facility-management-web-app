import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";

import {
  useDeleteGuest,
  useEmergencyContacts,
  useGuest,
  useMergeGuest,
  usePotentialDuplicates,
} from "../../features/guests/useGuests";
import DeleteGuestModal from "./DeleteGuestModal";
import EditGuestModal from "./EditGuestModal";
import GuestAttendanceHistory from "./GuestAttendanceHistory";
import GuestSuspensionsPanel from "./GuestSuspensionsPanel";
import GuestProfileHeader from "./GuestProfileHeader";
import GuestSurveyPanel from "./GuestSurveyPanel";
import VerificationLetterPanel from "./VerificationLetterPanel";
import GuestDocumentsPanel from "./GuestDocumentsPanel";
import GuestStayHistory from "./GuestStayHistory";
import GuestProgramsPanel from "../../features/programs/GuestProgramsPanel";
import EmergencyContactsPanel from "./EmergencyContactsPanel";
import { getSurveyPermissions } from "../../api/surveyApi";
import { usePermissions } from "../../lib/usePermissions";
import { formatDate } from "../../lib/dates";
import "./guest-profile.css";

export default function GuestProfilePage() {
  const navigate = useNavigate();

  const { guestId } = useParams({
    from: "/main/guests/$guestId",
  });
  const { from, tab } = useSearch({ from: "/main/guests/$guestId" });
  const backTo = from === "guest-list" ? "/reservations" : "/guests";
  const backLabel = from === "guest-list" ? "Back to Guest List" : "Back to Guests";

  const id = Number(guestId);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(tab ?? "Profile");
  const { can } = usePermissions();
  const canUpdateGuest = can("GUEST_UPDATE");
  const deleteGuest = useDeleteGuest();
  const mergeGuest = useMergeGuest();
  const surveyPermissions = useQuery({
    queryKey: ["survey-permissions"],
    queryFn: getSurveyPermissions,
    retry: false,
  });
  const canUseSurvey =
    surveyPermissions.data?.canAdminister === true || surveyPermissions.data?.canRead === true;

  const { data: guest, isLoading, isError } = useGuest(id);
  const emergencyContacts = useEmergencyContacts(id);
  const potentialDuplicates = usePotentialDuplicates(id);

  const profileTabs = [
    "Profile",
    "Suspension",
    "Third Party Verification Letter",
    "Emergency Contacts",
    "Documents",
    ...(canUseSurvey ? ["Guest Survey"] : []),
    ...(canUpdateGuest ? ["Merge", "Delete"] : []),
  ];
  // A tab the staff member can't use (for example from a link) falls back to Profile.
  const visibleTab =
    (surveyPermissions.isSuccess && !canUseSurvey && activeTab === "Guest Survey") ||
    (!canUpdateGuest && (activeTab === "Merge" || activeTab === "Delete"))
      ? "Profile"
      : activeTab;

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
    await navigate({
      to: "/guests/$guestId",
      params: { guestId: String(targetGuestId) },
      search: { from },
    });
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
          className="guest-profile-return"
        >
          {backLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="guest-profile-page">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigate({ to: backTo })}
        className="guest-profile-back"
      >
        <ArrowLeft size={18} />
        {backLabel}
      </button>

      <GuestProfileHeader
        guest={guest}
        onEdit={canUpdateGuest ? () => setShowEditModal(true) : undefined}
      />

      <div className="guest-profile-tabs">
        {profileTabs.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`guest-profile-tab${visibleTab === tab ? " guest-profile-tab--active" : ""}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {visibleTab === "Profile" && (
        <div className="guest-profile-panel">
          <h2 className="guest-profile-panel__title">Guest Information</h2>

          <div className="guest-profile-details">
            <div>
              <p className="guest-profile-details__label">Name</p>
              <p className="guest-profile-details__value">{guest.name}</p>
            </div>
            <div>
              <p className="guest-profile-details__label">Preferred name</p>
              <p className="guest-profile-details__value">
                {guest.preferredName ?? "Not recorded"}
              </p>
            </div>
            <div>
              <p className="guest-profile-details__label">Date of birth</p>
              <p className="guest-profile-details__value">
                {formatDate(guest.dateOfBirth, "Not recorded")}
              </p>
            </div>
            <div>
              <p className="guest-profile-details__label">Gender</p>
              <p className="guest-profile-details__value">{guest.gender ?? "Not recorded"}</p>
            </div>
            <div>
              <p className="guest-profile-details__label">Disability affects movement</p>
              <p className="guest-profile-details__value">
                {guest.disabilityAffectsMovement ? "Yes" : "No"}
              </p>
              {guest.disabilityAffectsMovement && (
                <p className="guest-profile-details__note">
                  {guest.mobilityDisabilityDetails ?? "No disability note recorded."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {visibleTab === "Profile" && <GuestStayHistory guestId={guest.id} />}
      {visibleTab === "Profile" && (
        <div className="mt-6">
          <GuestAttendanceHistory guestId={guest.id} />
        </div>
      )}
      {visibleTab === "Profile" && (
        <div className="mt-6">
          <GuestProgramsPanel guestId={guest.id} />
        </div>
      )}

      {visibleTab === "Emergency Contacts" && (
        <EmergencyContactsPanel
          guestId={guest.id}
          contacts={emergencyContacts.data}
          isLoading={emergencyContacts.isLoading}
          isError={emergencyContacts.isError}
        />
      )}

      {visibleTab === "Merge" && (
        <div className="ui-panel">
          <h2 className="guest-merge__title">Potential duplicate profiles</h2>
          <p className="guest-merge__description">
            Matches use first name, last name, and date of birth when recorded.
          </p>
          {potentialDuplicates.data?.length ? (
            <ul className="guest-merge__list">
              {potentialDuplicates.data.map((candidate) => (
                <li
                  key={candidate.id}
                  className="guest-merge__candidate"
                >
                  <span>
                    {candidate.name} · ID {candidate.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMerge(candidate.id)}
                    disabled={mergeGuest.isPending}
                    className="guest-merge__button"
                  >
                    Merge into this profile
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500">No potential duplicates found.</p>
          )}
        </div>
      )}

      {visibleTab === "Suspension" && <GuestSuspensionsPanel guestId={guest.id} />}

      {visibleTab === "Documents" && <GuestDocumentsPanel guestId={guest.id} />}

      {visibleTab === "Guest Survey" && canUseSurvey && (
        <GuestSurveyPanel
          key={`survey-${guest.id}`}
          guestId={guest.id}
        />
      )}

      {visibleTab === "Third Party Verification Letter" && (
        <VerificationLetterPanel guestId={guest.id} />
      )}

      {visibleTab === "Delete" && (
        <div className="guest-profile-delete">
          <h2>Delete Guest</h2>
          <button
            type="button"
            onClick={openDeleteConfirmation}
            className="guest-profile-delete__button"
          >
            <Trash2 size={18} />
            Delete Guest
          </button>
        </div>
      )}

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
