# Milestone 1 Feedback 

## Critical Corrections to the Existing Specification
- **Storage bins, not individual beds, are assigned to ordinary guests.** A bin stores belongings during a stay and linens between stays. Future facilities may assign a room by gender, but not necessarily a specific bed.
- **The client considers the prototype too click-heavy.**
- **The existing system previously offered volunteer, inventory, and donor management**, but those modules have fallen out of use.

## Call-In and Nightly Guest List — Specific Workflow
- Show the nightly list and guest search together; search should return similar names, with a one-click action to add an existing guest.
- When no guest matches, allow creation of a **name-only profile** and addition to that night's list in the same fast workflow; complete other profile fields later.
- Adding a guest to the nightly list should automatically count as a **call-in**; when full, separately record callers who did not receive a space.
- In guest search, a suspended guest should **not have the add action**; visibly display suspension duration and earliest return/call-in date.
- Allow stay notes and status changes directly on the nightly guest list, without navigating into the profile.
- Explicit statuses: **No-show, Cancelled Early, Cancelled Late, Left Early, Left Late**. Changing status should release the space **without deleting the guest's list entry**.
- Approved late-arrival exceptions: **Education until 9:00 PM; Religion until 9:00 PM; Work until midnight**.
- Display an indicator showing that required new-guest forms and the guest rule sheet have been signed.
- **Nice-to-have:** Give approved late-arrival reasons a prominent flag instead of relying only on free-text notes.

## Program-Specific Operating Rules
- **Emergency shelter:** Call-in-based nightly placement with a storage-bin assignment.
- **Community Impact Program:** A guaranteed nightly place while enrolled; participants may arrive late, remain later, or sleep during the day due to employment. **Exclude these participants from the ordinary 8:00 PM no-show process.**
- **County initiative / reserved placements:** Currently **four** spaces filled outside ordinary call-ins; release them after **7:45 PM** if unoccupied. Do **not** apply the normal no-show penalty when a guest did not personally initiate the call-in.
- **Nice-to-have:** Allow the county program's allocation to grow and potentially support a separate partner organization with limited access.
- **Nice-to-have:** Consider future hospital-linked **medical respite** placements as an example of an additional program type.

## Guest Profile and Intake — Additional Details
- Provide an easy suspension action **on the main guest page**, not only in a suspension-specific view.
- Existing guest-profile actions also include **Third Party Verification Letter, Emergency Contacts, Merge, and Delete**.
- Baseline employees should routinely see **name, date of birth, gender, and mobility-impacting disability information**.
- The feedback supplies the **actual intake questionnaire and answer choices**, not merely generic demographic fields. In particular, it includes hospital visits, domestic violence, veteran branch, mental health/substance-use questions, diabetes, mobility, childhood circumstances, incarceration history, spouse/child relationships, homelessness episodes, previous residence, education, employment, and benefits. Preserve the original PDF for exact wording; avoid assuming every answer should appear on a standard profile.
- **Nice-to-have:** Profile actions as tabs, possibly opening the profile directly when a name is selected.
- **Nice-to-have:** Detect duplicate profiles by name, photo, or other attributes and merge duplicates.
- **Nice-to-have:** Show an expandable **number of stays per year** next to the latest stay.
- **Nice-to-have:** Permit administrators to edit the **intake survey form itself**.
- **Nice-to-have:** Search across any combination of first, middle, last, and preferred names.
- **Nice-to-have — privacy-sensitive:** Ensure baseline staff can administer intake surveys but cannot later read confidential responses.
- **Nice-to-have:** Third Party Verification Letter guest-profile action.
- **Nice-to-have:** Merge guest-profile action.

## Check-In and Safety — Exact Behavior
- Current check-in windows are **6:00–6:10 PM** and **7:15–8:00 PM**.
- The current dinner rule counts guests checking in during the **first** window as having eaten.
- Two separate check-in stations/tablets are used: **front entrance** (entry authorization) and **storage area** (belongings deposited).
- Show **both check-in confirmations** or a count of staff confirmations. Fewer than two signals a possible security/process discrepancy, with different meaning depending on which station is reviewing the list.
- **Nice-to-have:** Count dinner for guests arriving **before 7:00 PM** rather than limiting it to the first window.
- **Nice-to-have:** Make dinner cutoff/meal-tracking rules administratively configurable, anticipating changes to food service.

## Storage and Linen — Concrete Controls
- Available bins should be ordered by **longest time since last use**.
- When a bin is reassigned, reset its **linen-cleaning counter** and associate the bin with the new guest.
- Add a **printable daily wash list** identifying bins whose linens require washing.
- Add a separate **bulk 'mark all clean'** action after laundering.
- **Administrators adjust bin capacity**.
- **Baseline employees can reassign bins**.
- **Nice-to-have:** Prefer bins with clean, unused linens as a secondary sorting factor and display a **fresh-linen indicator**.

## Activity Tracking — Exact Schedule and Presentation
- Show only the **activities scheduled for the current day** as checkboxes, rather than every possible activity.
- **Nice-to-have:** Include **Thursday art night**.
- **Nice-to-have:** Configure the **days on which each activity checkbox appears**.

## No-Show Processing — Timing
- At **8:00 PM**, staff currently **manually** mark absent standard guests as no-shows, excluding those with approved late-arrival reasons and Community Impact participants.
- Keep the **7:45 PM County initiative / reserved placement no-show process** separate from the ordinary **8:00 PM no-show** process, including different penalty treatment.

## Reporting — New Measures and Breakdown Rules
- Allow reports to use **selected date ranges** and **compare different periods**.
- Requested additional measures include:
  - Days in range; unique guests; total stays; new guests; call-ins.
  - **Mean, median, and mode** of stays per guest and of guest age.
  - Activity counts **per eligible activity night** (e.g., showers per shower night).
  - Breakdowns of these measures **by gender**.
  - **Geographic map** of guests' origins from survey data.
  - Returning-guest cohorts by historical stay year, dating back to **2016** where data exists.
  - Distribution of guests by total nights stayed, showing **count and percentage**: 1; 2–7; 8–14; 15–30; 31–60; 61–90; 91–120; 121–150; 151–179; 180+ nights.
  - Explore whether **suspensions correlate with guests ceasing to stay**.