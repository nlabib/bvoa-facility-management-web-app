# Reservations, Bin Assignment, and Two-Station Check-In

For step-by-step staff instructions, see the [Staff User Guide](STAFF_USER_GUIDE.md#3-daily-guest-and-reservation-workflow).

## Nightly Guest List

Open **Guest List** (`/reservations`) and choose a service date. The next list opens at noon Eastern. Staff can filter by status, print the list, save stay notes, and expand a guest's row to record an **Approved late arrival** reason.

Use **Find or add a guest** to select an existing profile or create a profile by name and add it to the list. The new reservation starts as `CALLED_IN`. The selected profile is recorded as `listed_guest_id`. A profile can appear once per facility and service date among active entries. The create RPC also checks whether a linked guest is suspended for that date.

Reservation requests preserve the name supplied for the request. Names can repeat across people, so they are unsuitable as unique identifiers. The RPC accepts an optional profile link, while the staff Guest List adds a selected or newly created profile. Check-in requires a linked profile and records that profile as `checked_in_guest_id` if the field is empty.

## Check-in workflow

1. **Front entrance.** Click **Check-in** in the **Status** column for a called-in guest. The app sets the status to `CHECKED_IN` and records the front-entrance confirmation. All other statuses display a dropdown. Selecting **Checked In** or **Overflow** from the dropdown also records the front-entrance confirmation.
2. **Room.** On the current service date, the Guest List refreshes the reservation and room occupancy after a status update to **Checked In** or **Overflow**. If staff have room-assignment permission and the guest has no room, it automatically assigns the guest when exactly one gender-compatible room has space. If several rooms qualify, staff can choose one in the **Room** dropdown. If none qualifies, the guest stays unassigned. The database checks eligibility and capacity again when saving. Check-in and room assignment are separate operations, so a failed room assignment leaves the check-in recorded.
3. **Storage area.** Choose a numbered bin in the **Bin** column, or choose **None** to record that the guest needs no bin. Either choice records the storage-area confirmation. The selection is available for **Checked In** and **Overflow** guests and legacy `BIN_ASSIGNED` entries.

For checked-in and overflow entries, the Guest List displays the confirmation count below the guest's name and shows **Fully checked-in** when both stations are recorded. Each station has one confirmation per reservation.

## Status, deadlines, and history

- The status RPC accepts `CALLED_IN`, `CHECKED_IN`, `OVERFLOW`, `NO_SHOW`, `CANCELLED_EARLY`, `CANCELLED_LATE`, `LEFT_EARLY`, and `LEFT_LATE`. The Guest List provides no direct **No Show**, **Cancelled Early**, or **Cancelled Late** status action for a called-in row. Use the **Notes** field to document the outcome when the status control is unavailable.
- **Remove** is a separate action. It hides the entry from the Guest List, records `CANCELLED_EARLY`, releases any active bin, and retains the reservation and guest profile.
- Returning a stay to **Called In**, marking a no-show or cancellation, or recording **Left Early** or **Left Late** releases the active bin and resets the bin selection. Unexpected departures also mark its linens as needing cleaning.
- At the next noon-Eastern rollover, prior checked-in and overflow stays retain their status. The app releases any active bins as it loads the Guest List or bin options, marks linens as needing cleaning, and shows the last assignment on the historical list.
- A program's configured check-in deadline can release bin and room holds on eligible called-in or legacy bin-assigned reservations. This leaves the reservation status unchanged. The system does not automatically mark ordinary no-shows.

## Storage-bin assignment

The Guest List shows bin numbers and program labels. It lists the least recently used bins first and prefers clean linens when last-use dates match. A program bin is reserved for eligible participants until the configured deadline. Without a deadline, it stays reserved for the program.

The assignment RPC checks the facility and locks the reservation and the selected bin. Partial unique indexes allow one active assignment per bin and per reservation. If another staff member takes the bin first, choose another available bin. Reassignment releases the previous bin and marks its linens as needing cleaning. The app keeps released assignments for history. Staff with inventory permissions can mark available bins clean in **Storage Bins/Linens**.

## Supabase RPCs and permissions

The app sends the active facility as `p_facility_id`. Supabase functions use the signed-in staff identity, enforce the listed permission at that facility, and scope reservation and resource lookups to it.

| Guest List operation | Supabase RPC | Facility permission |
| --- | --- | --- |
| Load a service date | `list_reservations` | `RESERVATION_READ` |
| Add a reservation | `create_reservation` | `RESERVATION_CREATE` |
| Save stay notes or late-arrival reason | `update_reservation` | `RESERVATION_UPDATE` |
| Confirm the front entrance or change status | `update_reservation_status` | `RESERVATION_UPDATE` |
| Remove an entry | `remove_reservation` | `RESERVATION_UPDATE` |
| Load bin choices | `list_bin_options` | `BIN_ASSIGN` |
| Assign, change, or clear a bin and confirm the storage area | `update_reservation_bin` | `BIN_ASSIGN` |
| Load room choices and occupancy | `list_rooms` | `GUEST_READ` |
| Assign, change, or clear a room | `assign_room_to_reservation` | `FACILITY_CONFIGURE` |
| Mark available bins clean | `mark_storage_bin_clean`, `mark_all_available_storage_bins_clean` | `STORAGE_BIN_MANAGE` |

The [database guide](DATABASE_SCHEMA_AND_OPERATIONS.md) describes the reservation, assignment, and confirmation tables. The [workflow acceptance checklist](WORKFLOW_ACCEPTANCE_CHECKLIST.md) covers the staff-facing scenarios.
