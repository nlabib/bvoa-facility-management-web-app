/**
 * Dashboard page logic for dashboard.html.
 */
import { getCurrentStaffMember, signOut } from "../../services/auth";
import { getFacilityConfiguration } from "../../api/facilityConfigurationApi";
import { getStorageBinInventory } from "../../api/storageBinApi";
import { getReservations, getStorageBins, updateReservationStatus } from "../../api/reservationApi";
import { getActivitiesOn } from "../../api/activityApi";
import { currentServiceDate } from "../../features/guest-list/workflow";

/** Where each data-page button goes. null = not built yet. */
const PAGE_ROUTES = {
  dashboard: null,
  "guest-list": "/reservations",
  "storage-bins": "./storage.html",
  "activities-events": "/activities",
  "guest-search": "/guests",
  "bed-assignment": null,
};

/** Reservation statuses that count as "in the building tonight". */
const CHECKED_IN_STATUSES = new Set(["CHECKED_IN", "OVERFLOW"]);
/** Reservation statuses still expected to arrive. */
const EXPECTED_STATUSES = new Set(["CALLED_IN"]);
/** Activity types shown under Past Events (the rest are daily services). */
const EVENT_TYPES = new Set(["Movie", "Art"]);
const PAST_EVENT_LIMIT = 3;
const PAST_EVENT_LOOKBACK_DAYS = 28;

// ---------------------------------------------------------------- helpers

function setField(name, value) {
  document.querySelectorAll(`[data-field="${name}"]`).forEach((el) => {
    el.textContent = String(value);
  });
}

function listEl(name) {
  return document.querySelector(`[data-list="${name}"]`);
}

function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (attrs) Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  children.forEach((child) => node.appendChild(child));
  return node;
}

function showListMessage(name, message) {
  const list = listEl(name);
  if (!list) return;
  list.replaceChildren(el("li", {}, [el("span", { className: "muted", text: message })]));
}

/** Small toast at the bottom of the screen for errors and confirmations. */
let toastTimer;
function notify(message, isError = false) {
  let toast = document.getElementById("dashboard-toast");
  if (!toast) {
    toast = el("div", { attrs: { id: "dashboard-toast", role: "status", "aria-live": "polite" } });
    Object.assign(toast.style, {
      position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)",
      padding: "10px 16px", borderRadius: "6px", color: "#fff", fontSize: "14px",
      boxShadow: "0 2px 8px rgba(0,0,0,0.25)", zIndex: "1000", maxWidth: "90vw",
    });
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.background = isError ? "#a33" : "var(--navy)";
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

function errorMessage(error) {
  return error?.response?.data?.message ?? error?.message ?? "Something went wrong";
}

function guestName(reservation) {
  if (reservation.preferredName && reservation.lastName) {
    return `${reservation.preferredName} ${reservation.lastName}`;
  }
  return reservation.requestedName;
}

/** YYYY-MM-DD for `daysBack` days before the given YYYY-MM-DD date. */
function shiftDate(isoDate, daysBack) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - daysBack);
  return date.toISOString().slice(0, 10);
}

/** "2026-10-30" -> "10/30" */
function shortDate(isoDate) {
  const [, month, day] = isoDate.split("-");
  return `${month}/${day}`;
}

// ---------------------------------------------------------------- loaders

async function loadFacilityName() {
  try {
    const config = await getFacilityConfiguration();
    if (config?.name) setField("facilityName", config.name);
  } catch {
    // Only facility admins can read the configuration; keep the default name.
  }
}

async function loadBinsAndLinen() {
  try {
    const bins = await getStorageBinInventory();
    const available = bins.filter((bin) => bin.available).length;
    setField("binsAvailable", available);
    setField("binsTotal", bins.length);
    setField("linenClean", bins.filter((bin) => bin.linensFresh === true).length);
    setField("linenDirty", bins.filter((bin) => bin.linensFresh === false).length);
    setField("linenTotal", bins.length);
  } catch {
    // Staff without storage-bin management can still see availability.
    setField("linenClean", "–");
    setField("linenDirty", "–");
    setField("linenTotal", "–");
    try {
      const options = await getStorageBins();
      setField("binsAvailable", options.filter((bin) => bin.available).length);
      setField("binsTotal", options.length);
    } catch {
      setField("binsAvailable", "–");
      setField("binsTotal", "–");
    }
  }
  updateBinsLabel();
}

function updateBinsLabel() {
  const button = document.getElementById("available-bins-btn");
  const available = document.querySelector('[data-field="binsAvailable"]')?.textContent;
  const total = document.querySelector('[data-field="binsTotal"]')?.textContent;
  button?.setAttribute("aria-label", `Available bins: ${available} of ${total}. Open Storage Bins`);
}

