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

const radarAxes = ["speed", "accuracy", "consistency", "endurance", "volume", "recovery"];
const radarLabels = ["Speed", "Accuracy", "Consistency", "Endurance", "Volume", "Recovery"];

export function radarChart(metrics, options = {}) {
  const axes = options.axes ?? radarAxes;
  const labels = options.labels ?? radarLabels;
  const count = axes.length;
  const size = options.size ?? 280;
  const center = size / 2;
  const radius = center - 30;
  const angleStep = 2 * Math.PI / count;
  const startAngle = -Math.PI / 2;

  const svg = svgElement("svg", {
    class: "radar-chart",
    viewBox: `0 0 ${size} ${size}`,
    "aria-hidden": "true"
  });

  const levels = options.levels ?? 5;
  for (let level = 1; level <= levels; level++) {
    const r = radius * level / levels;
    const points = axes.map((_, i) => {
      const angle = startAngle + i * angleStep;
      return `${center + r * Math.cos(angle)} ${center + r * Math.sin(angle)}`;
    }).join(" ");
    svg.append(svgElement("polygon", {
      class: "radar-level",
      points,
      fill: "none",
      stroke: "var(--line)"
    }));
  }

  axes.forEach((_, i) => {
    const angle = startAngle + i * angleStep;
    svg.append(svgElement("line", {
      class: "radar-axis",
      x1: center,
      y1: center,
      x2: center + radius * Math.cos(angle),
      y2: center + radius * Math.sin(angle),
      stroke: "var(--line)"
    }));
  });

  labels.forEach((label, i) => {
    const angle = startAngle + i * angleStep;
    const labelRadius = radius + 22;
    const x = center + labelRadius * Math.cos(angle);
    const y = center + labelRadius * Math.sin(angle);
    svg.append(svgElement("text", {
      class: "radar-label",
      x, y,
      "text-anchor": Math.cos(angle) > 0.1 ? "start" : Math.cos(angle) < -0.1 ? "end" : "middle",
      "dominant-baseline": Math.sin(angle) > 0.1 ? "hanging" : Math.sin(angle) < -0.1 ? "auto" : "middle",
      fill: "var(--muted)",
      "font-size": "11px"
    }, label));
  });

  const series = options.series ?? [];
  series.forEach(({ name, data, color, dash, visible }) => {
    if (!visible) return;
    const points = axes.map((axis, i) => {
      const value = data[axis] ?? 0;
      const r = radius * value;
      const angle = startAngle + i * angleStep;
      return `${center + r * Math.cos(angle)} ${center + r * Math.sin(angle)}`;
    }).join(" ");

    const path = svgElement("polygon", {
      class: `radar-series radar-series--${name}`,
      points,
      fill: "none",
      stroke: color,
      "stroke-width": name === "current" ? 3 : 2,
      "stroke-dasharray": dash ?? "none",
      "stroke-opacity": name === "median" ? 0.6 : 1
    });
    svg.append(path);

    axes.forEach((axis, i) => {
      const value = data[axis] ?? 0;
      const r = radius * value;
      const angle = startAngle + i * angleStep;
      const cx = center + r * Math.cos(angle);
      const cy = center + r * Math.sin(angle);
      svg.append(svgElement("circle", {
        class: `radar-vertex radar-vertex--${name} radar-vertex--${axis}`,
        cx, cy, r: 4,
        fill: color,
        "data-axis": axis,
        "data-value": value.toFixed(3),
        "data-series": name
      }));
    });
  });

  return { chart: svg, series };
}

