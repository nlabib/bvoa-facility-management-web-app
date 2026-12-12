# Staff user guide

This guide is for Bigger Vision of Athens staff and volunteers using the web
application during daily shelter operations. It describes staff-facing work;
administrators should also consult [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md)
for deployment, recovery, and account-ownership procedures.

Use only real guest information when operating in the approved production
environment. Training, screenshots, and demonstrations must use fictional or
sanitized information.

## 1. Sign in and recover access

1. Open the application and choose **Sign in**.
2. Enter the staff email address and password supplied by an administrator.
3. If the account is new or access is missing, ask a facility administrator to
   approve the account and assign the needed role. Creating an account alone
   does not grant access.
4. Use **Forgot password** only for the account owner’s own address. Follow
   the reset link from the email and sign in again.
5. Sign out when leaving a shared workstation.

![Sign-in screen](screenshots/login/before-signin-tablet.png)

![Signed-in tablet view](screenshots/login/after-signin-tablet.png)

Password-reset walkthrough screenshots are available in
[`screenshots/password-reset/`](screenshots/password-reset/).

## 2. Select the correct facility

If the facility selector appears, choose the shelter location where you are
working before viewing or changing any information. The pages and actions you
can use depend on your permissions at that facility. If your facility or a
page you need is missing, contact an administrator.
Administrators can check the [sidebar permission reference](AUTHENTICATION_AND_AUTHORIZATION.md#sidebar-visibility).

## 3. Daily guest and reservation workflow

1. Open **Guest List** and check the service date. The next list opens at
   noon Eastern.
2. In **Find or add a guest**, search by first, last, or preferred name. Use
   **+** beside the matching profile. For a new guest, choose **Create profile
   and add**. The guest starts as **Called In**.
3. When the guest arrives at the front entrance, click **Check-in** in the
   **Status** column. This records the first confirmation and changes the
   status to **Checked In**.
4. On the current Guest List, if you have room-assignment permission, the
   app assigns an unassigned guest automatically when exactly one compatible
   room has space. If several rooms qualify, use the **Room** dropdown. If
   no room qualifies, the guest stays unassigned.
5. At the storage area, choose a numbered bin in **Bin**, or select **None**
   if the guest needs no bin. This records the second confirmation. Look
   below the guest’s name for **Fully checked-in**.
6. To record an approved late arrival, click the guest’s name, choose a
   reason under **Approved late arrival**, then click **Save changes**. For
   operational details, enter a note in **Notes** and click **Save**.

The **Status** dropdown appears for every status except **Called In**. For
a called-in guest who cancels or fails to arrive, you can record the outcome
in **Notes**. The row offers no direct cancellation or no-show status action.
Use **Remove** only when the entry should leave the Guest List. It records
**Cancelled Early**, releases any assigned bin, and preserves the guest
profile and underlying reservation.

For the detailed reservation and check-in business rules, see
[RESERVATIONS_AND_CHECKIN.md](RESERVATIONS_AND_CHECKIN.md).

## 4. Guest profiles, suspensions, and documents

- Update a profile only when the change is relevant to shelter services.
- Review suspension information before attempting a reservation. The system
  may refuse an ineligible reservation; do not override that result outside
  the approved process.
- Record a suspension or its end only when authorized. Include the approved
  reason and dates.
- Store only authorized documents and verify the rules-agreement indicator as
  part of intake. Do not attach sensitive files unless the workflow requires
  them.
- Use duplicate-merge tools cautiously and confirm the retained profile before
  completing the merge.

## 5. Programs, activities, surveys, and reporting

- Record activity attendance for the correct guest and service date.
- Program enrollment, program-reserved bins, and deadline exceptions may be
  limited by role. Ask a program manager or administrator when a control is
  unavailable.
- Survey administration and prior-response review are intentionally separate
  permissions. Do not share a response or use another person’s account to
  bypass a restriction.
- Run reports only for an approved operational purpose. Use the date range and
  facility filters deliberately; reports can contain sensitive aggregate data.

## 6. When something goes wrong

- A **not authorized** message means the account needs a role or permission;
  contact an administrator rather than retrying with someone else’s account.
- If a page cannot load, refresh once and confirm the selected facility. If it
  persists, record the time, page, safe error message, and steps taken, then
  contact the designated support person.
- Do not email, paste into chat, or screenshot real guest information while
  asking for help.
- For a production outage, use the escalation and incident steps in
  [OPERATIONS_GUIDE.md](OPERATIONS_GUIDE.md#9-when-something-breaks).

## 7. Training and screenshot maintenance

The sign-in and password-reset screenshots above are the current reusable
training images. Before closing SCRUM-177 or SCRUM-183, add sanitized,
current screenshots for the Guest List, check-in, storage-bin, survey, and
reporting workflows. Do not use real guests, passwords, tokens, or contact
details in any image.
