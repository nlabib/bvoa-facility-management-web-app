import { useState, type FormEvent } from "react";

export default function ActivityLogPage() {
  const [guestId, setGuestId] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [activityType, setActivityType] = useState("Dinner");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setSaving(true);

    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          guestId: Number(guestId),
          facilityId: Number(facilityId),
          activityType,
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to record activity.");
      }

      setMessage("Activity recorded successfully!");
      setGuestId("");
      setFacilityId("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-6 p-6">
      <h1 className="text-2xl font-bold">
        Record Guest Activity
      </h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="guestId" className="block font-medium">
            Guest ID
          </label>
          <input
            id="guestId"
            type="number"
            min="1"
            step="1"
            required
            value={guestId}
            onChange={(e) => setGuestId(e.target.value)}
            className="w-full rounded border p-2"
          />
        </div>

        <div>
          <label htmlFor="facilityId" className="block font-medium">
            Facility ID
          </label>
          <input
            id="facilityId"
            type="number"
            min="1"
            step="1"
            required
            value={facilityId}
            onChange={(e) => setFacilityId(e.target.value)}
            className="w-full rounded border p-2"
          />
        </div>

        <div>
          <label htmlFor="activityType" className="block font-medium">
            Activity
          </label>
          <select
            id="activityType"
            value={activityType}
            onChange={(e) => setActivityType(e.target.value)}
            className="w-full rounded border p-2"
          >
            <option value="Dinner">Dinner</option>
            <option value="Breakfast">Breakfast</option>
            <option value="Laundry">Laundry</option>
            <option value="Shower">Shower</option>
            <option value="Movie Night">Movie Night</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50"
        >
          {saving ? "Saving..." : "Record Activity"}
        </button>
      </form>

      {message && <p role="status">{message}</p>}
    </div>
  );
}
