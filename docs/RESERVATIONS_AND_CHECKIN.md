# Reservations, Bin Assignment, and Two-Station Check-In

## Boundary between a request and a guest profile

A nightly reservation is **not** a guest profile. At call-in, staff record the
name the caller gives, the facility, the service date, program/eligibility
information, and the reservation outcome. That allows a fast name-only
workflow and avoids incorrectly joining a request to an existing guest with a
similar name.

Do not make `reservation_requests.guest_id` required, and do not use name as a
unique key: different people can share a name and one person can call using a
different name. Guest search may offer matching profiles as a staff aid, but
the explicit link to a profile is made only after the person arrives and staff
identify or create that profile.

The existing `storage_bin.assigned_guest_id` is only an early prototype
placeholder. Do not use it for nightly occupancy. A bin assignment must belong
to a reservation/stay so released assignments and historical use are retained.

## Recommended data model

Create a new Supabase migration containing tables along these lines. Use
PostgreSQL timestamps and a facility-local `service_date`; do not derive the
operational date from a UTC timestamp.

```text
reservation_requests
  id, facility_id, service_date, requested_name, requested_name_normalized,
  program_code, outcome, notes, created_at, created_by_staff_user_id

reservations
  id, request_id (unique), facility_id, service_date, status,
  listed_guest_id (nullable), checked_in_guest_id (nullable), created_at,
  cancelled_or_released_at

bin_assignments
  id, reservation_id, storage_bin_id, assigned_at, assigned_by_staff_user_id,
  released_at, release_reason

check_in_confirmations
  id, reservation_id, station, confirmed_at, confirmed_by_staff_user_id
```

Every successfully recorded caller creates a reservation with status
`CALLED_IN`, even if all bins are already assigned. This makes the list a
complete call-in record rather than a list of only accepted placements. The
status changes to `CHECKED_IN` at the front entrance. The `CALLED_IN`,
`NO_SHOW`, `CANCELLED_EARLY`, and `CANCELLED_LATE` transitions explicitly
release an active bin and reset the bin selector; other status changes retain
the selection and audit history.

A checked-in or overflow guest is assumed to have departed on time when the
next Guest List opens at noon Eastern. Their status remains `CHECKED_IN` or
`OVERFLOW`, but the active bin assignment is released, linens are marked as
needing cleaning, and the Guest List shows the last-assigned bin for reference.
`LEFT_EARLY` and `LEFT_LATE` are reserved for unexpected departures; they also
release the bin and mark its linens as needing cleaning.

`requested_name_normalized` is useful for search (for example, trimmed,
case-folded, and whitespace-collapsed), but never make it unique. Model the
two stations with `station = FRONT_ENTRANCE | STORAGE_AREA` and a uniqueness
constraint on `(reservation_id, station)`. The list can then show zero, one,
or two confirmations without overwriting the other station's evidence.

The migration should also enforce active-bin exclusivity in the database:

```sql
CREATE UNIQUE INDEX uq_active_bin_assignment
    ON bin_assignments (storage_bin_id)
    WHERE released_at IS NULL;

CREATE UNIQUE INDEX uq_reservation_station_confirmation
    ON check_in_confirmations (reservation_id, station);
```

An active reservation should have at most one active bin as well. Enforce that
with a second partial unique index on `bin_assignments (reservation_id)` where
`released_at is null`. Make the new foreign keys `NOT NULL` where the workflow
requires them and index `reservation_requests (facility_id, service_date)` and
`reservations (facility_id, service_date, status)` for the nightly list.

`listed_guest_id` is an optional staff-selected profile link from the Guest
list search. It lets staff open the chosen profile while retaining the caller's
given name. It is not a check-in: `checked_in_guest_id` remains the identity
confirmed at the front entrance and can be unset or different from the listed
profile if the caller used a different name.

## Transactional assignment service

Put the authoritative facility ID in the route, for example:

```text
POST /api/facilities/{facilityId}/reservation-requests
GET /api/facilities/{facilityId}/reservations?serviceDate=YYYY-MM-DD
PATCH /api/facilities/{facilityId}/reservations/{reservationId}
POST /api/facilities/{facilityId}/reservations/{reservationId}/assign-bin
GET /api/facilities/{facilityId}/bins
PUT /api/facilities/{facilityId}/reservations/{reservationId}/bin
POST /api/facilities/{facilityId}/reservations/{reservationId}/check-in/front-entrance
POST /api/facilities/{facilityId}/reservations/{reservationId}/check-in/storage-area
PATCH /api/facilities/{facilityId}/reservations/{reservationId}/status
GET /api/facilities/{facilityId}/storage-bins
PUT /api/facilities/{facilityId}/storage-bins/{storageBinId}/clean
```

Each endpoint must load the reservation/request by both its ID and
`facilityId`; never authorize against a client-supplied facility value in a
JSON body. Apply the facility permission service at the controller boundary,
for example `RESERVATION_CREATE`, `RESERVATION_READ`, `RESERVATION_UPDATE`,
`BIN_ASSIGN`, and `CHECK_IN_CONFIRM`.
This closes the present gap where the generic guest endpoints are only
authenticated, not facility-authorized.

