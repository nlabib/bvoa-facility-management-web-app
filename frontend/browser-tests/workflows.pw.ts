import { expect, test, type Page } from "@playwright/test";

const guest = {
  id: 42,
  name: "Fictional Guest",
  firstName: "Fictional",
  lastName: "Guest",
  disabilityAffectsMovement: false,
};
const bin = {
  id: 7,
  label: 7,
  binNumber: 7,
  available: true,
  linensFresh: false,
  lastUsedDate: "2026-01-01",
  programId: null,
  programName: null,
  programCode: null,
  checkInDeadline: null,
};

async function useFictionalBackend(page: Page) {
  await page.addInitScript(() => {
    const user = {
      id: "00000000-0000-4000-8000-000000000001",
      email: "fictional@example.test",
      aud: "authenticated",
      role: "authenticated",
    };
    const payload = btoa(
      JSON.stringify({
        sub: user.id,
        exp: Math.floor(Date.now() / 1000) + 3600,
        role: "authenticated",
      }),
    ).replace(/=/g, "");
    localStorage.setItem(
      "sb-127-auth-token",
      JSON.stringify({
        access_token: `eyJhbGciOiJub25lIn0.${payload}.test`,
        refresh_token: "test",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        expires_in: 3600,
        token_type: "bearer",
        user,
      }),
    );
    sessionStorage.setItem("bvoa-selected-facility-id", "1");
  });
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const url = new URL(route.request().url());
    const name = url.pathname.split("/").pop() ?? "";
    const pageOfGuests = {
      content: [guest],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    };
    const responses: Record<string, unknown> = {
      current_staff_member: { email: "fictional@example.test", approved: true },
      get_admin_access: {
        canConfigureFacility: true,
        canManageStaff: true,
        canManageStorageBins: true,
      },
      list_my_permissions: [
        "GUEST_READ",
        "GUEST_CREATE",
        "GUEST_UPDATE",
        "RESERVATION_READ",
        "BIN_ASSIGN",
        "STORAGE_BIN_MANAGE",
        "REPORT_VIEW",
        "SURVEY_READ",
        "SURVEY_ADMINISTER",
      ],
      get_survey_permissions: { canAdminister: true, canRead: true },
      list_guests: pageOfGuests,
      search_guests: pageOfGuests,
      get_guest: guest,
      list_emergency_contacts: [],
      list_guest_activities: [],
      list_guest_program_participations: [],
      list_guest_program_options: [],
      list_active_suspensions: [],
      list_guest_documents: [],
      get_guest_stay_history: { lastStay: null, years: [] },
      get_intake_survey: null,
      submit_intake_survey: {
        id: 1,
        guestId: 42,
        submittedAt: "2026-01-01",
        updatedAt: "2026-01-01",
      },
      list_storage_bin_inventory: [bin],
      list_bin_program_options: [],
      list_bin_options: [bin],
      list_reservations: [],
      list_activities_on: [],
      list_rooms: [],
      list_shelter_programs: [],
      list_active_manual_events: [],
      list_suspended_guests: [],
      list_accessible_facilities: [{ id: 1, name: "Fictional Shelter" }],
      get_facility_reporting_summary: {
        facilityId: 1,
        startDate: "2026-01-01",
        endDate: "2026-01-07",
        daysInRange: 7,
        reservationCount: 1,
        acceptedCallInCount: 1,
        checkedInCount: 1,
        noShowCount: 0,
        cancelledCount: 0,
        uniqueGuestCount: 1,
        stayCount: 1,
        newGuestCount: 1,
        reservationCountsByStatus: { CHECKED_IN: 1 },
        activityCount: 0,
        activityCountsByType: {},
        activityNightsByType: {},
        days: [],
        genderBreakdown: {},
        stayDistribution: [],
        returningGuestCohorts: [],
        surveyOrigins: [],
        stayStatistics: { mean: 1, median: 1, mode: 1 },
        ageStatistics: { mean: null, median: null, mode: null },
        suspensionFollowUp: {
          guestsWhoseSuspensionEndedInRange: 0,
          guestsWithNoLaterStayByPeriodEnd: 0,
        },
      },
    };
    if (url.pathname === "/auth/v1/user")
      return route.fulfill({
        json: {
          id: "00000000-0000-4000-8000-000000000001",
          email: "fictional@example.test",
          aud: "authenticated",
        },
      });
    if (url.pathname.startsWith("/rest/v1/rpc/") && name in responses)
      return route.fulfill({ json: responses[name] });
    return route.fulfill({
      status: 501,
      json: { message: `Unexpected test request: ${url.pathname}` },
    });
  });
}

