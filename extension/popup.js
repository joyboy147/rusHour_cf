import { findAccountHandle } from "./handle.js";
import { finishReason, paceSeconds, previousMatch, recordSession, summarizeSession, aggregateHistory, calculateScore, getScoreTrend } from "./history.js";
import { attemptTotals, progressChart, radarChart, scoreTrendChart } from "./chart.js";

const extensionApi = globalThis.browser ?? globalThis.chrome;

const setup = document.querySelector("#setup");
const advancedSettings = document.querySelector("#advanced-settings");
const topicList = document.querySelector("#excluded-topics");
const topicStatus = document.querySelector("#topic-status");
const retryTopics = document.querySelector("#retry-topics");
let topicsLoaded = false;
let loadingTopics = false;
const recommendationPanel = document.querySelector("#recommendation");
const recommendationLoad = document.querySelector("#recommendation-load");
const recommendationReason = document.querySelector("#recommendation-reason");
const recommendationContests = document.querySelector("#recommendation-contests");
const applyRecommendation = document.querySelector("#apply-recommendation");
const account = document.querySelector("#account");
const signIn = document.querySelector("#sign-in");
const sessionPanel = document.querySelector("#session");
const title = document.querySelector("#title");
const clock = document.querySelector("#clock");
const clockDetail = document.querySelector("#clock-detail");
const progress = document.querySelector("#solve-progress");
const solves = document.querySelector("#solves");
const wrongAttempts = document.querySelector("#wrong");
const problems = document.querySelector("#problems");
const status = document.querySelector("#status");
const actions = document.querySelector("#session-actions");
const sync = document.querySelector("#sync");
const stop = document.querySelector("#stop");
const reset = document.querySelector("#reset");
const start = document.querySelector("#start");
const historyToggle = document.querySelector("#history-toggle");
const preferencesToggle = document.querySelector("#preferences-toggle");
const preferencesPanel = document.querySelector("#preferences-panel");
const themeInput = document.querySelector("#theme");
const pageTimerInput = document.querySelector("#show-page-timer");
const preferencesStatus = document.querySelector("#preferences-status");
const historyPanel = document.querySelector("#history-panel");
const historyEmpty = document.querySelector("#history-empty");
const historyList = document.querySelector("#history-list");
const historyPagination = document.querySelector("#history-pagination");
const historyPrevious = document.querySelector("#history-previous");
const historyNext = document.querySelector("#history-next");
const historyRange = document.querySelector("#history-range");
const exportHistory = document.querySelector("#export-history");
const importHistory = document.querySelector("#import-history");
const historyFile = document.querySelector("#history-file");
const historyStatus = document.querySelector("#history-status");
const comparison = document.querySelector("#comparison");
const comparisonBaseline = document.querySelector("#comparison-baseline");
const comparisonChanges = document.querySelector("#comparison-changes");
const analyticsToggle = document.querySelector("#analytics-toggle");
const analyticsPanel = document.querySelector("#analytics-panel");
const analyticsRange = document.querySelector("#analytics-range");
const analyticsEmpty = document.querySelector("#analytics-empty");
const analyticsChart = document.querySelector("#analytics-chart");
const analyticsLegend = document.querySelector("#analytics-legend");
const analyticsScore = document.querySelector("#analytics-score");
const analyticsTrend = document.querySelector("#analytics-trend");
const sessionDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

let session;
let history = [];
let viewingHistory = false;
const historyPageSize = 20;
let historyPage = 0;
let viewingPreferences = false;
let viewingAnalytics = false;
const preferences = { theme: "light", showPageTimer: true };
const changedPreferences = new Set();
let busy = false;
let message = "";
let handle = null;
let checkingAccount = true;
let recommendation;
let recommendationFailed = false;
let checkingContests = false;
let accountCheck = 0;
const finishLabels = { solved: "All solved", early: "Ended early", expired: "Time expired" };

