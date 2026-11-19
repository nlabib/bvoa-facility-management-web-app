
import { getCurrentStaffMember, signOut } from "../../services/auth";
import { getFacilityConfiguration } from "../../api/facilityConfigurationApi";
import { getStorageBinInventory, markStorageBinClean } from "../../api/storageBinApi";
import { getReservations, updateReservationBin } from "../../api/reservationApi";
import { currentServiceDate } from "../../features/guest-list/workflow";

/** Where each data-page button goes. null = not built yet. */
const PAGE_ROUTES = {
  dashboard: "./dashboard.html",
  "guest-list": "/reservations",
  "storage-bins": null, // already here
  "linen-tracking": "./linenTracking.html",
  "activities-events": "/activities",
  "guest-search": "/guests",
};

/** Reservation statuses the database accepts a bin assignment for. */
const ASSIGNABLE_STATUSES = new Set(["CHECKED_IN", "OVERFLOW", "BIN_ASSIGNED"]);

/** Latest data, kept so button clicks can look up what they belong to. */
let bins = [];
let reservations = [];
/** Bin id -> reservation currently holding it (tonight's list only). */
let occupantsByBin = new Map();
let editing = false;
let searchTerm = "";

// ---------------------------------------------------------------- helpers

function setField(name, value, root = document) {
  root.querySelectorAll(`[data-field="${name}"]`).forEach((node) => {
    node.textContent = String(value);
  });
}

function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (attrs) Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  children.forEach((child) => node.appendChild(child));
  return node;
}

function tableBody() {
  return document.querySelector('[data-list="storageBins"]');
}

function showTableMessage(message) {
  tableBody().replaceChildren(
    el("tr", {}, [el("td", { className: "empty", text: message, attrs: { colspan: "4" } })]),
  );
}