async function loadGuests() {
  let reservations;
  try {
    reservations = await getReservations(currentServiceDate());
  } catch (error) {
    showListMessage("checkedInGuests", errorMessage(error));
    showListMessage("notCheckedInGuests", errorMessage(error));
    setField("checkedInCount", "–");
    setField("notCheckedInCount", "–");
    return;
  }

  const byName = (a, b) => guestName(a).localeCompare(guestName(b));
  const checkedIn = reservations.filter((r) => CHECKED_IN_STATUSES.has(r.status)).sort(byName);
  const expected = reservations.filter((r) => EXPECTED_STATUSES.has(r.status)).sort(byName);

  setField("checkedInCount", checkedIn.length);
  setField("notCheckedInCount", expected.length);

  const checkedInList = listEl("checkedInGuests");
  if (checkedIn.length === 0) {
    showListMessage("checkedInGuests", "No guests checked in yet.");
  } else {
    checkedInList.replaceChildren(...checkedIn.map((r) => {
      // There is no bed assignment in the backend yet, so show the storage bin.
      const place = r.status === "OVERFLOW" ? "Overflow"
        : r.assignedBinLabel != null ? `Bin ${r.assignedBinLabel}` : "";
      return el("li", { attrs: { "data-guest-id": String(r.checkedInGuestId ?? "") } }, [
        el("span", { text: guestName(r), attrs: { "data-field": "name" } }),
        el("span", { className: "muted", text: place, attrs: { "data-field": "bed" } }),
      ]);
    }));
  }

  const expectedList = listEl("notCheckedInGuests");
  if (expected.length === 0) {
    showListMessage("notCheckedInGuests", "Everyone on tonight's list has arrived.");
  } else {
    expectedList.replaceChildren(...expected.map((r) => {
      const button = el("button", {
        className: "btn-small",
        text: "Check In",
        attrs: {
          type: "button",
          "data-action": "check-in-guest",
          "data-reservation-id": String(r.reservationId),
          "aria-label": `Check in ${guestName(r)}`,
        },
      });
      return el("li", { attrs: { "data-guest-id": String(r.listedGuestId ?? "") } }, [
        el("span", { text: guestName(r), attrs: { "data-field": "name" } }),
        button,
      ]);
    }));
  }
}

/**
 * Past events are Movie / Art attendance records. There is no "list events"
 * function, so walk back one week at a time until enough are found.
 */
async function loadPastEvents() {
  const today = currentServiceDate();
  const events = [];
  try {
    for (let start = 1; start <= PAST_EVENT_LOOKBACK_DAYS && events.length < PAST_EVENT_LIMIT; start += 7) {
      const dates = Array.from({ length: 7 }, (_, i) => shiftDate(today, start + i));
      const days = await Promise.all(dates.map((date) => getActivitiesOn(date)));
      days.forEach((records, i) => {
        const types = new Set(records.map((r) => r.activityType).filter((type) => EVENT_TYPES.has(type)));
        types.forEach((type) => events.push({ name: type, date: dates[i] }));
      });
    }
  } catch (error) {
    showListMessage("pastEvents", errorMessage(error));
    return;
  }

  if (events.length === 0) {
    showListMessage("pastEvents", "No recent events.");
    return;
  }
  listEl("pastEvents").replaceChildren(...events.slice(0, PAST_EVENT_LIMIT).map((event) =>
    el("li", {}, [
      el("span", { text: event.name, attrs: { "data-field": "eventName" } }),
      el("span", { text: shortDate(event.date), attrs: { "data-field": "eventDate" } }),
    ])));
}

// ---------------------------------------------------------------- actions

async function checkInGuest(button) {
  const reservationId = Number(button.dataset.reservationId);
  if (!reservationId) return;
  button.disabled = true;
  button.textContent = "Checking in…";
  try {
    await updateReservationStatus(reservationId, "CHECKED_IN");
    const name = button.closest("li")?.querySelector('[data-field="name"]')?.textContent ?? "Guest";
    notify(`${name} checked in.`);
    await Promise.all([loadGuests(), loadBinsAndLinen()]);
  } catch (error) {
    notify(errorMessage(error), true);
    button.disabled = false;
    button.textContent = "Check In";
  }
}

async function logout(button) {
  button.disabled = true;
  try {
    await signOut();
  } finally {
    window.location.href = "/login";
  }
}

function openPage(page) {
  if (!(page in PAGE_ROUTES)) return;
  const route = PAGE_ROUTES[page];
  if (page === "dashboard") return;
  if (route === null) {
    notify("That page isn't available yet.");
    return;
  }
  window.location.href = route;
}

function wireButtons() {
  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (actionButton) {
      if (actionButton.dataset.action === "logout") logout(actionButton);
      if (actionButton.dataset.action === "check-in-guest") checkInGuest(actionButton);
      return;
    }
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) openPage(pageButton.dataset.page);
  });
}

// ---------------------------------------------------------------- start

async function init() {
  wireButtons();

  try {
    await getCurrentStaffMember();
  } catch {
    window.location.href = "/login";
    return;
  }

  // Replace the sample markup while real data loads.
  ["checkedInGuests", "notCheckedInGuests", "pastEvents"].forEach((name) => showListMessage(name, "Loading…"));
  ["binsAvailable", "binsTotal", "checkedInCount", "notCheckedInCount", "linenClean", "linenDirty", "linenTotal"]
    .forEach((name) => setField(name, "…"));

  await Promise.allSettled([loadFacilityName(), loadBinsAndLinen(), loadGuests(), loadPastEvents()]);
}

init();