async function fillAccountHandle() {
  const check = ++accountCheck;
  handle = null;
  recommendation = undefined;
  recommendationFailed = false;
  checkingContests = false;
  checkingAccount = true;
  render();
  const detected = await findAccountHandle().catch(() => null);
  if (check !== accountCheck) return;
  handle = detected;
  checkingAccount = false;
  render();
  if (!handle) return;

  let checkContests = false;
  try {
    const response = await extensionApi.runtime.sendMessage({ type: "recommend", handle });
    if (check !== accountCheck || session) return;
    recommendation = response?.recommendation;
    checkContests = Boolean(recommendation && response.checkContests);
  } catch {
    if (check !== accountCheck || session) return;
  }
  recommendationFailed = !recommendation;
  checkingContests = checkContests;
  render();
  if (!checkContests) return;

  const refined = await extensionApi.runtime.sendMessage({ type: "recommend-contests", handle }).catch(() => null);
  if (check !== accountCheck || session) return;
  recommendation = refined?.recommendation ?? recommendation;
  checkingContests = false;
  render();
}

function renderRecommendation() {
  recommendationPanel.hidden = !handle;
  applyRecommendation.hidden = !recommendation;
  applyRecommendation.disabled = busy;
  if (recommendation) {
    const { minRating, maxRating, count } = recommendation.settings;
    const range = minRating === maxRating ? minRating : `${minRating}–${maxRating}`;
    recommendationLoad.textContent = `${count} ${count === 1 ? "problem" : "problems"} · Rating ${range}`;
  } else {
    recommendationLoad.textContent = "";
  }
  recommendationReason.textContent = recommendation?.reason ??
    (recommendationFailed ? "Recommendation unavailable. You can still set up a session below." : "Checking your rating and practice history…");
  recommendationContests.textContent = checkingContests ? "Checking recent rated contests…" :
    recommendation?.contestSummary ?? "";
  recommendationContests.hidden = !recommendationContests.textContent;
}

applyRecommendation.addEventListener("click", () => {
  if (!recommendation || busy || session || !handle) return;
  for (const [field, value] of Object.entries(recommendation.settings)) {
    setup.elements[field].value = value;
  }
});

function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function paceLabel(seconds) {
  return seconds === null ? "No solves" : `${duration(seconds * 1000)} per solve`;
}

function completedSessions() {
  return [...recordSession(history, session)].sort((a, b) => b.startedAt - a.startedAt);
}

function renderHistory() {
  const sessions = completedSessions();
  const pageCount = Math.ceil(sessions.length / historyPageSize);
  historyPage = Math.max(0, Math.min(historyPage, pageCount - 1));
  const first = historyPage * historyPageSize;
  const end = Math.min(first + historyPageSize, sessions.length);
  historyEmpty.hidden = sessions.length > 0;
  exportHistory.disabled = sessions.length === 0;
  historyPagination.hidden = pageCount <= 1;
  historyPrevious.disabled = historyPage === 0;
  historyNext.disabled = historyPage >= pageCount - 1;
  historyRange.textContent = sessions.length ? `${first + 1}–${end} of ${sessions.length}` : "";
  historyList.start = first + 1;
  historyList.replaceChildren(...sessions.slice(first, end).map((item, index) => {
    const { handle, minRating, maxRating, count, minutes } = item.settings;
    const row = document.createElement("li");
    const date = document.createElement("time");
    date.dateTime = new Date(item.startedAt).toISOString();
    date.textContent = sessionDate.format(item.startedAt);
    const settings = document.createElement("p");
    const rating = minRating === maxRating ? minRating : `${minRating}–${maxRating}`;
    settings.textContent = `${handle} · Rating ${rating} · ${minutes} min limit`;
    const stats = document.createElement("p");
    stats.className = "history-stats";
    stats.textContent = `${item.solved}/${count} solved · ${item.wrong} wrong · ${paceLabel(paceSeconds(item))}`;
    const outcome = document.createElement("p");
    outcome.className = "history-outcome";
    outcome.textContent = `${finishLabels[finishReason(item)]} · ${duration(item.finishedAt - item.startedAt)} elapsed`;
    row.append(date, settings, stats, outcome);
    if (item.attempts) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Submissions over time";
      details.append(summary);
      const draw = () => {
        if (!details.open || details.querySelector("svg")) return;
        const { chart, caption, series } = progressChart(item);
        const legend = document.createElement("ul");
        legend.className = "plot-legend";
        for (const { name, label } of series) {
          const entry = document.createElement("li");
          entry.className = `legend-${name}`;
          entry.textContent = label;
          legend.append(entry);
        }
        details.append(chart, legend, caption);
      };
      details.addEventListener("toggle", draw);
      details.open = first === 0 && index === 0;
      row.append(details);
      draw();
    } else {
      const legacy = document.createElement("p");
      legacy.className = "history-outcome";
      legacy.textContent = "Submission timeline unavailable for this session.";
      row.append(legacy);
    }
    return row;
  }));
}

