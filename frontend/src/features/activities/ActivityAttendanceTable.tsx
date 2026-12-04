import { Link } from "@tanstack/react-router";
import { displayActivityType, type ActivityRecord } from "../../api/activityApi";
import { formatActivityGuestName } from "./activityDisplay";

interface Props {
  records: ActivityRecord[];
  removing: boolean;
  onUnmark: (record: ActivityRecord) => void;
}

export function ActivityAttendanceTable({ records, removing, onUnmark }: Props) {
  return (
    <div className="overflow-x-auto rounded border border-gray-300 bg-white">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="bg-gray-100 text-gray-700">
            <th className="px-3 py-3 font-medium">Time</th>
            <th className="px-3 py-3 font-medium">Guest</th>
            <th className="px-3 py-3 font-medium">Activity</th>
            <th
              className="px-3 py-3 font-medium"
              aria-label="Actions"
            />
          </tr>
        </thead>
        <tbody>
          {records.map((entry) => (
            <tr
              key={entry.id}
              className="border-t border-gray-200 hover:bg-gray-50"
            >
              <td className="px-3 py-3 align-middle">{entry.recordedAt.slice(11, 16)}</td>
              <td className="px-3 py-3 align-middle">
                <Link
                  to="/guests/$guestId"
                  params={{ guestId: String(entry.guestId) }}
                  search={{ from: undefined }}
                  className="inline-flex min-h-10 items-center rounded px-2 text-blue-600 hover:bg-blue-50 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {formatActivityGuestName(entry)}
                </Link>
              </td>
              <td className="px-3 py-3 align-middle">{displayActivityType(entry.activityType)}</td>
              <td className="px-3 py-3 text-right align-middle">
                <button
                  type="button"
                  onClick={() => onUnmark(entry)}
                  disabled={removing}
                  className="min-h-10 rounded px-3 text-red-700 hover:bg-red-50 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50"
                >
                  Unmark
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