test.beforeEach(async ({ page }) => {
  await useFictionalBackend(page);
});

test("staff navigation opens the main workflow screens", async ({ page }) => {
  await page.goto("/dashboard");
  for (const [link, heading] of [
    ["Guest List", /Guest List for/],
    ["Storage Bins/Linens", /Storage Bins/],
    ["Rooms", /^Rooms$/],
    ["Programs", /Partner Programs/],
    ["Activities & Events", /Activities & Events/],
    ["Reports", /Facility Reporting/],
    ["Search for Guests", /^Guests$/],
  ] as const) {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
  }
});

test("navigation and survey confirmation preserve editing until explicitly confirmed", async ({
  page,
}) => {
  await page.goto("/guests/42");
  await expect(page.getByText("Fictional Guest").first()).toBeVisible();
  await page.getByRole("button", { name: "Guest Survey" }).click();
  await page.getByLabel("Gender", { exact: true }).selectOption("Another Identity Not Listed");
  await page.getByLabel("Another Gender Identity").fill("Two-Spirit");
  await page.getByRole("button", { name: "Finish Survey" }).click();
  const dialog = page.getByRole("dialog", { name: "Finish intake survey?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Confirm and finish" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Yes", exact: true }).click();
  const yes = await dialog.getByRole("button", { name: "Yes", exact: true }).boundingBox();
  const no = await dialog.getByRole("button", { name: "No", exact: true }).boundingBox();
  const editing = await dialog.getByRole("button", { name: "Continue editing" }).boundingBox();
  const confirm = await dialog.getByRole("button", { name: "Confirm and finish" }).boundingBox();
  expect(yes && no && editing && confirm).toBeTruthy();
  expect(Math.abs(yes!.x - editing!.x)).toBeLessThan(2);
  expect(Math.abs(no!.x - confirm!.x)).toBeLessThan(2);
  await expect(dialog.getByRole("button", { name: "Confirm and finish" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Continue editing" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Another Gender Identity")).toHaveValue("Two-Spirit");
  await page.getByRole("button", { name: "Back to Guests" }).click();
  await expect(page).toHaveURL(/\/guests$/);
  await expect(page.getByRole("heading", { name: "Guests" })).toBeVisible();
});

test("wash-list print view includes the dirty bin and hides screen controls", async ({ page }) => {
  await page.goto("/storage-bins");
  await expect(page.getByRole("button", { name: /Print Linens to Wash/ })).toBeEnabled();
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printRequested = "true";
    };
  });
  await page.getByRole("button", { name: /Print Linens to Wash/ }).click();
  await expect(page.locator("body")).toHaveAttribute("data-print-requested", "true");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".storage-bins-print-root")).toBeVisible();
  await expect(page.locator(".storage-bins-print-root")).toContainText("7");
  await expect(page.getByRole("button", { name: /Print Linens to Wash/ })).toBeHidden();
});

test("survey confirmation submits the chosen profile-update setting", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/guests/42?tab=Guest%20Survey");
  await page.getByLabel("First Name", { exact: true }).fill("Fictional");
  await page.getByRole("button", { name: "Finish Survey" }).click();
  const dialog = page.getByRole("dialog", { name: "Finish intake survey?" });
  await dialog.getByRole("button", { name: "No", exact: true }).click();
  const request = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/submit_intake_survey"),
  );
  await dialog.getByRole("button", { name: "Confirm and finish" }).click();
  expect((await request).postDataJSON()).toMatchObject({
    p_guest_id: 42,
    p_update_profile: false,
    p_responses: { firstName: "Fictional" },
  });
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Survey responses saved successfully.")).toBeVisible();
});