function changeHistoryPage(direction) {
  historyPage += direction;
  renderHistory();
  historyList.scrollTop = 0;
}

historyPrevious.addEventListener("click", () => changeHistoryPage(-1));
historyNext.addEventListener("click", () => changeHistoryPage(1));

async function renderAnalytics() {
  const sessions = completedSessions();
  const rangeDays = analyticsRange.value === "all" ? "all" : Number(analyticsRange.value);
  const { metrics, seriesData } = aggregateHistory(sessions, session?.finishedAt ? summarizeSession(session) : null, rangeDays);

  const validSessions = sessions.filter(s => s.finishedAt && s.solved > 0);
  const hasData = validSessions.length >= 3;
  analyticsEmpty.hidden = hasData;
  analyticsChart.replaceChildren();
  analyticsLegend.replaceChildren();
  analyticsScore.hidden = !hasData;
  analyticsTrend.hidden = true;
  analyticsTrend.replaceChildren();

  if (!hasData) return;

  // Radar chart
  const { chart, series } = radarChart(metrics, { series: seriesData });
  analyticsChart.appendChild(chart);

  analyticsLegend.replaceChildren(...series.map(({ name, label, color, dash, visible }) => {
    const li = document.createElement("li");
    li.className = `legend-${name} ${visible ? "" : "legend-hidden"}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(visible));
    btn.style.setProperty("--legend-color", color);
    btn.textContent = label;
    btn.addEventListener("click", () => toggleSeries(chart, name, btn));
    btn.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSeries(chart, name, btn); }
    });
    li.appendChild(btn);
    return li;
  }));

  chart.addEventListener("mousemove", e => showTooltip(e, chart));
  chart.addEventListener("mouseleave", hideTooltip);
  chart.addEventListener("focusin", e => showTooltip(e, chart));
  chart.addEventListener("focusout", hideTooltip);

  // Score card
  const currentSeries = seriesData.find(s => s.name === "current");
  if (currentSeries) {
    const pacePct = currentSeries.data.speed;
    const accPct = currentSeries.data.accuracy;
    const score = calculateScore(pacePct, accPct);
    const bestSeries = seriesData.find(s => s.name === "best");
    const bestScore = bestSeries ? calculateScore(bestSeries.data.speed, bestSeries.data.accuracy) : score;
    const medianSeries = seriesData.find(s => s.name === "median");
    const medianScore = medianSeries ? calculateScore(medianSeries.data.speed, medianSeries.data.accuracy) : score;
    const delta = score - medianScore;
    const deltaClass = delta >= 0 ? "score-up" : "score-down";
    const deltaSign = delta >= 0 ? "+" : "";
    analyticsScore.innerHTML = `
      <div class="score-row">
        <div class="score-main">
          <span class="score-label">Your Score</span>
          <span class="score-value">${score}</span>
        </div>
        <span class="score-delta ${deltaClass}">${deltaSign}${delta} vs median</span>
        <span class="score-best">Best: ${bestScore}</span>
      </div>
    `;
  }

  // Trend line chart
  const trendData = await getScoreTrend(validSessions, rangeDays);
  if (trendData.length >= 2) {
    analyticsTrend.hidden = false;
    const { chart: trendChart } = scoreTrendChart(trendData);
    analyticsTrend.appendChild(trendChart);
  }
}

function toggleSeries(chart, name, btn) {
  const visible = btn.getAttribute("aria-pressed") === "true";
  btn.setAttribute("aria-pressed", String(!visible));
  btn.closest("li").classList.toggle("legend-hidden", visible);
  chart.querySelectorAll(`.radar-series--${name}, .radar-vertex--${name}`)
    .forEach(el => el.style.display = visible ? "none" : "");
}

let tooltipEl = null;
function showTooltip(event, chart) {
  const vertex = event.target.closest(".radar-vertex");
  if (!vertex) return;
  const axis = vertex.dataset.axis;
  const value = Number(vertex.dataset.value);
  const series = vertex.dataset.series;
  const percentile = Math.round(value * 100);
  const labels = { speed: "Speed", accuracy: "Accuracy", consistency: "Consistency", endurance: "Endurance", volume: "Volume", recovery: "Recovery" };
  const seriesLabels = { current: "This session", median: "Your median", best: "Personal best" };
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.id = "radar-tooltip";
    tooltipEl.role = "tooltip";
    tooltipEl.setAttribute("aria-live", "polite");
    document.body.appendChild(tooltipEl);
  }
  tooltipEl.innerHTML = `<strong>${labels[axis]}</strong><br>${seriesLabels[series]}<br><span style="font-variant-numeric: tabular-nums;">${percentile}th percentile</span>`;
  const rect = chart.getBoundingClientRect();
  tooltipEl.style.left = `${event.clientX + 12}px`;
  tooltipEl.style.top = `${event.clientY - 8}px`;
  tooltipEl.hidden = false;
}

function hideTooltip() {
  if (tooltipEl) tooltipEl.hidden = true;
}

exportHistory.addEventListener("click", () => {
  const sessions = completedSessions();
  if (!sessions.length) return;
  const exportedAt = new Date().toISOString();
  const data = JSON.stringify({ version: 1, exportedAt, sessions }, null, 2);
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([data + "\n"], { type: "application/json" }));
  link.href = url;
  link.download = `rusHour-history-${exportedAt.slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

importHistory.addEventListener("click", () => historyFile.click());
historyFile.addEventListener("change", async () => {
  const [file] = historyFile.files;
  historyFile.value = "";
  if (!file) return;
  importHistory.disabled = true;
  historyStatus.textContent = "Importing history…";
  try {
    const response = await extensionApi.runtime.sendMessage({ type: "import-history", text: await file.text() });
    if (!response?.ok) {
      historyStatus.textContent = response?.error || "Couldn’t import history.";
      return;
    }
    const { added, skipped } = response;
    historyStatus.textContent = `Imported ${added} ${added === 1 ? "session" : "sessions"}.` +
      (skipped ? ` Skipped ${skipped} ${skipped === 1 ? "duplicate" : "duplicates"}.` : "");
  } catch {
    historyStatus.textContent = "Couldn’t read or import this file.";
  } finally {
    importHistory.disabled = false;
  }
});

function renderComparison(current) {
  const previous = previousMatch(history, current);
  if (!previous) {
    comparisonBaseline.textContent = "No earlier session with these settings.";
    comparisonChanges.replaceChildren();
    return;
  }
  const oldPace = paceSeconds(previous);
  const newPace = paceSeconds(current);
  const currentFinish = finishReason(current);
  const previousFinish = finishReason(previous);
  function describe(label, item, reason, pace) {
    const row = document.createElement("div");
    const heading = document.createElement("h4");
    heading.textContent = label;
    const stats = document.createElement("p");
    stats.textContent = `${item.solved}/${item.settings.count} solved · ${item.wrong} wrong`;
    const timing = document.createElement("p");
    const elapsed = duration(item.finishedAt - item.startedAt);
    timing.textContent = `${paceLabel(pace)} · ${elapsed} elapsed`;
    const outcome = document.createElement("p");
    outcome.textContent = finishLabels[reason];
    row.append(heading, stats, timing, outcome);
    return row;
  }
  const previousRow = describe("Previous session", previous, previousFinish, oldPace);
  const previousDate = document.createElement("time");
  previousDate.dateTime = new Date(previous.startedAt).toISOString();
  previousDate.textContent = sessionDate.format(previous.startedAt);
  previousRow.append(previousDate);
  comparisonBaseline.replaceChildren(describe("This session", current, currentFinish, newPace), previousRow);

  const changes = [];
  if (currentFinish === "early" || previousFinish === "early") {
    changes.push("An early stop changes the time available for solves and attempts.");
  } else if (current.solved !== previous.solved) {
    changes.push("These sessions had different solve counts.");
  } else {
    if (currentFinish === "expired" && previousFinish === "expired") {
      changes.push("Same number solved within the time limit.");
    } else if (newPace !== null && oldPace !== null) {
      const paceDiff = newPace - oldPace;
      changes.push(paceDiff === 0 ? "Same pace" :
        `${duration(Math.abs(paceDiff) * 1000)} ${paceDiff < 0 ? "faster" : "slower"} per solve`);
    }
    const wrongDiff = current.wrong - previous.wrong;
    changes.push(wrongDiff === 0 ? "Same number of wrong attempts" :
      `${Math.abs(wrongDiff)} ${wrongDiff < 0 ? "fewer" : "more"} wrong ${Math.abs(wrongDiff) === 1 ? "attempt" : "attempts"}`);
  }
  comparisonChanges.replaceChildren(...changes.map(text => {
    const row = document.createElement("li");
    row.textContent = text;
    return row;
  }));
}

function updateClock() {
  if (!session) return;
  const deadline = session.cutoffAt ?? session.endsAt;
  const complete = Boolean(session.finishedAt);
  const solved = session.results.filter(result => result.acceptedAt !== null).length;
  const now = Date.now();
  const closing = !complete && (now >= deadline || solved === session.problems.length);
  const elapsed = complete ? session.finishedAt - session.startedAt : 0;
  const heading = complete ? (solved ? "Session pace" : "Problems solved") :
    closing ? "Finalizing results" : "Time remaining";
  const value = complete ? (solved ? duration(elapsed / solved) : `0/${session.problems.length}`) :
    closing ? "Checking verdicts" : duration(deadline - now);
  if (title.textContent !== heading) title.textContent = heading;
  if (clock.textContent !== value) clock.textContent = value;
  clock.classList.toggle("compact", closing);
  if (complete) clock.removeAttribute("role");
  else clock.setAttribute("role", "timer");
  clockDetail.hidden = !complete;
  if (complete) {
    clockDetail.textContent = solved ? `per solve · ${duration(elapsed)} elapsed` :
      `${duration(elapsed)} elapsed`;
  }
  stop.hidden = closing || complete;
  actions.classList.toggle("single", closing);
}

function render() {
  const active = Boolean(session && !session.finishedAt);
  if (active && (viewingHistory || viewingAnalytics)) {
    viewingHistory = false;
    viewingAnalytics = false;
    historyToggle.textContent = "History";
    historyToggle.setAttribute("aria-expanded", "false");
    analyticsToggle.textContent = "Analytics";
    analyticsToggle.setAttribute("aria-expanded", "false");
  }
  historyToggle.hidden = active || viewingPreferences || viewingAnalytics;
  analyticsToggle.hidden = active || viewingPreferences || viewingHistory;
  preferencesPanel.hidden = !viewingPreferences;
  analyticsPanel.hidden = !viewingAnalytics;
  comparison.hidden = !session?.finishedAt;
  setup.hidden = Boolean(session) || viewingHistory || viewingPreferences || viewingAnalytics;
  if (!setup.hidden) renderRecommendation();
  sessionPanel.hidden = !session || viewingHistory || viewingPreferences || viewingAnalytics;
  historyPanel.hidden = !viewingHistory || viewingPreferences || viewingAnalytics;
  if (!historyPanel.hidden) renderHistory();
  if (!analyticsPanel.hidden) renderAnalytics();
  start.disabled = busy || !handle;
  account.textContent = checkingAccount ? "Checking for a signed-in tab…" :
    handle ? `Signed in as ${handle}` : "Sign in, then reopen rusHour.";
  signIn.hidden = checkingAccount || Boolean(handle);
  start.textContent = busy ? "Loading Codeforces…" : "Start practice";
  for (const button of [sync, stop, reset]) button.disabled = busy;
  status.textContent = message || session?.syncError ||
    (session?.pending ? "Codeforces is still judging one or more submissions." : "");
  status.hidden = viewingHistory || viewingPreferences || viewingAnalytics || !status.textContent;
  if (!session) return;

  updateClock();
  const completed = Boolean(session.finishedAt);
  const summary = summarizeSession(session);
  const { solved, wrong } = summary;
  solves.textContent = `${solved}/${session.problems.length}`;
  wrongAttempts.textContent = wrong;
  progress.max = session.problems.length;
  progress.value = solved;
  progress.hidden = completed;
  actions.hidden = completed;
  reset.hidden = !completed;
  if (completed) renderComparison(summary);
  if (completed && session.attempts) {
    const { sent, accepted } = attemptTotals(session.attempts);
    if (sent) clockDetail.textContent += ` · ${accepted}/${sent} submissions accepted`;
  }
  const scrollTop = problems.scrollTop;
  const focusedProblem = problems.contains(document.activeElement) ? document.activeElement.href : null;
  const rows = session.problems.map((problem, index) => {
    const result = session.results[index];
    const row = document.createElement("li");
    const number = document.createElement("span");
    number.className = "problem-number";
    number.setAttribute("aria-hidden", "true");
    number.textContent = index + 1;
    const description = document.createElement("div");
    description.className = "problem-description";
    const link = document.createElement("a");
    link.className = "problem-title";
    link.href = `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = problem.name;
    const details = document.createElement("div");
    details.className = "problem-detail";
    const rating = document.createElement("span");
    rating.className = "problem-rating";
    rating.textContent = problem.rating;
    const verdict = document.createElement("span");
    verdict.className = "problem-verdict";
    if (result.acceptedAt !== null) {
      verdict.classList.add("solved");
      verdict.textContent = "Accepted";
    } else {
      verdict.textContent = "Unsolved";
    }
    description.append(link, rating);
    details.append(verdict);
    if (result.acceptedAt !== null) {
      const acceptedTime = document.createElement("span");
      acceptedTime.textContent = `${duration(result.acceptedAt - session.startedAt)} from start`;
      details.append(acceptedTime);
    }
    if (result.wrong) {
      const attempts = document.createElement("span");
      attempts.textContent = `${result.wrong} wrong`;
      details.append(attempts);
    }
    row.append(number, description, details);
    return row;
  });
  problems.replaceChildren(...rows);
  problems.scrollTop = scrollTop;
  if (focusedProblem) {
    [...problems.querySelectorAll("a")].find(link => link.href === focusedProblem)?.focus({ preventScroll: true });
  }
}

async function send(type, settings) {
  if (busy) return;
  busy = true;
  message = "";
  render();
  try {
    const response = await extensionApi.runtime.sendMessage({ type, settings, sessionStart: session?.startedAt });
    if (!response?.ok) message = response?.error || "The extension couldn’t complete that action.";
  } catch {
    message = "Couldn’t reach the extension. Try reopening the popup.";
  } finally {
    busy = false;
    render();
  }
}

function renderTopicOptions(topics, selected) {
  topicList.replaceChildren(...topics.map(topic => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "excludedTopics";
    checkbox.value = topic;
    checkbox.checked = selected.has(topic);
    label.append(checkbox, topic);
    return label;
  }));
}

async function loadTopics() {
  if (topicsLoaded || loadingTopics) return;
  loadingTopics = true;
  retryTopics.hidden = true;
  topicStatus.textContent = "Loading topics…";
  try {
    const response = await extensionApi.runtime.sendMessage({ type: "topics" });
    if (!response?.ok) throw new Error();
    const selected = new Set(new FormData(setup).getAll("excludedTopics"));
    const topics = [...new Set([...response.topics, ...selected])].sort();
    renderTopicOptions(topics, selected);
    topicsLoaded = true;
    topicStatus.textContent = topics.length ? "" : "No topics available.";
  } catch {
    topicStatus.textContent = "Couldn’t load topics.";
    retryTopics.hidden = false;
  } finally {
    loadingTopics = false;
  }
}

advancedSettings.addEventListener("toggle", () => {
  if (advancedSettings.open) void loadTopics();
});
retryTopics.addEventListener("click", () => void loadTopics());

setup.addEventListener("submit", event => {
  event.preventDefault();
  if (!handle || session || busy) return;
  const form = new FormData(setup);
  const settings = { ...Object.fromEntries(form), handle, excludedTopics: form.getAll("excludedTopics") };
  for (const field of ["minRating", "maxRating", "count", "minutes"]) {
    settings[field] = Number(settings[field]);
  }
  void send("start", settings);
});
sync.addEventListener("click", () => send("sync"));
stop.addEventListener("click", () => send("stop"));
reset.addEventListener("click", () => send("reset"));
function syncPreferences() {
  const dark = preferences.theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeInput.value = dark ? "dark" : "light";
  pageTimerInput.checked = preferences.showPageTimer !== false;
}

async function savePreference(key, value) {
  themeInput.disabled = pageTimerInput.disabled = true;
  preferencesStatus.textContent = "";
  try {
    await extensionApi.storage.local.set({ [key]: value });
    preferences[key] = value;
  } catch {
    preferencesStatus.textContent = "Couldn’t save this setting. Try again.";
  } finally {
    syncPreferences();
    themeInput.disabled = pageTimerInput.disabled = false;
  }
}

themeInput.addEventListener("change", () => savePreference("theme", themeInput.value));
pageTimerInput.addEventListener("change", () => savePreference("showPageTimer", pageTimerInput.checked));
preferencesToggle.addEventListener("click", () => {
  viewingPreferences = !viewingPreferences;
  preferencesToggle.textContent = viewingPreferences ? "Back" : "Settings";
  preferencesToggle.setAttribute("aria-expanded", String(viewingPreferences));
  render();
});
historyToggle.addEventListener("click", () => {
  if (session && !session.finishedAt) return;
  viewingHistory = !viewingHistory;
  if (viewingHistory) {
    historyPage = 0;
    historyList.scrollTop = 0;
  }
  historyToggle.textContent = viewingHistory ? "Back" : "History";
  historyToggle.setAttribute("aria-expanded", String(viewingHistory));
  render();
});
analyticsToggle.addEventListener("click", () => {
  if (session && !session.finishedAt) return;
  viewingAnalytics = !viewingAnalytics;
  analyticsToggle.textContent = viewingAnalytics ? "Back" : "Analytics";
  analyticsToggle.setAttribute("aria-expanded", String(viewingAnalytics));
  render();
});
analyticsRange.addEventListener("change", () => {
  if (!analyticsPanel.hidden) renderAnalytics();
});
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const key of Object.keys(preferences)) {
    if (!changes[key]) continue;
    changedPreferences.add(key);
    preferences[key] = changes[key].newValue;
  }
  if (changes.theme || changes.showPageTimer) syncPreferences();
  if (!changes.session && !changes.history) return;
  if (changes.session) session = changes.session.newValue;
  if (changes.history) history = changes.history.newValue ?? [];
  render();
  if (changes.session && !session) void fillAccountHandle();
});

const saved = await extensionApi.storage.local.get(["session", "settings", "history", ...Object.keys(preferences)]);
for (const key of Object.keys(preferences)) {
  if (!changedPreferences.has(key)) preferences[key] = saved[key];
}
syncPreferences();
for (const field of ["minRating", "maxRating", "count", "minutes"]) {
  if (saved.settings?.[field] != null) setup.elements[field].value = saved.settings[field];
}
const savedTopics = saved.settings?.excludedTopics ?? [];
renderTopicOptions(savedTopics, new Set(savedTopics));
advancedSettings.open = savedTopics.length > 0;
session = saved.session;
history = saved.history ?? [];
render();
if (!session) void fillAccountHandle();
if (session && !session.finishedAt && !session.syncError && Date.now() >= (session.cutoffAt ?? session.endsAt)) {
  void send("sync");
}
setInterval(() => {
  if (!session?.finishedAt) updateClock();
}, 250);
