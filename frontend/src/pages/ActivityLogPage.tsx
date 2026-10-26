import { useState, type SubmitEvent } from "react";
import { recordActivity } from "../api/activityApi";

const activityTypes = ["Dinner", "Breakfast", "Laundry", "Shower", "Movie Night"];

export default function ActivityLogPage() {
  const [guestId, setGuestId] = useState("");
  const [activityType, setActivityType] = useState(activityTypes[0]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSaving(true);
    try {
      await recordActivity(Number(guestId), activityType);
      setMessage("Activity recorded successfully.");
      setGuestId("");
    } catch {
      setMessage("Unable to record activity.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="mx-auto w-full max-w-lg space-y-6 p-6">
    <h1 className="text-2xl font-bold">Record guest activity</h1>
    <form onSubmit={submit} className="space-y-4 rounded border bg-white p-4">
      <label className="block font-medium">Guest ID
        <input type="number" min="1" step="1" required value={guestId} onChange={(event) => setGuestId(event.target.value)} className="mt-1 w-full rounded border p-2" />
      </label>
      <label className="block font-medium">Activity
        <select value={activityType} onChange={(event) => setActivityType(event.target.value)} className="mt-1 w-full rounded border p-2">
          {activityTypes.map((activity) => <option key={activity}>{activity}</option>)}
        </select>
      </label>
      <button disabled={saving} className="w-full rounded bg-blue-600 p-2 text-white disabled:opacity-50">{saving ? "Saving…" : "Record activity"}</button>
    </form>
    {message && <p role="status">{message}</p>}
  </main>;
}
