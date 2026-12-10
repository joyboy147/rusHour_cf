const namespace = "http://www.w3.org/2000/svg";

function svgElement(tag, attributes, text) {
  const node = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function attemptTotals(attempts) {
  return attempts.reduce((totals, [, verdict, firstAttempt]) => {
    totals.sent++;
    if (verdict > 0) totals.accepted++;
    if (verdict === 2) totals.solved++;
    if (firstAttempt) totals.attempted++;
    return totals;
  }, { sent: 0, accepted: 0, solved: 0, attempted: 0 });
}

export function progressChart(item) {
  const { attempts, settings } = item;
  const limit = settings.minutes * 60000;
  const elapsed = Math.max(0, item.finishedAt - item.startedAt);
  const { sent, accepted, solved, attempted } = attemptTotals(attempts);
  const topCount = Math.max(2, Math.ceil(sent / 2) * 2);
  const left = 31, right = 319, top = 12, bottom = 110;
  const x = ms => left + (right - left) * Math.min(ms / limit, 1);
  const y = count => bottom - (bottom - top) * count / topCount;
  const chart = svgElement("svg", { class: "history-chart", viewBox: "0 0 340 140", "aria-hidden": "true" });
  for (const count of [0, topCount / 2, topCount]) {
    chart.append(
      svgElement("line", { class: "plot-guide", x1: left, x2: right, y1: y(count), y2: y(count) }),
      svgElement("text", { x: left - 5, y: y(count) + 3, "text-anchor": "end" }, count)
    );
  }
  chart.append(
    svgElement("text", { x: left, y: 130 }, "Start"),
    svgElement("text", { x: (left + right) / 2, y: 130, "text-anchor": "middle" }, `${settings.minutes / 2} min`),
    svgElement("text", { x: right, y: 130, "text-anchor": "end" }, `${settings.minutes} min`)
  );
  if (elapsed < limit) {
    chart.append(svgElement("rect", {
      class: "plot-unused", x: x(elapsed), y: top,
      width: right - x(elapsed), height: bottom - top
    }));
  }
  const sentLabel = `${sent} ${sent === 1 ? "submission" : "submissions"}`;
  const solvedLabel = `${solved} unique ${solved === 1 ? "solve" : "solves"}`;
  const series = [{ name: "sent", label: sentLabel, matches: () => true }];
  if (sent === accepted) {
    series[0].label += ` · ${accepted} accepted`;
  } else {
    series.push({ name: "accepted", label: `${accepted} accepted`, matches: verdict => verdict > 0 });
  }
  if (accepted === solved) {
    series.at(-1).label += ` · ${solvedLabel}`;
  } else {
    series.push({ name: "solved", label: solvedLabel, matches: verdict => verdict === 2 });
  }

  for (const { name, matches } of series) {
    let count = 0;
    let path = `M${left} ${bottom}`;
    for (const [ms, verdict] of attempts) {
      if (matches(verdict)) path += ` H${x(ms)} V${y(++count)}`;
    }
    path += ` H${x(elapsed)}`;
    chart.append(svgElement("path", { class: `plot-${name}`, d: path }));
  }
  const percentage = sent ? Math.round(accepted / sent * 100) + "% accepted" : "No submissions";
  const caption = document.createElement("p");
  caption.textContent = `${percentage} · ${attempted}/${settings.count} problems attempted`;
  return { chart, caption, series };
}
