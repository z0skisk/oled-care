# Privacy Policy — OLED care

**Last updated:** December 2026

OLED care is an open-source browser extension that runs 100% locally on your device.

## Data Collection

**OLED care does not collect, store remotely, transmit, or sell any personal data.**

- No analytics or telemetry.
- No browsing history logging.
- No accounts, cookies, or third-party trackers.
- No remote servers or external API calls are made with your browsing data.

## Local Storage

All preferences — including per-site modes, color/tone settings, schedule hours, element rules, cover box positions, and language choice — are saved exclusively in your browser's local extension storage (`chrome.storage.local`).

If you use the optional **Export / Import** backup feature, settings are exported to a JSON file directly on your computer and never uploaded anywhere.

## Permissions Explained

- **`storage`**: Saves your settings, per-site overrides, element rules, and cover boxes locally in your browser.
- **`alarms`**: Wakes the background worker at your configured Schedule start and end times without continuous polling.
- **Website access (`<all_urls>`)**: Required to read and restyle page CSS into true-black (`#000000`) OLED mode locally inside your browser. Page content is never sent off your device.

## Source Code & Contact

OLED care is open source under the MIT License: https://github.com/z0skisk/oled-care

If you have privacy questions or issues, please open an issue on the GitHub repository.
