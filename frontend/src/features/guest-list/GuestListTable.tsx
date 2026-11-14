import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Reservation, ReservationInput, StorageBinOption } from "../../api/reservationApi";
import type { RoomListItem } from "../../api/roomApi";
import { getActiveSuspensions } from "../../api/suspensionApi";
import { GuestListEntryEditor } from "./GuestListEntryEditor";
import { canSelectBin, currentServiceDate, formatLateArrivalReason, formatStatus, selectableStatuses, showsCheckInConfirmation } from "./workflow";
import GuestProgramsPanel from "../programs/GuestProgramsPanel";

interface Props {
  reservations: Reservation[];
  bins: StorageBinOption[];
  rooms: RoomListItem[];
  canAssignRooms: boolean;
  roomPending: boolean;
  roomsError: boolean;
  expandedId: number | null;
  binPending: boolean;
  onToggleExpanded: (id: number) => void;
  onEdit: (reservation: Reservation, input: Pick<ReservationInput, "lateArrivalReason">) => void;
  onBinChange: (reservation: Reservation, storageBinId: number | null) => void;
  onRoomChange: (reservation: Reservation, roomId: number | null) => void;
  onStatusChange: (reservation: Reservation, status: string) => void;
  onOpenNotes: (reservation: Reservation) => void;
  onOpenAttendance: (reservation: Reservation) => void;
  onRequestRemoval: (reservation: Reservation) => void;
}

function displayGuestListName(reservation: Reservation) {
  if (!reservation.preferredName) return reservation.requestedName;
  return reservation.lastName
    ? `“${reservation.preferredName}” ${reservation.lastName}`
    : `“${reservation.preferredName}”`;
}

export function GuestListPrintTable({ reservations, title }: { reservations: Reservation[]; title: string }) {
  return <section className="hidden print:block"><h1 className="mb-4 text-2xl font-semibold">{title}</h1>
    <table className="w-full border-collapse text-left text-sm"><thead><tr><th>Name</th><th>Info</th><th>Bin</th><th>Room</th><th>Status</th><th>Notes</th></tr></thead><tbody>{reservations.map((reservation) => <tr key={reservation.reservationId}><td>{displayGuestListName(reservation)}</td><td>{formatLateArrivalReason(reservation.lateArrivalReason)}</td><td>{reservation.assignedBinLabel ?? (reservation.lastAssignedBinLabel ? `Unassigned (last assigned: Bin ${reservation.lastAssignedBinLabel})` : "Unassigned")}</td><td>{reservation.assignedRoomName ?? "Unassigned"}</td><td>{formatStatus(reservation.status)}</td><td>{reservation.notes || "—"}</td></tr>)}</tbody></table>
  </section>;
}