export function scoreTrendChart(data, options = {}) {
  // data: [{ date, score, pace, accuracy }, ...] sorted by date ascending
  const size = options.size ?? { width: 340, height: 160 };
  const width = size.width;
  const height = size.height;
  const left = 40, right = 20, top = 20, bottom = 40;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const scores = data.map(d => d.score);
  const minScore = Math.min(...scores, 800);
  const maxScore = Math.max(...scores, 1200);
  const scoreRange = maxScore - minScore || 200;
  const padding = scoreRange * 0.1;
  const yMin = minScore - padding;
  const yMax = maxScore + padding;

  const dates = data.map(d => d.date);
  const xMin = dates[0];
  const xMax = dates[dates.length - 1];
  const xRange = xMax - xMin || 86400000;

  const x = date => left + plotWidth * (date - xMin) / xRange;
  const y = score => top + plotHeight * (1 - (score - yMin) / (yMax - yMin));

  const svg = svgElement("svg", {
    class: "trend-chart",
    viewBox: `0 0 ${width} ${height}`,
    "aria-hidden": "true"
  });

  // Background
  svg.append(svgElement("rect", {
    x: 0, y: 0, width, height,
    fill: "var(--paper)"
  }));

  // Horizontal grid lines (every 50 points)
  const gridStep = 50;
  const startGrid = Math.ceil(yMin / gridStep) * gridStep;
  for (let v = startGrid; v <= yMax; v += gridStep) {
    const yy = y(v);
    svg.append(svgElement("line", {
      class: "trend-grid",
      x1: left, x2: left + plotWidth,
      y1: yy, y2: yy,
      stroke: "var(--line)", "stroke-width": 0.5
    }));
    svg.append(svgElement("text", {
      x: left - 6, y: yy + 3,
      "text-anchor": "end", fill: "var(--muted)", "font-size": "10px"
    }, v.toString()));
  }

  // Vertical grid lines (time intervals)
  const numTimeTicks = Math.min(6, data.length);
  for (let i = 0; i < numTimeTicks; i++) {
    const idx = Math.floor(i * (data.length - 1) / (numTimeTicks - 1));
    const date = data[idx].date;
    const xx = x(date);
    svg.append(svgElement("line", {
      class: "trend-grid",
      x1: xx, x2: xx,
      y1: top, y2: top + plotHeight,
      stroke: "var(--line)", "stroke-width": 0.5
    }));
    const label = new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    svg.append(svgElement("text", {
      x: xx, y: top + plotHeight + 14,
      "text-anchor": "middle", fill: "var(--muted)", "font-size": "10px"
    }, label));
  }

  // Score line
  let path = `M${x(data[0].date)} ${y(data[0].score)}`;
  for (let i = 1; i < data.length; i++) {
    path += ` L${x(data[i].date)} ${y(data[i].score)}`;
  }
  svg.append(svgElement("path", {
    class: "trend-line",
    d: path,
    fill: "none",
    stroke: "var(--orange)",
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  }));

  // Area under line (optional subtle fill)
  const areaPath = path + ` L${x(data[data.length - 1].date)} ${top + plotHeight} L${x(data[0].date)} ${top + plotHeight} Z`;
  svg.append(svgElement("path", {
    class: "trend-area",
    d: areaPath,
    fill: "var(--orange)",
    "fill-opacity": 0.1
  }));

  // Current score marker
  const last = data[data.length - 1];
  svg.append(svgElement("circle", {
    class: "trend-current",
    cx: x(last.date), cy: y(last.score), r: 5,
    fill: "var(--orange)", stroke: "var(--paper)", "stroke-width": 2
  }));

  // Best score marker
  const best = data.reduce((a, b) => a.score > b.score ? a : b);
  if (best.date !== last.date) {
    svg.append(svgElement("circle", {
      class: "trend-best",
      cx: x(best.date), cy: y(best.score), r: 5,
      fill: "var(--solved)", stroke: "var(--paper)", "stroke-width": 2
    }));
  }

  // Axis lines
  svg.append(svgElement("line", {
    x1: left, y1: top, x2: left, y2: top + plotHeight,
    stroke: "var(--muted)", "stroke-width": 1
  }));
  svg.append(svgElement("line", {
    x1: left, y1: top + plotHeight, x2: left + plotWidth, y2: top + plotHeight,
    stroke: "var(--muted)", "stroke-width": 1
  }));

  // Y-axis label
  svg.append(svgElement("text", {
    x: 10, y: top + plotHeight / 2,
    "text-anchor": "middle", fill: "var(--muted)", "font-size": "11px",
    transform: `rotate(-90, 10, ${top + plotHeight / 2})`
  }, "Score"));

  return { chart: svg, yMin, yMax };
}
