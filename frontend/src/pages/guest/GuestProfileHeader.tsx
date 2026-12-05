import { Pencil } from "lucide-react";

import type { Guest } from "../../features/guests/guestApi";
import "./guest-profile.css";

interface GuestProfileHeaderProps {
  guest: Guest;
  /** Omit to hide the Edit button (staff without GUEST_UPDATE). */
  onEdit?: () => void;
}

export default function GuestProfileHeader({ guest, onEdit }: GuestProfileHeaderProps) {
  return (
    <div className="guest-profile-header">
      <div>
        <h1 className="guest-profile-title">{guest.preferredName || guest.name}</h1>
        {guest.preferredName && <p className="guest-profile-full-name">Full name: {guest.name}</p>}
        <p className="guest-profile-meta">Guest ID: {guest.id}</p>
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