test("a survey save failure returns to the form with the answer and error visible", async ({
  page,
}) => {
  await page.route("**/rest/v1/rpc/submit_intake_survey", (route) =>
    route.fulfill({ status: 500, json: { message: "Synthetic failure" } }),
  );
  await page.goto("/guests/42?tab=Guest%20Survey");
  await page.getByLabel("First Name", { exact: true }).fill("Fictional");
  await page.getByRole("button", { name: "Finish Survey" }).click();
  const dialog = page.getByRole("dialog", { name: "Finish intake survey?" });
  await dialog.getByRole("button", { name: "Yes", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm and finish" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("Unable to save survey responses. Check your access and try again."),
  ).toBeVisible();
  await expect(page.getByLabel("First Name", { exact: true })).toHaveValue("Fictional");
});

test("canceling guest deletion never submits a deletion", async ({ page }) => {
  let deleteRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/rest/v1/rpc/delete_guest")) deleteRequests++;
  });
  await page.goto("/guests/42?tab=Delete");
  await page.getByRole("button", { name: "Delete Guest", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete Guest" });
  await expect(dialog).toContainText("Fictional Guest");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(deleteRequests).toBe(0);
});

test("staff can search, open a guest profile, and create a name-only guest", async ({ page }) => {
  await page.route("**/rest/v1/rpc/create_guest", (route) =>
    route.fulfill({
      json: { id: 43, name: "Newcomer", firstName: "Newcomer", disabilityAffectsMovement: false },
    }),
  );
  await page.goto("/guests");
  await page.getByPlaceholder("Search for guests...").fill("Fictional");
  const searchRequest = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/search_guests"),
  );
  await page.getByRole("button", { name: "Search guests" }).click();
  expect((await searchRequest).postDataJSON()).toMatchObject({ p_name: "Fictional" });
  await page.getByRole("button", { name: "Fictional Guest", exact: true }).click();
  await page.getByRole("link", { name: "Guest Profile" }).click();
  await expect(page).toHaveURL(/\/guests\/42/);
  await page.getByRole("button", { name: "Back to Guests" }).click();
  await page.getByRole("button", { name: "Create Guest" }).click();
  const dialog = page.getByRole("dialog", { name: "Create Guest" });
  await dialog.getByLabel("First name").fill("Newcomer");
  const createRequest = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/create_guest"),
  );
  await dialog.getByRole("button", { name: "Create Guest" }).click();
  expect((await createRequest).postDataJSON()).toMatchObject({
    p_guest: { firstName: "Newcomer" },
  });
  await expect(dialog).toBeHidden();
});

test("bulk linen cleaning requires confirmation", async ({ page }) => {
  await page.route("**/rest/v1/rpc/mark_all_available_storage_bins_clean", (route) =>
    route.fulfill({ json: 1 }),
  );
  await page.goto("/storage-bins");
  await page.getByRole("button", { name: /Clean all available bins/ }).click();
  let dialog = page.getByRole("dialog", { name: "Mark all available bins clean?" });
  await expect(dialog).toContainText("Bins currently in use will not be changed");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: /Clean all available bins/ }).click();
  dialog = page.getByRole("dialog", { name: "Mark all available bins clean?" });
  const request = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/mark_all_available_storage_bins_clean"),
  );
  await dialog.getByRole("button", { name: "Yes, clean all" }).click();
  expect((await request).postDataJSON()).toMatchObject({ p_facility_id: 1 });
  await expect(dialog).toBeHidden();
});

test("administrators can change bin capacity and see a conflict when bins cannot be retired", async ({
  page,
}) => {
  const initial = {
    name: "Fictional Shelter",
    address: null,
    binCount: 3,
    dinnerCutoffTime: "18:30",
    suspensionRules: [],
  };
  await page.route("**/rest/v1/rpc/get_facility_configuration", (route) =>
    route.fulfill({ json: initial }),
  );
  await page.route("**/rest/v1/rpc/list_facility_events", (route) => route.fulfill({ json: [] }));
  await page.route("**/rest/v1/rpc/update_facility_configuration", (route) =>
    route.fulfill({
      status: 409,
      json: {
        code: "23505",
        message:
          "Cannot reduce capacity: some bins are in use or allocated to a program. Release them first.",
        details: "status=409",
      },
    }),
  );
  await page.goto("/admin");
  await page.getByLabel("Number of storage bins").fill("1");
  const request = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/update_facility_configuration"),
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect((await request).postDataJSON()).toMatchObject({
    p_configuration: { binCount: 1, dinnerCutoffTime: "18:30" },
  });
  await expect(page.getByRole("alert").filter({ hasText: "Cannot reduce capacity" })).toBeVisible();
  await expect(page.getByLabel("Number of storage bins")).toHaveValue("1");
});

