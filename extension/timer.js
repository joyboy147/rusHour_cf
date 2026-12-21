(() => {
  const extensionApi = globalThis.browser ?? globalThis.chrome;
  const state = {};
  const stateKeys = ["session", "showPageTimer", "theme"];
  const receivedUpdates = new Set();
  let ready = false;
  let host;
  let badge;
  let clock;
  let interval;
  let sidebar;
  let pinnedSidebar;
  let sidebarStyles;

  // Keeps the sidebar timer on screen without changing how the sidebar itself scrolls.
  function pinTimer() {
    if (!host) return;
    Object.assign(badge.style, { position: "static", top: "", left: "", width: "", zIndex: "" });
    host.style.height = "";
    if (host.parentNode !== sidebar) return;
    const slot = host.getBoundingClientRect();
    if (slot.top >= 8) return;
    host.style.height = `${slot.height}px`;
    Object.assign(badge.style, {
      position: "fixed", top: "8px", left: `${slot.left}px`, width: `${slot.width}px`, zIndex: "1000"
    });
  }

  function placeTimer() {
    if (!host) return;
    const column = sidebar?.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const usable = column?.width >= 200 && column.left >= 0 && column.right <= viewportWidth + 1 &&
      getComputedStyle(sidebar).visibility === "visible";
    if (usable) {
      Object.assign(host.style, { position: "static", width: "100%" });
      if (host.parentNode !== sidebar) sidebar.prepend(host);
    } else {
      Object.assign(host.style, { position: "sticky", width: "fit-content" });
      const content = document.getElementById("pageContent") ?? document.querySelector("main");
      const header = document.getElementById("header");
      if (content && host.parentNode !== content) content.prepend(host);
      else if (!content && header && header.nextSibling !== host) header.after(host);
      else if (host.parentNode === sidebar || !host.isConnected) document.body.prepend(host);
    }
    pinTimer();
  }

  function mountTimer() {
    host = document.createElement("div");
    Object.assign(host.style, {
      display: "block", position: "sticky", top: "0", zIndex: "1", boxSizing: "border-box",
      margin: "0 0 8px auto", pointerEvents: "none"
    });

    const shadow = host.attachShadow({ mode: "closed" });
    badge = document.createElement("div");
    Object.assign(badge.style, {
      display: "flex", boxSizing: "border-box", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
      gap: "4px 10px", padding: "6px 9px", border: "1px solid", borderLeftWidth: "3px",
      borderRadius: "3px", whiteSpace: "nowrap",
      font: "600 12px/1.2 system-ui, sans-serif"
    });
    const label = document.createElement("span");
    label.textContent = "Time left";
    label.id = "rushour-clock-label";
    label.style.color = "var(--rushour-timer-muted)";
    clock = document.createElement("span");
    clock.setAttribute("role", "timer");
    clock.setAttribute("aria-labelledby", label.id);
    Object.assign(clock.style, {
      fontSize: "22px", fontWeight: "750", fontVariantNumeric: "tabular-nums"
    });

    badge.append(label, clock);
    shadow.append(badge);
    applyTheme();
    sidebar = document.getElementById("sidebar");
    placeTimer();
    window.addEventListener("resize", placeTimer);
    window.addEventListener("scroll", pinTimer, { passive: true });
    interval = setInterval(draw, 250);
  }

  function applyTheme() {
    if (!badge) return;
    const dark = state.theme === "dark";
    Object.assign(badge.style, {
      background: dark ? "#211d1a" : "#f8f5ed",
      color: dark ? "#f4ebde" : "#211d18",
      borderColor: dark ? "#8c7a6c" : "#a69a89",
      borderLeftColor: dark ? "#ec9a6d" : "#d65a25"
    });
    badge.style.setProperty("--rushour-timer-muted", dark ? "#cbbcaf" : "#635a50");
  }

  function draw() {
    const { session } = state;
    const deadline = session?.cutoffAt ?? session?.endsAt;
    const now = Date.now();
    if (state.showPageTimer === false || !session || session.finishedAt || now >= deadline) {
      host?.remove();
      if (interval !== undefined) {
        clearInterval(interval);
        window.removeEventListener("resize", placeTimer);
        window.removeEventListener("scroll", pinTimer);
      }
      host = badge = clock = interval = sidebar = undefined;
      return;
    }

    if (!host) mountTimer();
    const seconds = Math.ceil((deadline - now) / 1000);
    const remaining = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (clock.textContent !== remaining) clock.textContent = remaining;
  }

  extensionApi.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const key of stateKeys) {
      if (!changes[key]) continue;
      receivedUpdates.add(key);
      state[key] = changes[key].newValue;
    }
    if (!ready) return;
    if (changes.session || changes.showPageTimer) draw();
    if (changes.theme) applyTheme();
  });
  extensionApi.storage.local.get(stateKeys).then(saved => {
    for (const key of stateKeys) {
      if (!receivedUpdates.has(key)) state[key] = saved[key];
    }
    ready = true;
    draw();
  }).catch(error => {
    ready = true;
    console.warn("rusHour could not load the practice timer", error);
  });
})();
