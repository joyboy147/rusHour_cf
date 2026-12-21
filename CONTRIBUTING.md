# Contributing to rusHour

## Report a bug or suggest a feature

Open an issue and choose the appropriate template. For bugs, include your Chrome version, the extension version, steps to reproduce, and what you expected to happen. For feature requests, describe the practice workflow you want to improve.

Before attaching screenshots, logs, or recordings, redact account handles, emails, local paths, cookies, tokens, and submission details you want to keep private. Use synthetic data in shared fixtures. History exports contain account and practice data, so prepare a small anonymized example if a report needs session data.

## Develop locally

Load the `extension` directory as an unpacked extension using the [README instructions](README.md#install-from-source). Source changes run directly in Chrome. There is no package installation or build step.

Use Node.js and Python 3 for quick syntax and manifest checks from the repository root.

```sh
for file in extension/*.js; do
  node --input-type=module --check < "$file" || exit 1
done
python3 -m json.tool extension/manifest.json > /dev/null
git diff --check
```

After reloading, test the affected flow in Chrome. For session changes, try one small practice session and check the countdown, verdict updates, and results. For History changes, check empty history, a completed session, and an older entry without a submission timeline. For UI changes, check the popup at its normal size.

## Build and test browser packages

Run `python3 tools/package-extension.py` from the repository root to create the Chrome and Firefox ZIP files in `dist/`. The Chrome package uses an extension service worker. The Firefox package uses an event page with the same background code.

To test on Firefox 140 or later, extract the Firefox ZIP, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, and choose the extracted `manifest.json`. For Chrome, load the source directory or the extracted Chrome ZIP as an unpacked extension.

## Automated packaging and releases

The **Package extension** workflow runs the syntax checks, tests, and packaging script on pull requests and pushes to `main`. Download the ZIP files from the run's **Artifacts** section.

To publish a release, a maintainer pushes a tag from `main`, such as `v0.1.1`. The workflow writes that version into the packaged manifest and creates a GitHub Release with both ZIP files attached. The `version` in the repository's `extension/manifest.json` stays unchanged.

## Open a pull request

1. Fork the repository and create a branch for one focused change.
2. Describe the problem and the proposed behavior. Link the issue if there is one.
3. List the checks you ran. Include an anonymized screenshot for a visible change when it helps explain the result.