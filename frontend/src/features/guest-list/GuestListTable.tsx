import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Reservation, ReservationInput, StorageBinOption } from "../../api/reservationApi";
import type { RoomListItem } from "../../api/roomApi";
import { getActiveSuspensions } from "../../api/suspensionApi";
import { getIntakeSurveyStatus, INTAKE_SURVEY_STATUS_QUERY_KEY } from "../../api/surveyApi";
import { IntakeSurveyDialog } from "./IntakeSurveyDialog";
import { getRulesAgreementStatus } from "../../api/guestDocumentsApi";
import type { ActivityRecord } from "../../api/activityApi";
import { GuestListEntryEditor } from "./GuestListEntryEditor";
import {
  canSelectBin,
  compareBinOptions,
  currentServiceDate,
  formatLateArrivalReason,
  formatStatus,
  selectableStatuses,
  showsCheckInConfirmation,
} from "./workflow";
import GuestProgramsPanel from "../programs/GuestProgramsPanel";
import { roomGenderAllows } from "../../lib/gender";
import GuestSuspensionDialog from "../../pages/guest/GuestSuspensionDialog";
import { displayGuestListName } from "../../api/guestDisplay";

interface Props {
  reservations: Reservation[];
  bins: StorageBinOption[];
  rooms: RoomListItem[];
  canAssignRooms: boolean;
  canAdministerSurvey: boolean;
  roomPending: boolean;
  roomsError: boolean;
  expandedId: number | null;
  binPending: boolean;
  statusPending: boolean;
  onToggleExpanded: (id: number) => void;
  onEdit: (reservation: Reservation, input: Pick<ReservationInput, "lateArrivalReason">) => void;
  onBinChange: (reservation: Reservation, storageBinId: number | null) => void;
  onRoomChange: (reservation: Reservation, roomId: number | null) => void;
  onStatusChange: (reservation: Reservation, status: string) => void;
  onSaveNotes: (reservation: Reservation, notes: string) => Promise<void>;
  onOpenAttendance: (reservation: Reservation) => void;
  onRequestRemoval: (reservation: Reservation) => void;
}

function displayGuestListInfo(reservation: Reservation) {
  const parts = [formatLateArrivalReason(reservation.lateArrivalReason)];
  if (reservation.activeProgramNames?.length)
    parts.push(`Programs: ${reservation.activeProgramNames.join(", ")}`);
  return parts.filter((part) => part !== "—").join(" · ") || "—";
}

function binIsReservedForAnotherProgram(bin: StorageBinOption, reservation: Reservation) {
  // Older cached Guest List payloads may not yet have this field. Treat a
  // missing membership list as no matching enrollment, which keeps the bin
  // reserved until the deadline rather than exposing it.
  if (!bin.programId || reservation.activeProgramIds?.includes(bin.programId)) return false;
  if (!bin.checkInDeadline) return true;
  const now = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return now < bin.checkInDeadline.slice(0, 5);
}

function displayEventAttendance(reservation: Reservation, activities: ActivityRecord[]) {
  if (reservation.listedGuestId === null) return "—";
  const attendedEvents = [
    ...new Set(
      activities
        .filter((activity) => activity.guestId === reservation.listedGuestId)
        .map((activity) => activity.activityType),
    ),
  ];
  return attendedEvents.join(", ") || "—";
}

function displayPrintedBin(reservation: Reservation, bins: StorageBinOption[]) {
  if (reservation.assignedBinLabel != null) {
    const bin = bins.find((item) => item.id === reservation.assignedBinId);
    const program = bin?.programCode || bin?.programName;
    return `Bin ${reservation.assignedBinLabel}${program ? ` · ${program}` : ""}`;
  }
  if (reservation.lastAssignedBinLabel != null) {
    return `None (last assigned: Bin ${reservation.lastAssignedBinLabel})`;
  }
  return reservation.binSelectionMade ? "None" : "Not selected";
}

