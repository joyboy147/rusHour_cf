# rusHour privacy policy

rusHour is an independent browser extension for improving Codeforces solving speed through timed practice. This policy describes how the extension handles data.

## What rusHour uses

rusHour reads the public handle shown in the header of your signed-in Codeforces tab. It sends the handle to Codeforces over HTTPS to request public account information, ratings, and submission records. It uses Codeforces' public problem and contest data to select practice problems and recommend a session. Your Codeforces login takes place on Codeforces. rusHour does not read your password or cookies.

## Where data is stored

rusHour keeps settings, your current session, completed practice history, and API caches in your browser's extension storage. History can include your Codeforces handle, practice settings, timestamps, and submission statistics. rusHour has no separate server, analytics, or advertising service. Codeforces receives the API requests and handles them under its own policies.

## Your choices

You can use **History → Export JSON** to save a local copy of your history, and **Import JSON** to restore it in another browser profile. Exported files can contain your handle and practice history. rusHour does not upload those files. Removing the extension clears its local extension data from that browser profile. Exported files remain wherever you saved them.

For privacy questions, contact the maintainer through the [public project repository](https://github.com/joyboy147/rusHour_cf). Keep private account information and backup files out of public issues.
