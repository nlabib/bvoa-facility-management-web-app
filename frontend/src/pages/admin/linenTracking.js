/**
 * Linen Tracking page logic for linenTracking.html.
 */
import { getCurrentStaffMember, signOut } from "../../services/auth";
import { getFacilityConfiguration } from "../../api/facilityConfigurationApi";
import { getStorageBinInventory, markStorageBinClean } from "../../api/storageBinApi";
import { getReservations } from "../../api/reservationApi";
import { currentServiceDate } from "../../features/guest-list/workflow";

/** Where each data-page button goes. null = not built yet. */
const PAGE_ROUTES = {
  dashboard: "./dashboard.html",
  "guest-list": "/reservations",
  "storage-bins": "./storage.html",
  "linen-tracking": null, // already here
  "activities-events": "/activities",
  "guest-search": "/guests",
};

/** Latest data, kept so button clicks can look up the bin they belong to. */
let bins = [];

// ---------------------------------------------------------------- helpers

function setField(name, value) {
  document.querySelectorAll(`[data-field="${name}"]`).forEach((node) => {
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
  return document.querySelector('[data-list="linenBeds"]');
}

function showTableMessage(message) {
  tableBody().replaceChildren(
    el("tr", {}, [el("td", { className: "na", text: message, attrs: { colspan: "3" } })]),
  );
}

/** Small toast at the bottom of the screen for errors and confirmations. */
let toastTimer;
function notify(message, isError = false) {
  let toast = document.getElementById("linen-toast");
  if (!toast) {
    toast = el("div", { attrs: { id: "linen-toast", role: "status", "aria-live": "polite" } });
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
  return error?.response?.data?.message ?? error?.message ?? "Something went wrong";
}

function guestName(reservation) {
  if (reservation.preferredName && reservation.lastName) {
    return `${reservation.preferredName} ${reservation.lastName}`;
  }
  return reservation.requestedName;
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

/** Bin id -> guest name for tonight's guest list. */
async function loadOccupants() {
  try {
    const reservations = await getReservations(currentServiceDate());
    return new Map(reservations
      .filter((r) => r.assignedBinId != null)
      .map((r) => [r.assignedBinId, guestName(r)]));
  } catch {
    return new Map(); // Still show linen status without names.
  }
}

async function loadLinen() {
  let occupants;
  try {
    [bins, occupants] = await Promise.all([getStorageBinInventory(), loadOccupants()]);
  } catch (error) {
    bins = [];
    showTableMessage(errorMessage(error));
    ["linenClean", "linenDirty", "linenTotal"].forEach((name) => setField(name, "–"));
    return;
  }

  setField("linenClean", bins.filter((bin) => bin.linensFresh === true).length);
  setField("linenDirty", bins.filter((bin) => bin.linensFresh !== true).length);
  setField("linenTotal", bins.length);

  if (bins.length === 0) {
    showTableMessage("No storage bins are set up for this facility.");
    return;
  }
  tableBody().replaceChildren(...bins.map((bin) => buildRow(bin, occupants.get(bin.id))));
}

function buildRow(bin, occupant) {
  const label = bin.binNumber ?? bin.id;
  const clean = bin.linensFresh === true;
  const inUse = !bin.available;

  // An assigned bin is in use even if tonight's list doesn't show who has it
  // (e.g. a guest from an earlier night who hasn't checked out).
  const guestText = occupant ?? (inUse ? "In use" : "N/A");
  const guestCell = el("span", {
    className: occupant ? "" : "na",
    text: guestText,
    attrs: { "data-field": "guestName" },
  });

  const button = el("button", {
    className: `status ${clean ? "clean" : "dirty"}`,
    text: clean ? "Clean" : "Dirty",
    attrs: {
      type: "button",
      "data-action": "toggle-linen-status",
      "data-status": clean ? "clean" : "dirty",
      "data-bin-id": String(bin.id),
      "aria-label": clean
        ? `Bed ${label} linen: Clean`
        : `Bed ${label} linen: Dirty. Click to mark clean`,
    },
  });
  if (!clean && inUse) {
    button.title = "Can't mark clean while a guest is using this bed";
  }

  return el("tr", { attrs: { "data-bed": String(label), "data-bin-id": String(bin.id) } }, [
    el("td", { text: String(label), attrs: { "data-field": "bedNumber" } }),
    el("td", { className: "center" }, [guestCell]),
    el("td", { className: "center" }, [button]),
  ]);
}

// ---------------------------------------------------------------- actions

async function toggleLinenStatus(button) {
  const binId = Number(button.dataset.binId);
  const bin = bins.find((b) => b.id === binId);
  if (!bin) return;
  const label = bin.binNumber ?? bin.id;

  if (bin.linensFresh === true) {
    // The backend only marks linen dirty itself, when the guest checks out.
    notify(`Bed ${label} linen is clean. It's marked dirty automatically when its guest checks out.`);
    return;
  }
  if (!bin.available) {
    notify(`Bed ${label} is in use. Its linen can be marked clean after the guest checks out.`, true);
    return;
  }

  button.disabled = true;
  button.textContent = "Saving…";
  try {
    await markStorageBinClean(binId);
    notify(`Bed ${label} linen marked clean.`);
    await loadLinen();
  } catch (error) {
    notify(errorMessage(error), true);
    button.disabled = false;
    button.textContent = "Dirty";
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
  if (!(page in PAGE_ROUTES) || page === "linen-tracking") return;
  const route = PAGE_ROUTES[page];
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
      if (actionButton.dataset.action === "toggle-linen-status") toggleLinenStatus(actionButton);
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
  showTableMessage("Loading…");
  ["linenClean", "linenDirty", "linenTotal"].forEach((name) => setField(name, "…"));

  await Promise.allSettled([loadFacility(), loadLinen()]);
}

init();
