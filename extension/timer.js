(() => {
  let session;
  let host;
  let clock;
  let interval;
  let receivedUpdate = false;

  function mountTimer() {
    host = document.createElement("div");
    Object.assign(host.style, {
      position: "sticky", top: "0", zIndex: "2147483647",
      display: "flex", justifyContent: "flex-end",
      padding: "6px clamp(8px, 2vw, 20px)", pointerEvents: "none"
    });

    const shadow = host.attachShadow({ mode: "closed" });
    const badge = document.createElement("div");
    Object.assign(badge.style, {
      display: "flex", alignItems: "center", gap: "10px", padding: "5px 9px",
      background: "#f8f5ed", color: "#211d18", border: "1px solid #211d18",
      borderLeft: "4px solid #d65a25", borderRadius: "3px", whiteSpace: "nowrap",
      font: "650 12px/1.2 system-ui, sans-serif"
    });
    const label = document.createElement("span");
    label.textContent = "Time left";
    label.id = "rushour-clock-label";
    clock = document.createElement("span");
    clock.setAttribute("role", "timer");
    clock.setAttribute("aria-labelledby", label.id);
    Object.assign(clock.style, {
      fontSize: "22px", fontWeight: "750", fontVariantNumeric: "tabular-nums"
    });

    badge.append(label, clock);
    shadow.append(badge);
    document.body.prepend(host);
    interval = setInterval(draw, 250);
  }

  function draw() {
    const deadline = session?.cutoffAt ?? session?.endsAt;
    const now = Date.now();
    if (!session || session.finishedAt || now >= deadline) {
      host?.remove();
      if (interval !== undefined) clearInterval(interval);
      host = clock = interval = undefined;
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
