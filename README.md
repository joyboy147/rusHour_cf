# rusHour

![rusHour stopwatch and wordmark on warm textured paper with a teal and orange timing dial](docs/images/rushour-banner.jpg)

**Get faster at solving Codeforces problems.** rusHour turns the Codeforces problemset into timed practice sessions and helps you track your pace and accuracy across sessions.

[Download](https://github.com/joyboy147/rusHour_cf/releases) · [Installation](#installation) · [How it works](#how-it-works) · [Privacy](PRIVACY.md)

## Preview

![The rusHour popup showing an editable practice recommendation, an active countdown, and a session history chart](docs/images/rushour-preview.png)

*Screenshots from the extension using sample session data.*

## How it works

1. **Set your target.** Choose a rating range, problem count, and time limit, or apply an editable 60-minute recommendation. Recommendations use your Codeforces rating and rusHour history, with recent rated contests as an additional signal when practice history is limited.
2. **Practice on Codeforces.** rusHour picks unsolved problems in your range and shows a countdown in the popup and Codeforces sidebar. Under **Advanced settings → Exclude topics**, you can skip concepts you haven’t learned yet. Topic tags stay out of the session’s problem list.
3. **Review your progress.** See solves, wrong attempts, elapsed time, and average pace per solve. After a session, rusHour can compare your results with a previous session with matching settings. History charts show submissions, acceptances, and unique solves over time.

**Settings** lets you switch between light and dark mode and toggle the sidebar timer. **History** supports JSON export and import for moving between browser profiles or devices.

## Installation

| Browser | Requirement | Load the extension |
| --- | --- | --- |
| Chrome | 120 or later | Extract the Chrome ZIP, open `chrome://extensions`, enable **Developer mode**, and use **Load unpacked** to select the extracted folder. |
| Firefox | 140 or later | Extract the Firefox ZIP, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, and choose the extracted `manifest.json`. A temporary add-on is removed when Firefox restarts. |

Download the ZIP for your browser from [GitHub Releases](https://github.com/joyboy147/rusHour_cf/releases). To run from source, load the repository’s `extension/` folder in Chrome or follow the [build instructions](CONTRIBUTING.md#build-and-test-browser-packages) for Firefox.

Keep a signed-in [Codeforces](https://codeforces.com/) tab open and launch rusHour. Choose a session, select **Start practice**, and submit your solutions on Codeforces. rusHour checks verdicts while Chrome or Firefox is open. **Check verdicts** refreshes them on demand.

## Data and permissions

rusHour reads your public handle from the signed-in Codeforces tab and uses the [public Codeforces API](https://codeforces.com/apiHelp/methods) to look up ratings, contests, problems, and submissions. It requires no API key.

Session history and settings are stored locally in your browser profile. Exported history can contain your handle, timestamps, and practice statistics. See the [privacy policy](PRIVACY.md) for storage and permission details.

## Contributing

Open a [GitHub issue](https://github.com/joyboy147/rusHour_cf/issues) to report a bug or suggest a feature. See the [contribution guide](CONTRIBUTING.md) for development and testing instructions.

rusHour is an independent project for practicing on Codeforces.

## License

rusHour is licensed under the [MIT License](LICENSE).