export function GuestListTable({ reservations, bins, rooms, canAssignRooms, roomPending, roomsError, expandedId, binPending, onToggleExpanded, onEdit, onBinChange, onRoomChange, onStatusChange, onOpenNotes, onOpenAttendance, onRequestRemoval }: Props) {
  const activeGuestListDate = currentServiceDate();
  const guestIds = reservations.flatMap((reservation) => reservation.listedGuestId === null ? [] : [reservation.listedGuestId]);
  const activeSuspensions = useQuery({
    queryKey: ["suspensions", "active", guestIds],
    queryFn: () => getActiveSuspensions(guestIds),
    enabled: guestIds.length > 0,
  });
  const suspendedGuestIds = new Set((activeSuspensions.data ?? []).map((suspension) => suspension.guestId));

  return <div className="guest-list-table-wrap"><table className="guest-list-table"><thead><tr>
    <th>Name</th><th>Info</th><th>Bin</th><th>Room</th><th>Status</th><th>Event Attendance</th><th>Notes</th><th>Update</th>
  </tr></thead><tbody>{reservations.map((reservation) => <Fragment key={reservation.reservationId}>
    <tr>
      <td><button type="button" onClick={() => onToggleExpanded(reservation.reservationId)} className="guest-list-name-button" aria-expanded={expandedId === reservation.reservationId}>
        <span className="guest-list-identity"><span>{displayGuestListName(reservation)}</span>{reservation.listedGuestId !== null && suspendedGuestIds.has(reservation.listedGuestId) && <span className="guest-list-suspension-status">(Currently suspended)</span>}{reservation.guestProfileDeleted && <span className="guest-list-profile-deleted">(Guest profile deleted)</span>}</span>
        <span className={`guest-list-confirmation${showsCheckInConfirmation(reservation.status) ? "" : " guest-list-confirmation-placeholder"}`} aria-hidden={!showsCheckInConfirmation(reservation.status)}>{showsCheckInConfirmation(reservation.status) ? (reservation.confirmationCount === 2 ? "Fully checked-in" : `Check-in confirmation: ${reservation.confirmationCount}/2`) : "Check-in confirmation: 0/2"}</span>
      </button></td>
      <td className="text-gray-600">{formatLateArrivalReason(reservation.lateArrivalReason)}</td>
      <td className="p-3"><select value={reservation.assignedBinId ?? (reservation.serviceDate < activeGuestListDate ? "" : reservation.binSelectionMade ? "unassigned" : "")} disabled={binPending || !canSelectBin(reservation.status)} onChange={(event) => onBinChange(reservation, event.target.value === "unassigned" ? null : Number(event.target.value))} className="guest-list-bin-select rounded border p-1 disabled:cursor-not-allowed disabled:bg-gray-100" aria-label={`Bin for ${reservation.requestedName}`}>
        <option value="" disabled>Select an option</option><option value="unassigned">Unassigned</option>
        {bins.map((storageBin) => <option key={storageBin.id} value={storageBin.id} disabled={!storageBin.available && storageBin.id !== reservation.assignedBinId}>Bin {storageBin.label}{storageBin.programName ? ` · ${storageBin.programName}` : ""}{storageBin.available || storageBin.id === reservation.assignedBinId ? "" : " (unavailable)"}</option>)}
      </select>
      {!reservation.assignedBinId && (reservation.lastBinWasUnassigned
        ? <span className="mt-1 block text-xs text-gray-500">Last assigned: Unassigned</span>
        : reservation.lastAssignedBinLabel != null && <span className="mt-1 block text-xs text-gray-500">Last assigned: Bin {reservation.lastAssignedBinLabel}</span>)}
      </td>
      <td className="p-3">
        {canAssignRooms && reservation.checkedInGuestId !== null && ["CHECKED_IN", "OVERFLOW"].includes(reservation.status) ? (
          <select value={reservation.assignedRoomId ?? ""} disabled={roomPending || roomsError} onChange={(event) => onRoomChange(reservation, event.target.value === "" ? null : Number(event.target.value))} className="rounded border p-1 disabled:cursor-not-allowed disabled:bg-gray-100" aria-label={`Room for ${reservation.requestedName}`}>
            <option value="">Unassigned</option>
            {rooms.map((room) => <option key={room.id} value={room.id} disabled={room.capacity !== null && room.occupancyCount >= room.capacity && room.id !== reservation.assignedRoomId}>{room.name}{room.capacity === null ? "" : ` (${room.occupancyCount}/${room.capacity})`}</option>)}
          </select>
        ) : <span>{reservation.assignedRoomName ?? "—"}</span>}
      </td>
      <td className="p-3"><select value={reservation.status} onChange={(event) => onStatusChange(reservation, event.target.value)} className="rounded border p-1"><option value={reservation.status}>{formatStatus(reservation.status)}</option>{selectableStatuses.filter((value) => value !== reservation.status).map((value) => <option key={value} value={value}>{formatStatus(value)}</option>)}</select></td>
      <td className="p-3"><button type="button" disabled={reservation.listedGuestId === null} title={reservation.listedGuestId === null ? "Attendance needs a linked guest profile" : undefined} onClick={() => onOpenAttendance(reservation)} className="rounded border px-2 py-1 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-400">Log / View</button></td><td className="p-3"><button type="button" onClick={() => onOpenNotes(reservation)} className="rounded border px-2 py-1 hover:bg-gray-50">{reservation.notes ? "View" : "Add"}</button></td><td className="p-3"><button type="button" onClick={() => onRequestRemoval(reservation)} className="rounded border border-red-300 px-2 py-1 text-red-700 hover:bg-red-50">Remove</button></td>
    </tr>
    {expandedId === reservation.reservationId && <tr className="guest-list-expanded-row"><td colSpan={8} className="guest-list-expanded-cell"><div className="guest-list-expanded-panel"><div className="flex flex-wrap gap-2">
      {reservation.listedGuestId ? <Link to="/guests/$guestId" params={{ guestId: String(reservation.listedGuestId) }} search={{ from: "guest-list" }} className="rounded border bg-white px-2 py-1">Guest Profile</Link> : <button disabled className="rounded border bg-white px-2 py-1 text-gray-400">Guest Profile</button>}
      {reservation.listedGuestId ? <Link to="/guests/$guestId" params={{ guestId: String(reservation.listedGuestId) }} search={{ from: "guest-list", tab: "Suspension" }} className="rounded border bg-white px-2 py-1">Apply Suspension</Link> : <button disabled title="Suspensions need a linked guest profile" className="rounded border bg-white px-2 py-1 text-gray-400">Apply Suspension</button>}<button disabled title="Verification letters are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Third Party Verification</button><button disabled title="Emergency contacts are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Emergency Contacts</button><button disabled title="Intake surveys are not implemented" className="rounded border bg-white px-2 py-1 text-gray-400">Intake Survey ✕</button><button disabled title="Profile merging is out of scope" className="rounded border bg-white px-2 py-1 text-gray-400">Merge</button><button disabled title="Profiles should be archived through an audited workflow" className="rounded border bg-white px-2 py-1 text-gray-400">Archive</button>
    </div><div className="guest-list-entry-editor"><GuestListEntryEditor reservation={reservation} onSubmit={(input) => onEdit(reservation, input)} /></div>
      {reservation.listedGuestId !== null && <div className="mt-3"><GuestProgramsPanel guestId={reservation.listedGuestId} /></div>}
    </div></td></tr>}
  </Fragment>)}</tbody></table></div>;
}
