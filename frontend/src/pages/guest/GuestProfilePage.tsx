import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { useGuest } from "../../hooks/useGuests";

export default function GuestProfilePage() {
  const navigate = useNavigate();

  const { guestId } = useParams({
    from: "/main/guests/$guestId",
  });
  const { from } = useSearch({ from: "/main/guests/$guestId" });
  const backTo = from === "guest-list" ? "/reservations" : "/guests";
  const backLabel = from === "guest-list" ? "Back to Guest List" : "Back to Guests";

  const id = Number(guestId);

  const {
    data: guest,
    isLoading,
    isError,
  } = useGuest(id);

  if (isLoading) {
    return (
      <div className="w-full p-6">
        <p className="text-gray-500">Loading guest...</p>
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
      <div className="mb-8">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">
            {guest.name}
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Guest ID: {guest.id}
          </p>
        </div>
      </div>

      {/* Guest information */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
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
        </div>
      </div>
    </div>
  );
}
