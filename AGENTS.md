# Repository guide for coding agents

## Project layout

- `extension/manifest.json` defines the Chrome Manifest V3 extension and its permissions.
- `extension/background.js` owns Codeforces API calls, session persistence, and verdict polling.
- `extension/session.js` selects and scores practice problems.
- `extension/popup.html`, `popup.css`, and `popup.js` implement setup, results, and History.
- `extension/handle.js` reads the signed-in account from Codeforces tabs.
- `extension/timer.js` displays the in-page countdown during practice.
- `extension/history.js` and `chart.js` handle session summaries, comparisons, and submission charts.

## Working rules

- Keep the extension loadable directly from `extension/` and preserve the existing sign-in, timer, and verdict flows unless the task calls for a change.
- Read and write session data through `chrome.storage.local`. Account for existing history records when changing the stored format.
- Keep Codeforces requests in the background worker so they share rate limiting. Use synthetic handles and submissions in test fixtures.
- Keep credentials, Chrome profiles, account handles from real tests, and History exports out of commits and public artifacts.
- Use the checks in [CONTRIBUTING.md](CONTRIBUTING.md#develop-locally). For browser checks, distinguish live Codeforces verification from tests using sample data.
