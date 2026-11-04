import { Pencil } from "lucide-react";

import type { Guest } from "../../api/guestApi";

interface GuestProfileHeaderProps {
  guest: Guest;
  onEdit: () => void;
}

export default function GuestProfileHeader({ guest, onEdit }: GuestProfileHeaderProps) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">
          {guest.preferredName || guest.name}
        </h1>
        {guest.preferredName && <p className="mt-1 text-sm font-medium text-gray-700">Full name: {guest.name}</p>}
        <p className="mt-1 text-sm text-gray-500">Guest ID: {guest.id}</p>
      </div>
      <button type="button" onClick={onEdit} className="flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
        <Pencil size={18} />
        Edit Guest
      </button>
    </div>
  );
}
