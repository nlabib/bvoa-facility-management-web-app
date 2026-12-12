# Shelter workflow acceptance checklist

Status: **Not yet accepted.** This is a test plan, not evidence that a client
or shelter representative has approved the application. The reviewer must
record actual results and a decision after testing.

## Prepare

- Use a disposable local or explicitly approved staging environment. Use only
  fictional names, survey answers and documents. Never use actual guest data.
- Record the build/commit, date, browser and device, facility, tester and role.
  Test routine work with a front-desk role and restricted survey privileges;
  test administration with an administrator. Do not share credentials.
- Record each result as Pass, Fail, Blocked or Not applicable, with an issue or
  sanitized evidence link and the tester's initials. Do not mark a blocked or
  unimplemented step as passed. Attach no real guest details.
- For print checks use the browser's print preview or a synthetic PDF; verify
  content, legibility, page breaks and exclusion of interactive controls.

| Workflow | Stakeholder scenario and expected result | Result / evidence |
| --- | --- | --- |
| WF-01 Call-in | Search a returning guest, add them; create a name-only guest and add them; check the rules-signed indicator and the handling of a caller without space. | Pending |
| WF-02 Profile | Search, edit and reopen a fictional profile; exercise contacts, program membership, duplicate merge and deletion with the confirmation dialogs. | Pending |
| WF-03 Check-in | Use **Check-in** for a called-in guest, verify the front-entrance confirmation, then choose a bin or **None** and verify **Fully checked-in**. With room-assignment permission, verify automatic placement with one compatible room and manual selection when several qualify. | Pending |
| WF-04 Status | Save notes, verify the dropdown on rows whose status is outside Called In, and exercise early/late departure and removal. Verify released bins and retained reservation history. | Pending. Called-in rows lack direct no-show and cancellation status actions. |
| WF-05 Late arrivals | Record an approved late-arrival reason and verify the program deadline releases eligible holds without changing status. | Pending. A called-in guest cannot be marked as a no-show from the Guest List. |
| WF-06 Bins | Verify least-recently-used ordering and clean tie-breaker; assign, reassign and release a bin, including a program-reserved bin. | Pending |
| WF-07 Linens | Identify dirty bins, mark one and then available bins clean; preview the wash list and compare it with the screen. | Pending |
| WF-08 Suspensions | Create, view and lift a suspension; confirm an ineligible reservation is rejected and the return date is clear. | Pending |
| WF-09 Activities | Configure an event, verify its schedule and record attendance; inspect the guest's history. | Pending |
| WF-10 Survey | Administer a partial survey, review as permitted, check custom identity and profile-update choice; verify administer-only staff cannot read previous answers. | Pending; survey-form editor unlikely for first release |
| WF-11 Programs | Create and edit a program, allocate bins, enroll/end a guest's participation and test bin eligibility and deadline; verify staff can apply program rules manually. | Pending |
| WF-12 Configuration | Change facility settings and bin capacity, rooms, events and roles; verify facility isolation, protected bins and room capacity/gender behavior. | Pending; room accessibility deferred |
| WF-13 Reporting | Run a report and comparison over known dates; reconcile counts and preview the printed report. | Pending |
| WF-14 Access | Sign in as permitted and restricted roles; verify actions and sensitive data are allowed or denied and sign out. | Pending |

## Decision

| Field | Record |
| --- | --- |
| Build / environment / device | Pending |
| Reviewer and role | Pending |
| Date and sanitized evidence links | Pending |
| Open failures, blocked requirements, and disposition | Pending |
| Decision and approving stakeholder | Pending |