test("restricted staff do not see protected navigation or profile actions", async ({ page }) => {
  await page.route("**/rest/v1/rpc/list_my_permissions", (route) =>
    route.fulfill({ json: ["GUEST_READ"] }),
  );
  await page.route("**/rest/v1/rpc/get_admin_access", (route) =>
    route.fulfill({
      json: { canConfigureFacility: false, canManageStaff: false, canManageStorageBins: false },
    }),
  );
  await page.route("**/rest/v1/rpc/get_survey_permissions", (route) =>
    route.fulfill({ json: { canAdminister: false, canRead: false } }),
  );
  await page.goto("/guests/42?tab=Delete");
  await expect(page.getByRole("heading", { name: "Guest Information" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Guest" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Guest Survey" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("link", { name: "Reports" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Search for Guests" })).toBeVisible();
});

test("guest list status change can be canceled or confirmed", async ({ page }) => {
  await page.route("**/rest/v1/rpc/list_reservations", (route) => {
    const requestedDate = route.request().postDataJSON().p_service_date;
    return route.fulfill({
      json: [
        {
          reservationId: 11,
          serviceDate: requestedDate,
          requestedName: "Fictional Guest",
          programCode: "EMERGENCY_SHELTER",
          activeProgramIds: [],
          activeProgramNames: [],
          lateArrivalReason: null,
          notes: null,
          status: "CHECKED_IN",
          listedGuestId: 42,
          checkedInGuestId: 42,
          checkedInGuestGender: null,
          guestProfileDeleted: false,
          assignedBinId: 7,
          assignedBinLabel: 7,
          lastAssignedBinLabel: 7,
          lastBinWasUnassigned: false,
          binSelectionMade: true,
          confirmationCount: 2,
          preferredName: null,
          lastName: "Guest",
          assignedRoomId: null,
          assignedRoomName: null,
        },
      ],
    });
  });
  await page.route("**/rest/v1/rpc/list_intake_survey_status", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/rest/v1/rpc/list_rules_agreement_status", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/rest/v1/rpc/update_reservation_status", (route) =>
    route.fulfill({ json: null }),
  );
  await page.goto("/reservations");
  const row = page.getByRole("row").filter({ hasText: "Fictional Guest" }).first();
  const status = row.locator("select").last();
  await status.selectOption("NO_SHOW");
  const dialog = page.getByRole("dialog", { name: "Change Fictional Guest to No-Show?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await status.selectOption("NO_SHOW");
  const request = page.waitForRequest((req) =>
    req.url().endsWith("/rest/v1/rpc/update_reservation_status"),
  );
  await dialog.getByRole("button", { name: "Change status" }).click();
  expect((await request).postDataJSON()).toMatchObject({
    p_reservation_id: 11,
    p_status: "NO_SHOW",
  });
  await expect(dialog).toBeHidden();
});

test("guest list and reporting print views show report content and hide controls", async ({
  page,
}) => {
  await page.goto("/reservations");
  await expect(page.getByRole("button", { name: "Print list" })).toBeEnabled();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".guest-list-print-title")).toBeVisible();
  await expect(page.locator(".guest-list-print-bins")).toContainText("1 / 1");
  await expect(page.locator(".guest-list-print-button")).toBeHidden();

  await page.emulateMedia({ media: "screen" });
  await page.goto("/reports");
  await page.getByLabel("Start Date", { exact: true }).fill("2026-01-01");
  await page.getByLabel("End Date", { exact: true }).fill("2026-01-07");
  await page.getByRole("button", { name: "Run Report" }).click();
  await expect(page.getByRole("button", { name: /Print Report/ })).toBeEnabled();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".report-print-period")).toBeVisible();
  await expect(page.locator(".report-print-period")).toContainText("Jan 1, 2026");
  await expect(page.locator(".report-print-button")).toBeHidden();
});