export function GuestListPrintTable({
  reservations,
  activities,
  bins,
  title,
  binSummary,
}: {
  reservations: Reservation[];
  activities: ActivityRecord[];
  bins: StorageBinOption[];
  title: string;
  binSummary: {
    vacant: number;
    total: number;
    programs: { id: number; name: string; vacant: number; total: number }[];
  } | null;
}) {
  return (
    <section className="hidden print:block">
      <h1 className="guest-list-print-title">{title}</h1>
      <div className="guest-list-print-bins">
        <strong>
          Current vacant bins:{" "}
          {binSummary ? `${binSummary.vacant} / ${binSummary.total}` : "Unavailable"}
        </strong>
        {binSummary?.programs.map((program) => (
          <p key={program.id}>
            {program.name}: {program.vacant} / {program.total} vacant
          </p>
        ))}
      </div>
      <table className="ui-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Info</th>
            <th>Bin</th>
            <th>Room</th>
            <th>Status</th>
            <th>Event Attendance</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {reservations.map((reservation) => (
            <tr key={reservation.reservationId}>
              <td>{displayGuestListName(reservation)}</td>
              <td>{displayGuestListInfo(reservation)}</td>
              <td>{displayPrintedBin(reservation, bins)}</td>
              <td>{reservation.assignedRoomName ?? "Unassigned"}</td>
              <td>{formatStatus(reservation.status)}</td>
              <td>{displayEventAttendance(reservation, activities)}</td>
              <td>{reservation.notes || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function NotesInput({
  reservation,
  onSave,
}: {
  reservation: Reservation;
  onSave: Props["onSaveNotes"];
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const value = draft ?? reservation.notes ?? "";
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const resize = () => {
      textarea.style.height = "auto";
      textarea.style.height = `${textarea.scrollHeight + textarea.offsetHeight - textarea.clientHeight}px`;
    };
    resize();
    let width = textarea.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = textarea.getBoundingClientRect().width;
      if (nextWidth !== width) {
        width = nextWidth;
        resize();
      }
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [value]);
  async function save() {
    setPending(true);
    setError(false);
    try {
      await onSave(reservation, value);
      setDraft(null);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <div>
      <textarea
        ref={textareaRef}
        aria-label={`Notes for ${reservation.requestedName}`}
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        disabled={pending}
        className="guest-list-inline-note"
        rows={2}
        placeholder="Add note"
      />
      {draft !== null && (
        <button
          type="button"
          onClick={() => void save()}
          disabled={pending}
          className="guest-list-action-button"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      )}
      {error && (
        <p
          role="alert"
          className="guest-list-panel-error"
        >
          Could not save note. Try again.
        </p>
      )}
    </div>
  );
}

export function GuestListTable({
  reservations,
  bins,
  rooms,
  canAssignRooms,
  canAdministerSurvey,
  roomPending,
  roomsError,
  expandedId,
  binPending,
  statusPending,
  onToggleExpanded,
  onEdit,
  onBinChange,
  onRoomChange,
  onStatusChange,
  onSaveNotes,
  onOpenAttendance,
  onRequestRemoval,
}: Props) {
  const [programsGuestId, setProgramsGuestId] = useState<number | null>(null);
  const [suspensionGuest, setSuspensionGuest] = useState<{ id: number; name: string } | null>(null);
  const activeGuestListDate = currentServiceDate();
  const guestIds = reservations.flatMap((reservation) =>
    reservation.listedGuestId === null ? [] : [reservation.listedGuestId],
  );
  const activeSuspensions = useQuery({
    queryKey: ["suspensions", "active", guestIds],
    queryFn: () => getActiveSuspensions(guestIds),
    enabled: guestIds.length > 0,
  });
  const suspendedGuestIds = new Set(
    (activeSuspensions.data ?? []).map((suspension) => suspension.guestId),
  );
  const surveyStatus = useQuery({
    queryKey: [...INTAKE_SURVEY_STATUS_QUERY_KEY, guestIds],
    queryFn: () => getIntakeSurveyStatus(guestIds),
    enabled: canAdministerSurvey && guestIds.length > 0,
  });
  const surveyedGuestIds = new Set(surveyStatus.data ?? []);
  const [surveyGuest, setSurveyGuest] = useState<{ id: number; name: string } | null>(null);
  const rulesAgreements = useQuery({
    queryKey: ["guests", "rules-agreement-status", guestIds],
    queryFn: () => getRulesAgreementStatus(guestIds),
    enabled: guestIds.length > 0,
  });
  const signedRulesGuestIds = new Set(rulesAgreements.data ?? []);

  return (
    <div className="guest-list-table-wrap">
      <table className="guest-list-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Info</th>
            <th>Bin</th>
            <th>Room</th>
            <th>Status</th>
            <th>Event Attendance</th>
            <th>Notes</th>
            <th>Update</th>
          </tr>
        </thead>
        <tbody>
          {reservations.map((reservation) => (
            <Fragment key={reservation.reservationId}>
              <tr>
                <td>
                  <button
                    type="button"
                    onClick={() => onToggleExpanded(reservation.reservationId)}
                    className="guest-list-name-button"
                    aria-expanded={expandedId === reservation.reservationId}
                  >
                    <span className="guest-list-identity">
                      <span>{displayGuestListName(reservation)}</span>
                      {reservation.listedGuestId !== null &&
                        suspendedGuestIds.has(reservation.listedGuestId) && (
                          <span className="guest-list-suspension-status">
                            (Currently suspended)
                          </span>
                        )}
                      {reservation.listedGuestId !== null &&
                        rulesAgreements.isSuccess &&
                        (signedRulesGuestIds.has(reservation.listedGuestId) ? (
                          <span className="guest-list-rules guest-list-rules--signed">
                            Rules signed ✓
                          </span>
                        ) : (
                          <span className="guest-list-rules guest-list-rules--missing">
                            Rules not signed
                          </span>
                        ))}
                      {reservation.guestProfileDeleted && (
                        <span className="guest-list-profile-deleted">(Guest profile deleted)</span>
                      )}
                    </span>
                    <span
                      className={`guest-list-confirmation${showsCheckInConfirmation(reservation.status) ? "" : " guest-list-confirmation-placeholder"}${showsCheckInConfirmation(reservation.status) && reservation.confirmationCount === 1 ? " guest-list-confirmation--pending" : ""}`}
                      aria-hidden={!showsCheckInConfirmation(reservation.status)}
                    >
                      {showsCheckInConfirmation(reservation.status)
                        ? reservation.confirmationCount === 2
                          ? "Fully checked-in"
                          : `Check-in confirmation: ${reservation.confirmationCount}/2`
                        : "Check-in confirmation: 0/2"}
                    </span>
                  </button>
                </td>
                <td className="guest-list-cell--muted">{displayGuestListInfo(reservation)}</td>
                <td>
                  <select
                    value={
                      reservation.assignedBinId ??
                      (reservation.serviceDate < activeGuestListDate
                        ? ""
                        : reservation.binSelectionMade
                          ? "unassigned"
                          : "")
                    }
                    disabled={binPending || !canSelectBin(reservation.status)}
                    onChange={(event) =>
                      onBinChange(
                        reservation,
                        event.target.value === "unassigned" ? null : Number(event.target.value),
                      )
                    }
                    className="guest-list-select guest-list-bin-select"
                    aria-label={`Bin for ${reservation.requestedName}`}
                  >
                    <option
                      value=""
                      disabled
                    >
                      Select
                    </option>
                    <option value="unassigned">None</option>
                    {bins
                      .filter(
                        (storageBin) =>
                          !binIsReservedForAnotherProgram(storageBin, reservation) ||
                          storageBin.id === reservation.assignedBinId,
                      )
                      .sort(compareBinOptions)
                      .map((storageBin) => (
                        <option
                          key={storageBin.id}
                          value={storageBin.id}
                          disabled={
                            !storageBin.available && storageBin.id !== reservation.assignedBinId
                          }
                        >
                          Bin {storageBin.label}
                          {storageBin.programCode ? ` · ${storageBin.programCode}` : ""}
                          {storageBin.available || storageBin.id === reservation.assignedBinId
                            ? ""
                            : " (unavailable)"}
                        </option>
                      ))}
                  </select>
                  {!reservation.assignedBinId &&
                    (reservation.lastBinWasUnassigned ? (
                      <span className="guest-list-last-bin">Last assigned: None</span>
                    ) : (
                      reservation.lastAssignedBinLabel != null && (
                        <span className="guest-list-last-bin">
                          Last assigned: Bin {reservation.lastAssignedBinLabel}
                        </span>
                      )
                    ))}
                </td>
                <td>
                  {canAssignRooms &&
                  reservation.checkedInGuestId !== null &&
                  ["CHECKED_IN", "OVERFLOW"].includes(reservation.status) ? (
                    <select
                      value={reservation.assignedRoomId ?? ""}
                      disabled={roomPending || roomsError}
                      onChange={(event) =>
                        onRoomChange(
                          reservation,
                          event.target.value === "" ? null : Number(event.target.value),
                        )
                      }
                      className="guest-list-select"
                      aria-label={`Room for ${reservation.requestedName}`}
                    >
                      <option value="">Unassigned</option>
                      {rooms
                        .filter((room) =>
                          roomGenderAllows(reservation.checkedInGuestGender, room.gender),
                        )
                        .map((room) => (
                          <option
                            key={room.id}
                            value={room.id}
                            disabled={
                              room.capacity !== null &&
                              room.occupancyCount >= room.capacity &&
                              room.id !== reservation.assignedRoomId
                            }
                          >
                            {room.name}
                            {room.capacity === null
                              ? ""
                              : ` (${room.occupancyCount}/${room.capacity})`}
                          </option>
                        ))}
                    </select>
                  ) : (
                    <span>{reservation.assignedRoomName ?? "—"}</span>
                  )}
                </td>
                <td>
                  {reservation.status === "CALLED_IN" ? (
                    <button
                      type="button"
                      disabled={statusPending}
                      onClick={() => onStatusChange(reservation, "CHECKED_IN")}
                      className="guest-list-action-button"
                      aria-label={`Check-in for ${reservation.requestedName}`}
                    >
                      Check-in
                    </button>
                  ) : (
                    <select
                      value={reservation.status}
                      disabled={statusPending}
                      onChange={(event) => onStatusChange(reservation, event.target.value)}
                      className="guest-list-select"
                      aria-label={`Status for ${reservation.requestedName}`}
                    >
                      <option value={reservation.status}>{formatStatus(reservation.status)}</option>
                      {selectableStatuses
                        .filter((value) => value !== reservation.status)
                        .map((value) => (
                          <option
                            key={value}
                            value={value}
                          >
                            {formatStatus(value)}
                          </option>
                        ))}
                    </select>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    disabled={reservation.listedGuestId === null}
                    title={
                      reservation.listedGuestId === null
                        ? "Attendance needs a linked guest profile"
                        : undefined
                    }
                    onClick={() => onOpenAttendance(reservation)}
                    className="guest-list-action-button"
                  >
                    Log / View
                  </button>
                </td>
                <td>
                  <NotesInput
                    reservation={reservation}
                    onSave={onSaveNotes}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => onRequestRemoval(reservation)}
                    className="guest-list-remove-button"
                  >
                    Remove
                  </button>
                </td>
              </tr>
              {expandedId === reservation.reservationId && (
                <tr className="guest-list-expanded-row">
                  <td
                    colSpan={8}
                    className="guest-list-expanded-cell"
                  >
                    <div className="guest-list-expanded-panel">
                      <div className="guest-list-profile-actions">
                        {reservation.listedGuestId ? (
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(reservation.listedGuestId) }}
                            search={{ from: "guest-list" }}
                            className="ui-compact-button"
                          >
                            Guest Profile
                          </Link>
                        ) : (
                          <button
                            disabled
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Guest Profile
                          </button>
                        )}
                        {reservation.listedGuestId ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSuspensionGuest({
                                id: reservation.listedGuestId!,
                                name: displayGuestListName(reservation),
                              })
                            }
                            className="ui-compact-button"
                          >
                            Apply Suspension
                          </button>
                        ) : (
                          <button
                            disabled
                            title="Suspensions need a linked guest profile"
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Apply Suspension
                          </button>
                        )}
                        {reservation.listedGuestId ? (
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(reservation.listedGuestId) }}
                            search={{ from: "guest-list", tab: "Third Party Verification Letter" }}
                            className="ui-compact-button"
                          >
                            Third Party Verification
                          </Link>
                        ) : (
                          <button
                            disabled
                            title="Verification letters need a linked guest profile"
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Third Party Verification
                          </button>
                        )}
                        {reservation.listedGuestId ? (
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(reservation.listedGuestId) }}
                            search={{ from: "guest-list", tab: "Emergency Contacts" }}
                            className="ui-compact-button"
                          >
                            Emergency Contacts
                          </Link>
                        ) : (
                          <button
                            disabled
                            title="Emergency contacts need a linked guest profile"
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Emergency Contacts
                          </button>
                        )}
                        {reservation.listedGuestId && canAdministerSurvey ? (
                          surveyedGuestIds.has(reservation.listedGuestId) ? (
                            <Link
                              to="/guests/$guestId"
                              params={{ guestId: String(reservation.listedGuestId) }}
                              search={{ from: "guest-list", tab: "Guest Survey" }}
                              className="ui-compact-button guest-list-survey guest-list-survey--done"
                              aria-label="Intake survey completed. Open it on the guest profile"
                            >
                              Intake Survey ✓
                            </Link>
                          ) : (
                            <button
                              type="button"
                              disabled={!surveyStatus.isSuccess}
                              onClick={() =>
                                setSurveyGuest({
                                  id: reservation.listedGuestId!,
                                  name: reservation.requestedName,
                                })
                              }
                              className="ui-compact-button guest-list-survey guest-list-survey--missing"
                              aria-label="Intake survey not completed. Administer it now"
                            >
                              Intake Survey ✗
                            </button>
                          )
                        ) : (
                          <button
                            disabled
                            title={
                              reservation.listedGuestId === null
                                ? "Intake surveys need a linked guest profile"
                                : "You do not have permission to administer intake surveys"
                            }
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Intake Survey
                          </button>
                        )}
                        {reservation.listedGuestId ? (
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(reservation.listedGuestId) }}
                            search={{ from: "guest-list", tab: "Merge" }}
                            className="ui-compact-button"
                          >
                            Merge
                          </Link>
                        ) : (
                          <button
                            disabled
                            title="Merging needs a linked guest profile"
                            className="ui-compact-button ui-compact-button--muted"
                          >
                            Merge
                          </button>
                        )}
                        {reservation.listedGuestId ? (
                          <Link
                            to="/guests/$guestId"
                            params={{ guestId: String(reservation.listedGuestId) }}
                            search={{ from: "guest-list", tab: "Delete" }}
                            className="guest-list-delete-profile"
                          >
                            Delete Guest
                          </Link>
                        ) : (
                          <button
                            disabled
                            className="guest-list-delete-profile guest-list-delete-profile--disabled"
                          >
                            Delete Guest
                          </button>
                        )}
                      </div>
                      <div className="guest-list-entry-editor">
                        <GuestListEntryEditor
                          reservation={reservation}
                          onSubmit={(input) => onEdit(reservation, input)}
                          trailingAction={
                            reservation.listedGuestId !== null && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProgramsGuestId((guestId) =>
                                    guestId === reservation.listedGuestId
                                      ? null
                                      : reservation.listedGuestId,
                                  )
                                }
                                aria-expanded={programsGuestId === reservation.listedGuestId}
                                className="guest-list-programs-toggle"
                              >
                                {programsGuestId === reservation.listedGuestId
                                  ? "Hide programs"
                                  : "View programs"}
                              </button>
                            )
                          }
                        />
                        {reservation.listedGuestId !== null &&
                          programsGuestId === reservation.listedGuestId && (
                            <div className="mt-3">
                              <GuestProgramsPanel guestId={reservation.listedGuestId} />
                            </div>
                          )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {surveyGuest && (
        <IntakeSurveyDialog
          guestId={surveyGuest.id}
          guestName={surveyGuest.name}
          onClose={() => setSurveyGuest(null)}
        />
      )}
      {suspensionGuest && (
        <GuestSuspensionDialog
          guestId={suspensionGuest.id}
          name={suspensionGuest.name}
          onClose={() => setSuspensionGuest(null)}
        />
      )}
    </div>
  );
}