The storage-bin inventory and cleaning endpoints require
`STORAGE_BIN_MANAGE`. Inventory reports availability from active
`bin_assignments`; assigning or releasing a bin remains part of the nightly
Guest List workflow. Marking a bin clean locks it, rejects active assignments,
and records the wash date and fresh-linen status.

`assignBin` should be a short `@Transactional` service operation:

1. Lock the reservation row and verify it belongs to the route facility and is
   eligible for an assignment.
2. Select one unassigned bin at that facility with `FOR UPDATE SKIP LOCKED`,
   ordered by `last_used_date ASC NULLS FIRST` (and then ID). This preserves
   the longest-unused rule while allowing concurrent staff to select different
   bins.
3. Insert the active `bin_assignments` row and update the reservation status.
4. Commit. The partial unique index is the final, database-level guarantee;
   if it raises a conflict, retry selection a bounded number of times and then
   report that no bin is available.

Do not implement this as “read all free bins, then insert” outside a
transaction. Two tablets can observe the same bin and assign it concurrently.
Pessimistic locking plus the partial unique index protects against that race,
including future code paths that forget to lock first.

This design is implemented by the `20261025100000_add_reservations_and_bin_assignments.sql`
and `20261026000000_add_reservation_profile_link.sql` migrations and
`ReservationController`/`ReservationService`. The controller uses
facility-scoped permissions (`RESERVATION_CREATE`, `RESERVATION_READ`,
`RESERVATION_UPDATE`, `BIN_ASSIGN`, and `CHECK_IN_CONFIRM`). Provision those permissions in
the facility roles before enabling the endpoints. The only client identity used
for audit fields is the authenticated staff session; no staff ID is accepted in
a request body.

When a reservation becomes called-in again, no-show, or cancelled, update its
status and set `released_at`/`release_reason` on the active assignment in the
same transaction. Never delete the request, reservation, or assignment: the
nightly list and reports need that history.

The status endpoint accepts `CALLED_IN`, `CHECKED_IN`, `OVERFLOW`, `NO_SHOW`,
`CANCELLED_EARLY`, `CANCELLED_LATE`, `LEFT_EARLY`, and `LEFT_LATE`. It releases
the active bin for called-in, no-show, cancellation, and unexpected-departure
transitions. Normal departures are inferred at the next noon-Eastern Guest List
rollover, without changing their checked-in or overflow status.
The distinct 7:45 reserved-placement and 8:00 ordinary no-show
policies belong in a separate scheduled/manual-processing service that selects
only eligible program and late-arrival rows before calling this operation.

## Check-in workflow

Front entrance confirmation authorizes entry. At that point staff search for a
profile, select a confident match, or create a name-only profile; only then set
`reservations.checked_in_guest_id`. Storage-area confirmation records that
belongings were deposited and may occur later. The screen should make a single
confirmation visibly incomplete rather than treating either confirmation as a
complete check-in.

The frontend route `/reservations` is labeled **Guest list** and provides a
date-driven, printable call-in table, profile search/add panel, expandable
profile actions, a separate notes panel, and in-place selection of an approved
late-arrival reason. It intentionally does not edit the caller name or program
from the list. Selecting or creating a profile from search stores
`listed_guest_id`; it does not complete check-in. The front-entrance API is the
profile-linking operation: send either an existing `guestId` or
`createNameOnlyProfile=true`, never both. Bin assignment is accepted only
after that front-entrance check-in, reflecting the two physical stations.

The Guest List's bin selector shows the public `bin_number` label, never the
internal storage-bin ID. It supports choosing an available bin or clearing an
existing assignment; the API locks the selected bin and retains the partial
unique-index guarantee against conflicts.

The Guest List displays check-in confirmation under each guest's name only for
`CHECKED_IN` and `OVERFLOW` entries. Moving a linked guest to either status
records the front-entrance confirmation; assigning a bin or explicitly choosing
**Unassigned** records the storage-area confirmation. The display changes from
`0/2` or `1/2` to **Fully checked-in** once both confirmations are present.

The state machine should keep the documented operational statuses (including
no-show and early cancellation/departure) separate from station confirmations.
Late-arrival reason/program eligibility should be stored as structured values,
not inferred from a free-text note, so the 7:45 reserved-placement process and
the normal 8:00 no-show process remain distinct and auditable.

## Tests required before rollout

- Two concurrent assignment requests at one facility must never leave two
  active assignments for one bin.
- A staff member authorized at facility A is denied for facility B, even if
  they alter the route or request body.
- Same-name callers can each receive distinct requests without accidental
  guest-profile linkage.
- Releasing a reservation makes its bin available while preserving the nightly
  entry and its check-in confirmations.

The Guest-list **Remove** action is a separate logical removal: it releases an
active bin, hides the row from the operational list, and retains the underlying
reservation for reporting and audit. It is implemented by
`20261026020000_add_guest_list_removal.sql`; it does not delete guest profiles
or historical reservation data.

An existing guest profile can appear only once on a facility's Guest List for a
given date. The search UI disables an already-listed profile, the service checks
again while locking that profile, and the database has a partial unique index as
the final transactional guarantee. Caller-only reservations remain allowed,
because they deliberately have no linked profile yet.
- The front-entrance and storage-area APIs are idempotent per station and show
  a one-of-two discrepancy accurately.
