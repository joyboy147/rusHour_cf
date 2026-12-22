# rusHour

<img src="extension/icons/rhr-64.png" width="48" height="48" alt="rusHour stopwatch">

**Get faster at solving Codeforces problems.** rusHour is a browser extension that helps you build speed through timed practice and track your pace and accuracy across sessions.

Pick a rating range, a problem count, and a time limit. rusHour selects problems you have yet to solve and keeps the countdown visible while you practice.

## What it tracks

- An editable 60-minute recommendation based on your Codeforces rating and rusHour sessions. For new rusHour users, it also checks recent rated contests, including solves in the first hour and the time to finish A–C. It explains the suggested problem count and rating range and changes one at a time.
- A countdown in the Codeforces problemset sidebar.
- Solves, wrong attempts before the first acceptance, and elapsed time.
- Session pace, calculated as elapsed time divided by problems solved.
- A post-session comparison with your most recent session for the same account, rating range, problem count, and time limit.
- A History chart showing submissions, accepted submissions, and unique solves over time. It shows the share of submissions accepted and how many problems you attempted.
- JSON export and import of completed sessions from **History**.

## Install from a release

When a version is listed on the [Releases page](https://github.com/joyboy147/rusHour_cf/releases), download `rusHour-chrome-<version>.zip` and extract it. In Chrome 120 or later, open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the extracted folder. Keep that folder, because Chrome loads the extension from it.

## Install from source

1. Download or clone this repository.
2. In Chrome 120 or later, open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked** and choose this repository's `extension` folder.
4. Sign in on an open [Codeforces](https://codeforces.com/) tab, then open rusHour. The popup detects your account from the Codeforces page header.
5. Set your rating range, problem count, and time limit. Select **Start practice**, open a problem from the list, and submit your own solution on Codeforces.

Use **Check verdicts** to refresh the results. rusHour also checks periodically while Chrome is open. After editing the extension locally, reload it from `chrome://extensions` and refresh any open Codeforces problemset tabs.

Open **Settings** to switch between light and dark mode or hide the Codeforces sidebar timer. The popup countdown stays available during practice.

For Firefox 140 or later, see the [local Firefox build instructions](CONTRIBUTING.md#build-and-test-browser-packages).

## Data and permissions

rusHour reads your signed-in Codeforces handle from the page header. It uses the [public Codeforces API](https://codeforces.com/apiHelp/methods) to fetch the problem catalog, check submissions, and look up ratings and recent rated contests for that handle. Your Codeforces login happens on Codeforces. You can use rusHour without supplying any API keys.

The extension uses `storage` for local settings and history, `alarms` for verdict checks, and `scripting` to detect the signed-in handle on Codeforces tabs. Its website access is limited to `https://codeforces.com/*`. See the [privacy policy](PRIVACY.md) for details.

Session history lives in the extension's local storage in your browser profile. **History → Export JSON** saves a separate copy with handles, timestamps, and practice stats. Use **History → Import JSON** on the new device or profile to merge the backup into your history. rusHour skips duplicate sessions. Keep exported files private if you do not want to share that information.

## Contribute

Open an issue for a bug or feature proposal. See [CONTRIBUTING.md](CONTRIBUTING.md) for development and reporting instructions.

rusHour is an independent project for practicing on Codeforces.
