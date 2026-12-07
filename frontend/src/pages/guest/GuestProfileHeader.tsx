import { Pencil } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import type { Guest } from "../../features/guests/guestApi";
import { getDocumentUrl, listGuestDocuments } from "../../api/guestDocumentsApi";
import { guestDocumentsQueryKey } from "./guestDocumentsQuery";
import "./guest-profile.css";
import "./guest-documents.css";

/** The uploaded photo, else the photo link saved on the profile, else nothing. */
function GuestPhoto({ guest }: { guest: Guest }) {
  const documents = useQuery({
    queryKey: guestDocumentsQueryKey(guest.id),
    queryFn: () => listGuestDocuments(guest.id),
  });
  const photo = documents.data?.find((document) => document.kind === "PHOTO");
  const photoUrl = useQuery({
    queryKey: ["guest-document-url", photo?.storagePath],
    queryFn: () => getDocumentUrl(photo!),
    enabled: photo !== undefined,
    staleTime: 5 * 60 * 1000,
  });
  const src = photo ? photoUrl.data : guest.profilePhotoUrl || undefined;
  if (!src) return null;
  return (
    <img
      src={src}
      alt={`Photo of ${guest.preferredName || guest.name}`}
      className="guest-profile-photo"
    />
  );
}

interface GuestProfileHeaderProps {
  guest: Guest;
  /** Omit to hide the Edit button (staff without GUEST_UPDATE). */
  onEdit?: () => void;
}

export default function GuestProfileHeader({ guest, onEdit }: GuestProfileHeaderProps) {
  return (
    <div className="guest-profile-header">
      <div className="guest-profile-header__identity">
        <GuestPhoto guest={guest} />
        <div>
          <h1 className="guest-profile-title">{guest.preferredName || guest.name}</h1>
          {guest.preferredName && (
            <p className="guest-profile-full-name">Full name: {guest.name}</p>
          )}
          <p className="guest-profile-meta">Guest ID: {guest.id}</p>
        </div>
      </div>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="guest-profile-edit"
        >
          <Pencil size={18} />
          Edit Guest
        </button>
      )}
    </div>
  );
}
