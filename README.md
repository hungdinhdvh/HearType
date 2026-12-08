<div align="center">

<img src="./docs/assets/banner.png" alt="HearType — Practice English Dictation Sentence by Sentence on YouTube" width="100%" />

<br />

**English** · [Tiếng Việt](./README.vi.md)

[![Latest Release](https://img.shields.io/github/v/release/hungdinhdvh/HearType?label=Download%20ZIP&color=065FD4)](https://github.com/hungdinhdvh/HearType/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/hungdinhdvh/HearType/ci.yml?branch=main&label=Tests)](https://github.com/hungdinhdvh/HearType/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-3EA6FF)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

</div>

---

**HearType** is a free, open-source Chrome extension that turns any YouTube video with English subtitles into an interactive, sentence-by-sentence dictation workspace — directly on the YouTube page.

Click **✎ Dictation** under a video: HearType splits captions into clean sentences, plays one sentence at a time, grades every word you type, lets you look up definitions with real UK/US pronunciation, and saves your progress locally per video.

## ✨ Key Features

- **Smart Sentence Segmentation** — Works seamlessly with both **human-made subtitles** and **YouTube auto-generated captions**. Long clauses and multi-speaker dialogues are automatically split into natural practice segments, and you can merge or split sentences anytime via the `⋯` menu.
- **Focused Word-by-Word Grading** — Correct words turn green; only your **first mistake** is revealed in red while upcoming words stay masked (`***`) so you can keep listening without spoiling the rest of the sentence. Includes **1-letter hints** and **click-to-skip** on tough words.
- **Built-In Wiktionary Dictionary & Real UK/US Audio** — Once a sentence is completed or revealed, click any word for an instant dictionary popup with IPA transcriptions, parts of speech, root-word resolution (e.g., *walked → walk*), idioms, and **real human UK/US pronunciation** from Wikimedia Commons (with automatic offline fallback to natural system voices).
- **On-Device Sentence Translation** — Optional Vietnamese UI & sentence translation powered by Chrome's built-in on-device Translator API — subtitles never leave your computer.
- **Feels Native to YouTube** — Adapts to **Side Panel** or **Below Video** layout (`⇄`), Theater Mode, and YouTube's Light/Dark themes. Remembers your preferred dictation speed (`0.25×`–`2×`) while automatically restoring your normal YouTube speed and CC state when you stop practicing.
- **100% Local & Private** — Zero accounts, zero tracking, zero external backend servers. Requests only a single Chrome permission (`storage`).

---

## 🚀 Quick Install (No Coding Required — 30 Seconds)

You do **not** need Node.js or any coding tools to use HearType:

1. Go to **[Releases](https://github.com/hungdinhdvh/HearType/releases/latest)** and download **`heartype-x.y.z-chrome.zip`** under **Assets** *(do not click "Source code")*.
2. **Unzip** the downloaded `.zip` file into a permanent folder on your computer *(keep this folder in place while using the extension)*.
3. Open Chrome (or Brave / Edge / Arc), navigate to `chrome://extensions`, and turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** (top-left) and select the unzipped folder (the folder containing `manifest.json`).
5. Open any YouTube video with English captions and click **✎ Dictation** right next to the Like button!

> 💡 **Tip:** Pin **HearType** to your Chrome toolbar to view all videos you've practiced, check completion & first-try accuracy stats, jump straight back into a session, or switch the interface language (**Auto / English / Tiếng Việt**).

---

## ⌨️ Keyboard Shortcuts

All shortcuts work hands-free while typing in the dictation box — without triggering YouTube's single-key player hotkeys (`k`, `j`, `l`, `f`, `m`, `Space`) and without interfering when you type in YouTube's search bar or comments.

| Action | Windows / Linux | macOS |
| :--- | :--- | :--- |
| **Check answer** / **Next sentence** (when complete) | `Enter` | `Enter` |
| **Replay current sentence** from the start | `Ctrl` *(tap & release)* or `Alt + R` | `⌃` *(tap & release)* or `⌥ + R` |
| **Play / Pause** current sentence | `Alt + K` | `⌥ + K` |
| **Seek backward / forward 2s** within sentence | `Alt + J` / `Alt + L` | `⌥ + J` / `⌥ + L` |
| **Previous / Next sentence** | `Alt + ,` / `Alt + .` | `⌥ + ,` / `⌥ + .` |
| **Hint 1 letter** | `Alt + H` | `⌥ + H` |
| **Show full answer** | `Alt + S` | `⌥ + S` |
| **Slower / Faster playback speed** | `Alt + [` / `Alt + ]` | `⌥ + [` / `⌥ + ]` |

---

## 🔒 Privacy & Permissions

HearType is designed to be verifiable and privacy-first:

- **Single Permission (`storage`):** Saves your per-video sentence progress, accuracy statistics, layout/speed preferences, and local dictionary cache strictly inside your browser.
- **No Subtitle Upload:** Video captions are captured directly in the page and translated (when enabled) using Chrome's local on-device translation model.
- **On-Demand Dictionary Only:** Network requests are made **only** when you click a specific word to look up its entry on `wiktionary.org` or play its audio file from `upload.wikimedia.org`.

---

## 🛠️ Build from Source (For Developers)

Requires **Node.js 20+** and **npm**.

```bash
# 1. Clone the repository
git clone https://github.com/hungdinhdvh/HearType.git
cd HearType

# 2. Install dependencies
npm install

# 3. Build production extension to .output/chrome-mv3
npm run build
```

| Command | Description |
| :--- | :--- |
| `npm run dev` | Launch Chrome with hot-reload during development |
| `npm run build` | Build production MV3 bundle into `.output/chrome-mv3` |
| `npm run zip` | Build and package `.output/heartype-<version>-chrome.zip` |
| `npm test` | Run the full Vitest unit & UI test suite |
| `npm run typecheck` | Run TypeScript strict type-checking |

See **[CONTRIBUTING.md](./CONTRIBUTING.md)** for caption fixture updating instructions and the manual QA checklist.

---

## ❓ Frequently Asked Questions (FAQ)

### How to practice English dictation with any YouTube video?
Install **HearType**, open any YouTube video that has English captions (TED Talks, BBC Learning English, podcasts, vlogs, or IELTS/TOEIC listening videos), and click **✎ Dictation** right below the player. HearType automatically splits captions into individual sentences, replays the current sentence whenever you tap `Ctrl` (or `Alt + R` / `⌥ + R`), and grades your typing word by word.

### Does HearType work with YouTube auto-generated subtitles (auto-captions)?
Yes. When a video only provides auto-generated English captions (ASR), HearType reconstructs natural sentence boundaries using speech timing, pauses, and speaker turns, and labels the session with an *Auto-generated captions* indicator so you know minor ASR transcription differences may occur.

### Is there a free open-source alternative to DailyDictation for custom YouTube videos?
Yes. HearType brings the classic sentence-by-sentence dictation workflow — word-level grading, masked upcoming words (`***`), 1-letter hints, instant replay hotkeys, and dictionary lookup — directly onto **any YouTube video you choose**, 100% free, ad-free, and open-source.

### Can I use HearType on Brave, Microsoft Edge, or Arc Browser?
Yes. HearType is built on standard Chromium Manifest V3 and works on **Google Chrome, Brave, Microsoft Edge, Arc, Vivaldi, and Opera** via `chrome://extensions` (or `edge://extensions` / `brave://extensions`) → **Load unpacked**. *(Note: on-device sentence translation uses Chrome's built-in Translator API where supported).*

### How do I look up English vocabulary, IPA, and UK/US pronunciation while practicing?
Once you finish typing a sentence (or press `Alt + S` / `⌥ + S` to show the answer), every word becomes clickable. Click any word to open an inline Wiktionary dictionary popup with definitions, parts of speech, idioms, root-word lookup (e.g., *walked → walk*), IPA transcriptions, and real human **UK & US pronunciation audio**.

### Is my YouTube watch history or typing data sent to any server?
No. HearType has no backend server, no analytics, and no user accounts. All sentence progress, accuracy statistics, and cached dictionary lookups stay strictly inside your browser via `chrome.storage.local`.

---

## 📄 License

Released under the **[MIT License](./LICENSE)**. Dictionary definitions and pronunciation audio accessed through the word lookup popup come from Wiktionary & Wikimedia Commons under their respective Creative Commons licenses.
