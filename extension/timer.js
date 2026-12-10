(() => {
  let session;
  let host;
  let badge;
  let clock;
  let interval;
  let sidebar;
  let layoutObserver;
  let receivedUpdate = false;

  const gutter = 8;

  function placeTimer() {
    if (!host) return;
    const column = sidebar?.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    if (column?.width >= 200 && column.left >= 0 && column.right <= viewportWidth + 1 &&
        getComputedStyle(sidebar).visibility === "visible") {
      host.style.width = "100%";
      if (host.parentNode !== sidebar) sidebar.prepend(host);

      // Park beneath visible sidebar controls until their column has scrolled away.
      // The inline slot stays the same height while the badge follows the viewport.
      const height = badge.offsetHeight;
      const top = Math.max(gutter, column.bottom + gutter);
      if (host.getBoundingClientRect().bottom <= gutter && top + height + gutter <= window.innerHeight) {
        host.style.minHeight = `${height}px`;
        Object.assign(badge.style, {
          position: "fixed", left: `${column.left}px`, top: `${top}px`,
          width: `${column.width}px`, zIndex: "1"
        });
      } else {
        undockTimer();
      }
      return;
    }

    undockTimer();
    host.style.width = "fit-content";
    const content = document.getElementById("pageContent") ?? document.querySelector("main");
    const header = document.getElementById("header");
    if (content && host.parentNode !== content) content.prepend(host);
    else if (!content && header && header.nextSibling !== host) header.after(host);
    else if (host.parentNode === sidebar || !host.isConnected) document.body.prepend(host);
  }

  function undockTimer() {
    if (badge.style.position !== "fixed") return;
    Object.assign(badge.style, { position: "", left: "", top: "", width: "", zIndex: "" });
    host.style.minHeight = "";
  }

  function mountTimer() {
    host = document.createElement("div");
    Object.assign(host.style, {
      display: "block", boxSizing: "border-box", margin: "0 0 8px", pointerEvents: "none"
    });

    const shadow = host.attachShadow({ mode: "closed" });
    badge = document.createElement("div");
    Object.assign(badge.style, {
      display: "flex", boxSizing: "border-box", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
      gap: "4px 10px", padding: "6px 9px", background: "#f8f5ed", color: "#211d18", border: "1px solid #211d18",
      borderLeft: "4px solid #d65a25", borderRadius: "3px", whiteSpace: "nowrap",
      font: "650 12px/1.2 system-ui, sans-serif"
    });
    const label = document.createElement("span");
    label.textContent = "rusHour · Time left";
    label.id = "rushour-clock-label";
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
    if (sidebar) {
      window.addEventListener("scroll", placeTimer, { passive: true });
      layoutObserver = new ResizeObserver(placeTimer);
      layoutObserver.observe(sidebar);
    }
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
        if (sidebar) window.removeEventListener("scroll", placeTimer);
      }
      layoutObserver?.disconnect();
      host = badge = clock = interval = sidebar = layoutObserver = undefined;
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
