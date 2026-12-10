import { findAccountHandle } from "./handle.js";

const setup = document.querySelector("#setup");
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

let session;
let busy = false;
let message = "";
let handle = null;
let checkingAccount = true;

async function fillAccountHandle() {
  handle = null;
  checkingAccount = true;
  render();
  try {
    handle = await findAccountHandle();
  } catch {
    handle = null;
  } finally {
    checkingAccount = false;
    render();
  }
}

function duration(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function updateClock() {
  if (!session) return;
  const deadline = session.cutoffAt ?? session.endsAt;
  const complete = Boolean(session.finishedAt);
  const solved = session.results.filter(result => result.acceptedAt !== null).length;
  const now = Date.now();
  const closing = !complete && (now >= deadline || solved === session.problems.length);
  const elapsed = complete ? session.finishedAt - session.startedAt : 0;
  const heading = complete ? "Session pace" : closing ? "Finalizing results" : "Time remaining";
  const value = complete ? (solved ? duration(elapsed / solved) : "—") :
    closing ? "Checking verdicts" : duration(deadline - now);
  if (title.textContent !== heading) title.textContent = heading;
  if (clock.textContent !== value) clock.textContent = value;
  clock.classList.toggle("compact", closing);
  if (complete) clock.removeAttribute("role");
  else clock.setAttribute("role", "timer");
  clockDetail.hidden = !complete;
  if (complete) {
    clockDetail.textContent = solved ? `per solve · ${duration(elapsed)} elapsed` :
      `No problems solved · ${duration(elapsed)} elapsed`;
  }
  stop.hidden = closing || complete;
  actions.classList.toggle("single", closing);
}

function render() {
  setup.hidden = Boolean(session);
  sessionPanel.hidden = !session;
  start.disabled = busy || !handle;
  account.textContent = checkingAccount ? "Checking for a signed-in tab…" :
    handle ? `Signed in as ${handle}` : "Sign in, then reopen rusHour.";
  signIn.hidden = checkingAccount || Boolean(handle);
  start.textContent = busy ? "Loading Codeforces…" : "Start practice";
  for (const button of [sync, stop, reset]) button.disabled = busy;
  status.textContent = message || session?.syncError ||
    (session?.pending ? "Codeforces is still judging one or more submissions." : "");
  status.hidden = !status.textContent;
  if (!session) return;

  updateClock();
  const completed = Boolean(session.finishedAt);
  const solved = session.results.filter(result => result.acceptedAt !== null).length;
  const wrong = session.results.reduce((total, result) => total + result.wrong, 0);
  solves.textContent = `${solved}/${session.problems.length}`;
  wrongAttempts.textContent = wrong;
  progress.max = session.problems.length;
  progress.value = solved;
  progress.hidden = completed;
  actions.hidden = completed;
  reset.hidden = !completed;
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
      verdict.textContent = `AC at ${duration(result.acceptedAt - session.startedAt)}`;
    } else {
      verdict.textContent = completed ? "Unsolved" : "Open";
    }
    description.append(link, rating);
    details.append(verdict);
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
    const response = await chrome.runtime.sendMessage({ type, settings, sessionStart: session?.startedAt });
    if (!response?.ok) message = response?.error || "The extension couldn’t complete that action.";
  } catch {
    message = "Couldn’t reach the extension. Try reopening the popup.";
  } finally {
    busy = false;
    render();
  }
}

setup.addEventListener("submit", event => {
  event.preventDefault();
  if (!handle || session || busy) return;
  const settings = { ...Object.fromEntries(new FormData(setup)), handle };
  for (const field of ["minRating", "maxRating", "count", "minutes"]) {
    settings[field] = Number(settings[field]);
  }
  void send("start", settings);
});
sync.addEventListener("click", () => send("sync"));
stop.addEventListener("click", () => send("stop"));
reset.addEventListener("click", () => send("reset"));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.session) return;
  session = changes.session.newValue;
  render();
  if (!session) void fillAccountHandle();
});

const saved = await chrome.storage.local.get(["session", "settings"]);
for (const field of ["minRating", "maxRating", "count", "minutes"]) {
  if (saved.settings?.[field] != null) setup.elements[field].value = saved.settings[field];
}
session = saved.session;
render();
if (!session) void fillAccountHandle();
if (session && !session.finishedAt && !session.syncError && Date.now() >= (session.cutoffAt ?? session.endsAt)) {
  void send("sync");
}
setInterval(() => {
  if (!session?.finishedAt) updateClock();
}, 250);
