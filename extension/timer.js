(() => {
  const path = location.pathname.match(/^\/problemset\/problem\/(\d+)\/([a-z0-9]+)\/?$/i);
  if (!path) return;
  const [, contestId, index] = path;
  let session;
  let badge;
  let interval;
  function draw() {
    const problemIndex = session?.problems.findIndex(problem =>
      String(problem.contestId) === contestId && problem.index === index);
    const deadline = session?.cutoffAt ?? session?.endsAt;
    if (problemIndex == null || problemIndex < 0 || session.finishedAt || Date.now() >= deadline) {
      badge?.remove();
      badge = undefined;
      clearInterval(interval);
      interval = undefined;
      return;
    }
    if (!badge) {
      const host = document.createElement("div");
      Object.assign(host.style, { position: "fixed", right: "16px", bottom: "16px", zIndex: "2147483647" });
      const shadow = host.attachShadow({ mode: "closed" });
      const label = document.createElement("span");
      Object.assign(label.style, {
        display: "block", font: "700 14px system-ui", padding: "8px 12px",
        background: "#f8f5ed", color: "#211d18", border: "1px solid #211d18",
        borderLeft: "4px solid #d65a25", borderRadius: "3px", fontVariantNumeric: "tabular-nums"
      });
      label.setAttribute("role", "timer");
      shadow.append(label);
      document.body.append(host);
      badge = host;
      badge.timerLabel = label;
      interval = setInterval(draw, 500);
    }
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    const solved = session.results.filter(result => result.acceptedAt !== null).length;
    badge.timerLabel.textContent = `rHr  ·  ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}  ·  ${solved}/${session.problems.length} AC`;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.session) return;
    session = changes.session.newValue;
    draw();
  });
  chrome.storage.local.get("session").then(saved => {
    session = saved.session;
    draw();
  });
})();