/** Small toast at the bottom of the screen for errors and confirmations. */
let toastTimer;
function notify(message, isError = false) {
  let toast = document.getElementById("storage-toast");
  if (!toast) {
    toast = el("div", { attrs: { id: "storage-toast", role: "status", "aria-live": "polite" } });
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

/** The API wrappers throw AxiosErrors with the database message in response.data. */
function errorMessage(error) {
  if (error?.response?.status === 403) return "You don't have permission to do that.";
  return error?.response?.data?.message ?? error?.message ?? "Something went wrong";
}

function guestName(reservation) {
  if (reservation.preferredName && reservation.lastName) {
    return `${reservation.preferredName} ${reservation.lastName}`;
  }
  return reservation.requestedName;
}

function binLabel(bin) {
  return bin.binNumber ?? bin.id;
}

function displayDate(value) {
  if (!value) return "Never";
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

/** What the Guest column shows for a bin. */
function occupantText(bin) {
  const occupant = occupantsByBin.get(bin.id);
  if (occupant) return guestName(occupant);
  // Assigned to a guest who isn't on tonight's list (e.g. hasn't checked out).
  return bin.available ? null : "In use";
}

// ---------------------------------------------------------------- loaders

async function loadFacility() {
  try {
    const config = await getFacilityConfiguration();
    if (config?.name) setField("facilityName", config.name);
    setField("shelterLocation", config?.address || config?.name || "–");
  } catch {
    // Only facility admins can read the configuration.
    setField("shelterLocation", "–");
  }
}

async function loadReservations() {
  try {
    return await getReservations(currentServiceDate());
  } catch {
    return []; // Still show the bins without guest names.
  }
}

async function loadStorage() {
  try {
    [bins, reservations] = await Promise.all([getStorageBinInventory(), loadReservations()]);
  } catch (error) {
    bins = [];
    reservations = [];
    occupantsByBin = new Map();
    showTableMessage(errorMessage(error));
    return;
  }
  occupantsByBin = new Map(reservations
    .filter((r) => r.assignedBinId != null)
    .map((r) => [r.assignedBinId, r]));
  renderTable();
}

// ---------------------------------------------------------------- rendering

function matchesSearch(bin) {
  if (!searchTerm) return true;
  const term = searchTerm.toLowerCase();
  const guest = occupantText(bin) ?? "";
  return String(binLabel(bin)).toLowerCase().includes(term) || guest.toLowerCase().includes(term);
}

function renderTable() {
  if (bins.length === 0) {
    showTableMessage("No storage bins are set up for this facility.");
    return;
  }
  const visible = bins.filter(matchesSearch);
  if (visible.length === 0) {
    showTableMessage(`No storage matches "${searchTerm}".`);
    return;
  }
  tableBody().replaceChildren(...visible.map(buildRow));
}

function buildRow(bin) {
  const label = String(binLabel(bin));
  const guest = occupantText(bin);

  const guestCell = guest
    ? el("span", { text: guest, attrs: { "data-field": "guestName" } })
    : el("span", { className: "empty", text: "—", attrs: { "data-field": "guestName", "aria-label": "No guest" } });

  const statusCell = bin.available
    ? el("span", { className: "available", text: "Available", attrs: { "data-field": "status", "data-status": "available" } })
    : el("span", { text: "Assigned", attrs: { "data-field": "status", "data-status": "assigned" } });

  const action = editing ? buildAssignSelect(bin) : el("button", {
    className: "btn-view",
    text: "View",
    attrs: {
      type: "button",
      "data-action": "view-storage",
      "data-bin-id": String(bin.id),
      "aria-label": `View storage ${label}`,
    },
  });

  return el("tr", { attrs: { "data-storage": label, "data-bin-id": String(bin.id) } }, [
    el("td", { text: label, attrs: { "data-field": "storageNumber" } }),
    el("td", {}, [guestCell]),
    el("td", {}, [statusCell]),
    el("td", {}, [action]),
  ]);
}

/**
 * Edit mode: a dropdown of tonight's checked-in guests for each bin.
 * Picking a guest moves them into this bin; "— Empty —" unassigns.
 */
function buildAssignSelect(bin) {
  const label = binLabel(bin);
  const occupant = occupantsByBin.get(bin.id);
  const select = el("select", {
    className: "assign-select",
    attrs: {
      "data-action": "assign-storage",
      "data-bin-id": String(bin.id),
      "aria-label": `Guest for storage ${label}`,
    },
  });

  select.appendChild(el("option", { text: "— Empty —", attrs: { value: "" } }));

  if (!bin.available && !occupant) {
    // Held by someone not on tonight's list; can't be changed from here.
    select.appendChild(el("option", { text: "In use (earlier night)", attrs: { value: "locked" } }));
    select.value = "locked";
    select.disabled = true;
    select.title = "This bin is held by a guest who isn't on tonight's list.";
    return select;
  }

  reservations
    .filter((r) => ASSIGNABLE_STATUSES.has(r.status) || r.reservationId === occupant?.reservationId)
    .sort((a, b) => guestName(a).localeCompare(guestName(b)))
    .forEach((r) => {
      const elsewhere = r.assignedBinId != null && r.assignedBinId !== bin.id;
      const text = elsewhere ? `${guestName(r)} (in #${r.assignedBinLabel ?? r.assignedBinId})` : guestName(r);
      select.appendChild(el("option", { text, attrs: { value: String(r.reservationId) } }));
    });

  select.value = occupant ? String(occupant.reservationId) : "";
  select.dataset.previous = select.value;
  return select;
}

function setEditing(on) {
  editing = on;
  const button = document.getElementById("edit-storage-btn");
  button.textContent = on ? "Done Editing" : "Edit Storage List";
  button.setAttribute("aria-pressed", String(on));
  button.classList.toggle("editing", on);
  document.querySelector('th[data-col="action"]').textContent = on ? "Assign Guest" : "Action";
  renderTable();
}

// ---------------------------------------------------------------- view dialog

function dialog() {
  return document.getElementById("storage-dialog");
}

function openDetails(binId) {
  const bin = bins.find((b) => b.id === binId);
  if (!bin) return;
  const dlg = dialog();
  const occupant = occupantsByBin.get(bin.id);
  const clean = bin.linensFresh === true;

  dlg.dataset.binId = String(bin.id);
  setField("detailNumber", binLabel(bin), dlg);
  setField("detailGuest", occupantText(bin) ?? "—", dlg);
  setField("detailStatus", bin.available ? "Available" : "Assigned", dlg);
  setField("detailLinen", clean ? "Clean" : "Needs cleaning", dlg);
  setField("detailLastUsed", displayDate(bin.lastUsedDate), dlg);
  setField("detailLastWashed", displayDate(bin.lastWashedDate), dlg);

  const cleanButton = dlg.querySelector('[data-action="mark-clean"]');
  cleanButton.disabled = clean || !bin.available;
  cleanButton.title = clean
    ? "Linen is already clean"
    : !bin.available ? "Can't mark clean while a guest is using this bin" : "";

  const unassignButton = dlg.querySelector('[data-action="unassign-storage"]');
  unassignButton.hidden = !occupant;

  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}

function closeDetails() {
  const dlg = dialog();
  if (typeof dlg.close === "function") dlg.close();
  else dlg.removeAttribute("open");
}

// ---------------------------------------------------------------- actions

async function withBusy(button, busyText, work) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = busyText;
  try {
    await work();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

async function markClean(button) {
  const binId = Number(dialog().dataset.binId);
  const bin = bins.find((b) => b.id === binId);
  if (!bin) return;
  await withBusy(button, "Saving…", async () => {
    try {
      await markStorageBinClean(binId);
      notify(`Storage ${binLabel(bin)} linen marked clean.`);
      closeDetails();
      await loadStorage();
    } catch (error) {
      notify(errorMessage(error), true);
    }
  });
}

async function unassignFromDialog(button) {
  const binId = Number(dialog().dataset.binId);
  const occupant = occupantsByBin.get(binId);
  const bin = bins.find((b) => b.id === binId);
  if (!occupant || !bin) return;
  if (!window.confirm(`Remove ${guestName(occupant)} from storage ${binLabel(bin)}?`)) return;
  await withBusy(button, "Removing…", async () => {
    try {
      await updateReservationBin(occupant.reservationId, null);
      notify(`${guestName(occupant)} removed from storage ${binLabel(bin)}.`);
      closeDetails();
      await loadStorage();
    } catch (error) {
      notify(errorMessage(error), true);
    }
  });
}

async function assignFromSelect(select) {
  const binId = Number(select.dataset.binId);
  const bin = bins.find((b) => b.id === binId);
  if (!bin) return;
  const label = binLabel(bin);
  const previous = select.dataset.previous ?? "";
  const chosen = select.value;

  select.disabled = true;
  try {
    if (chosen === "") {
      const occupant = occupantsByBin.get(binId);
      if (occupant) {
        await updateReservationBin(occupant.reservationId, null);
        notify(`${guestName(occupant)} removed from storage ${label}.`);
      }
    } else {
      const reservation = reservations.find((r) => r.reservationId === Number(chosen));
      // The guest currently in this bin (if any) is unassigned first.
      const occupant = occupantsByBin.get(binId);
      if (occupant && occupant.reservationId !== Number(chosen)) {
        await updateReservationBin(occupant.reservationId, null);
      }
      await updateReservationBin(Number(chosen), binId);
      notify(`${reservation ? guestName(reservation) : "Guest"} assigned to storage ${label}.`);
    }
    await loadStorage();
  } catch (error) {
    notify(errorMessage(error), true);
    select.value = previous;
    select.disabled = false;
    await loadStorage(); // A partial change may have gone through; show the real state.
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
  if (route === null) return; // current page
  window.location.href = route;
}

function wireButtons() {
  document.addEventListener("click", (event) => {
    const actionButton = event.target.closest("button[data-action]");
    if (actionButton) {
      switch (actionButton.dataset.action) {
        case "logout": logout(actionButton); break;
        case "edit-storage-list": setEditing(!editing); break;
        case "view-storage": openDetails(Number(actionButton.dataset.binId)); break;
        case "close-storage": closeDetails(); break;
        case "mark-clean": markClean(actionButton); break;
        case "unassign-storage": unassignFromDialog(actionButton); break;
        default: break;
      }
      return;
    }
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) openPage(pageButton.dataset.page);
  });

  document.addEventListener("change", (event) => {
    if (event.target.matches('select[data-action="assign-storage"]')) assignFromSelect(event.target);
  });

  document.getElementById("storage-search").addEventListener("input", (event) => {
    searchTerm = event.target.value.trim();
    if (bins.length > 0) renderTable();
  });

  // Clicking the dark backdrop closes the dialog.
  dialog().addEventListener("click", (event) => {
    if (event.target === dialog()) closeDetails();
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
  showTableMessage("Loading…");

  await Promise.allSettled([loadFacility(), loadStorage()]);
}

init();
