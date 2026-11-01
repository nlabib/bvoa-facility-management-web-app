/* =============================================================
   app.js — behavior for bed-assignment.html
   Written in plain JavaScript with React.createElement (no JSX),
   so it runs by just opening the HTML file in a browser.
   ============================================================= */
(function () {
  "use strict";

  const { useState, useEffect } = React;
  const h = React.createElement; // shorthand: h(tag, props, ...children)

  /* =========================================================
     BED OCCUPANCY — one boolean per bed.
     true  = occupied (assigned to a guest)
     false = open
     These are the starting values. Once you assign beds on the
     page, your changes are saved in the browser; use the
     "Reset to defaults" link to go back to these values.
     ========================================================= */
  const bed1Occupied  = true;
  const bed2Occupied  = true;
  const bed3Occupied  = false;
  const bed4Occupied  = false;
  const bed5Occupied  = true;
  const bed6Occupied  = true;
  const bed7Occupied  = true;
  const bed8Occupied  = false;
  const bed9Occupied  = false;
  const bed10Occupied = false;
  const bed11Occupied = false;
  const bed12Occupied = false;
  const bed13Occupied = false;
  const bed14Occupied = false;
  const bed15Occupied = false;
  const bed16Occupied = false;
  const bed17Occupied = false;
  const bed18Occupied = false;
  const bed19Occupied = false;
  const bed20Occupied = false;
  const bed21Occupied = false;
  const bed22Occupied = false;
  const bed23Occupied = false;
  const bed24Occupied = false;
  const bed25Occupied = false;
  const bed26Occupied = false;
  const bed27Occupied = false;
  const bed28Occupied = false;
  const bed29Occupied = false;
  const bed30Occupied = false;
  const bed31Occupied = false;
  const bed32Occupied = false;
  const bed33Occupied = false;
  const bed34Occupied = false;
  const bed35Occupied = false;
  const bed36Occupied = false;

  // Collect the booleans in order so the grid can loop over them
  const initialOccupancy = [
    bed1Occupied,  bed2Occupied,  bed3Occupied,  bed4Occupied,  bed5Occupied,  bed6Occupied,
    bed7Occupied,  bed8Occupied,  bed9Occupied,  bed10Occupied, bed11Occupied, bed12Occupied,
    bed13Occupied, bed14Occupied, bed15Occupied, bed16Occupied, bed17Occupied, bed18Occupied,
    bed19Occupied, bed20Occupied, bed21Occupied, bed22Occupied, bed23Occupied, bed24Occupied,
    bed25Occupied, bed26Occupied, bed27Occupied, bed28Occupied, bed29Occupied, bed30Occupied,
    bed31Occupied, bed32Occupied, bed33Occupied, bed34Occupied, bed35Occupied, bed36Occupied,
  ];

  // Beds held for mobility needs (nearest the ramp). Shown as "Reserved" when not occupied.
  const reservedBeds = [3, 4];

  // Guest names for beds that start occupied (bed number -> name)
  const guestNames = {
    1: "Darnell Jackson",
    2: "Earl Tomlinson",
    5: "Johnny Williams",
    6: "Linda Price",
    7: "Marcus Green",
  };

  // Private rooms: 20 rooms, all open to start
  const PRIVATE_ROOM_COUNT = 20;
  const initialPrivateOccupancy = new Array(PRIVATE_ROOM_COUNT).fill(false);

  const NAV_ITEMS = [
    "Home", "Guest Profile", "Room Page", "Bed Assignment",
    "Activity Log", "Suspension Management", "Storage/Linen",
  ];

  /* ---------- Saving to the browser (localStorage) ---------- */
  const STORAGE_KEY = "bva-bed-assignment-v1";

  function defaultState() {
    return {
      occupancy: initialOccupancy.slice(),
      names: Object.assign({}, guestNames),
      privateOccupancy: initialPrivateOccupancy.slice(),
      privateNames: {},
      log: [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const saved = JSON.parse(raw);
      // Fall back to defaults if the saved data doesn't look right
      if (!Array.isArray(saved.occupancy) || saved.occupancy.length !== 36) return defaultState();
      return Object.assign(defaultState(), saved);
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      /* storage unavailable (e.g. private window) — page still works, just won't remember */
    }
  }

  function clearState() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
  }

  /* ======================= Components ======================= */

  function Sidebar(props) {
    return h("aside", { className: "sidebar" },
      h("div", { className: "logo" }, "Logo/Bigger Vision of Athens"),
      h("div", { className: "sidebar-title" }, "Sidebar"),
      NAV_ITEMS.map(function (item) {
        return h("button", {
          key: item,
          className: "nav-item" + (item === props.page ? " active" : ""),
          onClick: function () { props.onNavigate(item); },
        }, item);
      })
    );
  }

  // One tile in a grid (a bed or a private room)
  function Tile(props) {
    let status = "open";
    let label = "Open";
    if (props.occupied) {
      status = "assigned";
      label = props.name || "Assigned";
    } else if (props.reserved) {
      status = "reserved";
      label = "Reserved";
    }
    return h("button", {
      className: "bed " + status,
      onClick: function () { props.onSelect(props.number); },
      title: props.occupied
        ? props.prefix + " " + props.number + ": " + label
        : props.prefix + " " + props.number + ": click to assign",
    },
      h("div", { className: "bed-num" }, props.number),
      h("div", { className: "bed-label" }, label)
    );
  }

  // Popup: asks for a name (open bed) or offers check-out (occupied bed)
  function AssignModal(props) {
    const [name, setName] = useState("");
    const [error, setError] = useState("");

    function submit(e) {
      e.preventDefault();
      const trimmed = name.trim();
      if (!trimmed) {
        setError("Please enter a name.");
        return;
      }
      props.onAssign(trimmed);
    }

    let content;
    if (props.occupied) {
      content = h(React.Fragment, null,
        h("h3", null, props.label),
        h("p", null, "Occupied by ", h("strong", null, props.currentName), "."),
        h("div", { className: "modal-actions" },
          h("button", { className: "btn", onClick: props.onClose }, "Close"),
          h("button", { className: "btn danger", onClick: props.onRelease }, "Check out")
        )
      );
    } else {
      content = h("form", { onSubmit: submit },
        h("h3", null, "Assign " + props.label),
        h("p", null, props.reserved
          ? "This bed is reserved for guests with mobility needs. Who is it occupied by?"
          : "Who is this " + (props.isRoom ? "room" : "bed") + " occupied by?"),
        h("input", {
          autoFocus: true,
          type: "text",
          placeholder: "Guest name",
          value: name,
          onChange: function (e) { setName(e.target.value); setError(""); },
        }),
        error ? h("div", { className: "error" }, error) : null,
        h("div", { className: "modal-actions" },
          h("button", { type: "button", className: "btn", onClick: props.onClose }, "Cancel"),
          h("button", { type: "submit", className: "btn primary" }, "Assign")
        )
      );
    }

    return h("div", { className: "overlay", onClick: props.onClose },
      h("div", { className: "modal", onClick: function (e) { e.stopPropagation(); } }, content)
    );
  }

  function Legend() {
    return h("div", { className: "legend" },
      h("div", { className: "legend-item" }, h("span", { className: "swatch open" }), " Open"),
      h("div", { className: "legend-item" }, h("span", { className: "swatch reserved" }), " Reserved (mobility, nearest ramp)"),
      h("div", { className: "legend-item" }, h("span", { className: "swatch assigned" }), " Assigned")
    );
  }

  function OpenRoomGrid(props) {
    return h("div", { className: "floor" },
      h("div", { className: "side-panel" },
        h("span", { className: "side-label" }, "HANDICAP RAMP"),
        h("span", { className: "side-label" }, "BATHROOM")
      ),
      h("div", { className: "grid" },
        props.occupancy.map(function (occupied, i) {
          return h(Tile, {
            key: i + 1,
            number: i + 1,
            prefix: "Bed",
            occupied: occupied,
            reserved: reservedBeds.indexOf(i + 1) !== -1,
            name: props.names[i + 1],
            onSelect: props.onSelect,
          });
        })
      )
    );
  }

  function PrivateRoomGrid(props) {
    return h("div", { className: "floor" },
      h("div", { className: "grid private" },
        props.occupancy.map(function (occupied, i) {
          return h(Tile, {
            key: i + 1,
            number: i + 1,
            prefix: "Room",
            occupied: occupied,
            reserved: false,
            name: props.names[i + 1],
            onSelect: props.onSelect,
          });
        })
      )
    );
  }

  function ActivityLog(props) {
    if (props.log.length === 0) {
      return h("div", { className: "placeholder" },
        "No activity yet. Assignments and check-outs will show up here.");
    }
    return h("ul", { className: "log" },
      props.log.map(function (entry, i) {
        return h("li", { key: i },
          h("time", null, entry.time),
          h("span", null, entry.text)
        );
      })
    );
  }

  /* ========================= App ========================= */

  function App() {
    const [loggedIn, setLoggedIn] = useState(true);
    const [page, setPage] = useState("Bed Assignment");
    const [tab, setTab] = useState("open"); // "open" or "private"
    const [data, setData] = useState(loadState);
    const [selected, setSelected] = useState(null); // { kind: "bed" | "room", number }

    // Save whenever the data changes
    useEffect(function () { saveState(data); }, [data]);

    // Close the popup with the Escape key
    useEffect(function () {
      function onKey(e) { if (e.key === "Escape") setSelected(null); }
      window.addEventListener("keydown", onKey);
      return function () { window.removeEventListener("keydown", onKey); };
    }, []);

    function addLog(prev, text) {
      const entry = { time: new Date().toLocaleString(), text: text };
      return [entry].concat(prev).slice(0, 200); // newest first, keep the last 200
    }

    function assign(name) {
      const s = selected;
      setData(function (prev) {
        const next = Object.assign({}, prev);
        if (s.kind === "bed") {
          next.occupancy = prev.occupancy.map(function (o, i) { return i === s.number - 1 ? true : o; });
          next.names = Object.assign({}, prev.names, { [s.number]: name });
          next.log = addLog(prev.log, name + " assigned to Bed " + s.number);
        } else {
          next.privateOccupancy = prev.privateOccupancy.map(function (o, i) { return i === s.number - 1 ? true : o; });
          next.privateNames = Object.assign({}, prev.privateNames, { [s.number]: name });
          next.log = addLog(prev.log, name + " assigned to Private Room " + s.number);
        }
        return next;
      });
      setSelected(null);
    }

    function release() {
      const s = selected;
      setData(function (prev) {
        const next = Object.assign({}, prev);
        if (s.kind === "bed") {
          const who = prev.names[s.number] || "Guest";
          next.occupancy = prev.occupancy.map(function (o, i) { return i === s.number - 1 ? false : o; });
          next.names = Object.assign({}, prev.names);
          delete next.names[s.number];
          next.log = addLog(prev.log, who + " checked out of Bed " + s.number);
        } else {
          const who = prev.privateNames[s.number] || "Guest";
          next.privateOccupancy = prev.privateOccupancy.map(function (o, i) { return i === s.number - 1 ? false : o; });
          next.privateNames = Object.assign({}, prev.privateNames);
          delete next.privateNames[s.number];
          next.log = addLog(prev.log, who + " checked out of Private Room " + s.number);
        }
        return next;
      });
      setSelected(null);
    }

    function resetAll() {
      if (window.confirm("Reset all beds and rooms to their starting values? This clears the activity log too.")) {
        clearState();
        setData(defaultState());
      }
    }

    function logout() {
      if (window.confirm("Log out?")) {
        setSelected(null);
        setLoggedIn(false);
      }
    }

    if (!loggedIn) {
      return h("div", { className: "logged-out" },
        h("h1", null, "You've been logged out"),
        h("button", { className: "btn primary", onClick: function () { setLoggedIn(true); } }, "Log back in")
      );
    }

    // ----- Main content for the current page -----
    let heading = page;
    let headerRight = null;
    let body;

    if (page === "Bed Assignment") {
      const isOpenRoom = tab === "open";
      const occ = isOpenRoom ? data.occupancy : data.privateOccupancy;
      const available = occ.filter(function (o) { return !o; }).length;
      headerRight = h("span", { className: "available" },
        available + "/" + occ.length + (isOpenRoom ? " Beds Available" : " Rooms Available"));

      body = h(React.Fragment, null,
        h("h2", null, "Floor Plan"),
        h("div", { className: "tabs" },
          h("button", {
            className: "tab" + (isOpenRoom ? " active" : ""),
            onClick: function () { setTab("open"); },
          }, "Open Room (36 beds)"),
          h("button", {
            className: "tab" + (!isOpenRoom ? " active" : ""),
            onClick: function () { setTab("private"); },
          }, "Private Rooms (20)"),
          h("button", { className: "reset", onClick: resetAll }, "Reset to defaults")
        ),
        isOpenRoom
          ? h(OpenRoomGrid, {
              occupancy: data.occupancy,
              names: data.names,
              onSelect: function (n) { setSelected({ kind: "bed", number: n }); },
            })
          : h(PrivateRoomGrid, {
              occupancy: data.privateOccupancy,
              names: data.privateNames,
              onSelect: function (n) { setSelected({ kind: "room", number: n }); },
            }),
        isOpenRoom ? h(Legend) : null
      );
    } else if (page === "Activity Log") {
      body = h(ActivityLog, { log: data.log });
    } else {
      body = h("div", { className: "placeholder" }, "The " + page + " page hasn't been built yet.");
    }

    // ----- Popup for the selected bed/room -----
    let modal = null;
    if (selected) {
      const isBed = selected.kind === "bed";
      const occupied = isBed
        ? data.occupancy[selected.number - 1]
        : data.privateOccupancy[selected.number - 1];
      const currentName = isBed ? data.names[selected.number] : data.privateNames[selected.number];
      modal = h(AssignModal, {
        key: selected.kind + selected.number,
        label: (isBed ? "Bed " : "Private Room ") + selected.number,
        isRoom: !isBed,
        reserved: isBed && reservedBeds.indexOf(selected.number) !== -1,
        occupied: occupied,
        currentName: currentName,
        onAssign: assign,
        onRelease: release,
        onClose: function () { setSelected(null); },
      });
    }

    return h("div", { className: "app" },
      h(Sidebar, {
        page: page,
        onNavigate: function (p) { setSelected(null); setPage(p); },
      }),
      h("main", { className: "main" },
        h("div", { className: "topbar" },
          h("button", { className: "logout", onClick: logout }, "Logout")
        ),
        h("div", { className: "header-row" },
          h("h1", null, heading),
          headerRight
        ),
        body,
        modal
      )
    );
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
})();
