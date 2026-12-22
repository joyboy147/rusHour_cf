import { finishReason } from "./history.js";
import { sameExcludedTopics } from "./session.js";

const minutes = 60;
const ratingStep = 100;

function sameLoad(a, b) {
  return sameExcludedTopics(a, b) && ["minRating", "maxRating", "count", "minutes"].every(field => a[field] === b[field]);
}

function cleanFinish(item) {
  const elapsed = item.finishedAt - item.startedAt;
  if (item.solved !== item.settings.count || elapsed > 45 * 60000 || item.wrong > item.solved / 2) return false;
  if (!item.attempts?.length) return true;
  const accepted = item.attempts.filter(([, verdict]) => verdict > 0).length;
  return accepted / item.attempts.length >= 0.65;
}

function shiftRange(settings, delta) {
  if (settings.minRating + delta < 800 || settings.maxRating + delta > 3500) return null;
  return { ...settings, minRating: settings.minRating + delta, maxRating: settings.maxRating + delta };
}

export function practiceHistory(handle, history) {
  const account = handle.toLowerCase();
  return history.filter(item =>
    item.settings.handle.toLowerCase() === account && item.finishedAt && finishReason(item) !== "early"
  ).sort((a, b) => b.startedAt - a.startedAt);
}

export function recommendSession(handle, rating, history) {
  const usable = practiceHistory(handle, history);
  const latest = usable[0];
  if (!latest) {
    const rated = Number.isInteger(rating) && rating > 0;
    const minRating = rated ? Math.min(3400, Math.max(800, Math.floor(rating / ratingStep) * ratingStep - 400)) : 800;
    return {
      settings: { minRating, maxRating: minRating + 100, count: 4, minutes },
      reason: rated
        ? `Your Codeforces rating is ${rating}. Start below it with four problems to establish your pace.`
        : "A Codeforces rating is unavailable. Start with four problems at 800–900 to establish your pace."
    };
  }

  const { minRating, maxRating, count } = latest.settings;
  const settings = { minRating, maxRating, count, minutes };
  if (latest.settings.minutes !== minutes) {
    return { settings, reason: `Your last completed session used this range and count in ${latest.settings.minutes} minutes. Keep both for your next 60-minute session.` };
  }

  const currentLoad = { ...settings, excludedTopics: latest.settings.excludedTopics };
  const comparable = usable.filter(item => sameLoad(item.settings, currentLoad)).slice(0, 2);
  const strong = comparable.length === 2 && comparable.every(cleanFinish);
  if (strong) {
    const provedLowerCount = usable.some(item => item.settings.minutes === minutes &&
      sameExcludedTopics(item.settings, latest.settings) && item.settings.minRating === minRating && item.settings.maxRating === maxRating &&
      item.settings.count < count && cleanFinish(item));
    const roomForDifficulty = shiftRange(settings, ratingStep);
    if (roomForDifficulty && (provedLowerCount || count === 30 || rating - maxRating >= 500)) {
      return {
        settings: roomForDifficulty,
        reason: "You finished your last two matching sessions within 45 minutes with few wrong attempts. Raise the rating range by 100 and keep the count."
      };
    }
    if (count < 30) {
      return {
        settings: { ...settings, count: count + 1 },
        reason: "You finished your last two matching sessions within 45 minutes with few wrong attempts. Add one problem at the same ratings."
      };
    }
  }

  if (comparable.length === 2 && comparable.every(item => item.solved / count < 2 / 3)) {
    const easier = shiftRange(settings, -ratingStep);
    const reduceDifficulty = easier && (count <= 2 || (Number.isInteger(rating) && minRating - rating >= 400));
    if (reduceDifficulty) {
      return { settings: easier, reason: "You solved fewer than two-thirds in both matching sessions. Lower the rating range by 100 and keep the count." };
    }
    if (count > 1) {
      return { settings: { ...settings, count: count - 1 }, reason: "You solved fewer than two-thirds in both matching sessions. Try one fewer problem at the same ratings." };
    }
  }

  return {
    settings,
    reason: `You solved ${latest.solved} of ${count} in your last 60-minute session. Repeat this setup to build a steadier pace.`
  };
}
