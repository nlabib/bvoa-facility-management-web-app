import { Link } from "@tanstack/react-router";
import { displayActivityType, type ActivityRecord } from "../../api/activityApi";
import { formatActivityGuestName } from "./activityDisplay";
import { formatTime } from "../../lib/dates";
import "./activities.css";

interface Props {
  records: ActivityRecord[];
  removing: boolean;
  onUnmark: (record: ActivityRecord) => void;
}

export function ActivityAttendanceTable({ records, removing, onUnmark }: Props) {
  return (
    <div className="activity-attendance-wrap">
      <table className="ui-table activity-attendance-table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Guest</th>
            <th>Activity</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {records.map((entry) => (
            <tr key={entry.id}>
              <td>{formatTime(entry.recordedAt)}</td>
              <td>
                <Link
                  to="/guests/$guestId"
                  params={{ guestId: String(entry.guestId) }}
                  search={{ from: undefined }}
                  className="activity-attendance-link"
                >
                  {formatActivityGuestName(entry)}
                </Link>
              </td>
              <td>{displayActivityType(entry.activityType)}</td>
              <td className="activity-attendance-actions">
                <button
                  type="button"
                  onClick={() => onUnmark(entry)}
                  disabled={removing}
                  className="activity-attendance-unmark"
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
