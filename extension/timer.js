(() => {
  let session;
  let host;
  let badge;
  let clock;
  let interval;
  let sidebar;
  let pinnedSidebar;
  let sidebarStyles;
  let receivedUpdate = false;

  const dockStyles = {
    position: "sticky", top: "8px", maxHeight: "calc(100dvh - 16px)", overflowY: "auto"
  };

  function restoreSidebar() {
    if (!pinnedSidebar) return;
    Object.assign(pinnedSidebar.style, sidebarStyles);
    pinnedSidebar = sidebarStyles = undefined;
  }

  function placeTimer() {
    if (!host) return;
    const column = sidebar?.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const usable = column?.width >= 200 && column.left >= 0 && column.right <= viewportWidth + 1 &&
      getComputedStyle(sidebar).visibility === "visible";
    if (usable) {
      if (!pinnedSidebar) {
        pinnedSidebar = sidebar;
        sidebarStyles = Object.fromEntries(Object.keys(dockStyles).map(key => [key, sidebar.style[key]]));
        Object.assign(sidebar.style, dockStyles);
      }
      host.style.width = "100%";
      if (host.parentNode !== sidebar) sidebar.prepend(host);
      return;
    }

    restoreSidebar();
    host.style.width = "fit-content";
    const content = document.getElementById("pageContent") ?? document.querySelector("main");
    const header = document.getElementById("header");
    if (content && host.parentNode !== content) content.prepend(host);
    else if (!content && header && header.nextSibling !== host) header.after(host);
    else if (host.parentNode === sidebar || !host.isConnected) document.body.prepend(host);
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
      gap: "4px 10px", padding: "6px 9px", background: "#f8f5ed", color: "#211d18", border: "1px solid #a69a89",
      borderLeft: "3px solid #d65a25", borderRadius: "3px", whiteSpace: "nowrap",
      font: "600 12px/1.2 system-ui, sans-serif"
    });
    const label = document.createElement("span");
    label.textContent = "Time left";
    label.id = "rushour-clock-label";
    label.style.color = "#635a50";
    clock = document.createElement("span");
    clock.setAttribute("role", "timer");
    clock.setAttribute("aria-labelledby", label.id);
    Object.assign(clock.style, {
      fontSize: "22px", fontWeight: "750", fontVariantNumeric: "tabular-nums"
    });

    badge.append(label, clock);
    shadow.append(badge);
    sidebar = document.getElementById("sidebar");
    placeTimer();
    window.addEventListener("resize", placeTimer);
    interval = setInterval(draw, 250);
  }

  function draw() {
    const deadline = session?.cutoffAt ?? session?.endsAt;
    const now = Date.now();
    if (!session || session.finishedAt || now >= deadline) {
      host?.remove();
      if (interval !== undefined) {
        clearInterval(interval);
        window.removeEventListener("resize", placeTimer);
      }
      restoreSidebar();
      host = badge = clock = interval = sidebar = undefined;
      return;
    }

    if (!host) mountTimer();
    const seconds = Math.ceil((deadline - now) / 1000);
    const remaining = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (clock.textContent !== remaining) clock.textContent = remaining;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.session) return;
    receivedUpdate = true;
    session = changes.session.newValue;
    draw();
  });
  chrome.storage.local.get("session").then(saved => {
    if (receivedUpdate) return;
    session = saved.session;
    draw();
  }).catch(error => console.warn("rusHour could not load the practice timer", error));
})();
