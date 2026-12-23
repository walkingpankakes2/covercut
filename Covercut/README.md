# Covercut

Hide private details on webpages, screenshots, videos and screen recordings. Free, open source and local. No account or watermark.

[![Download Covercut for Windows, macOS and Linux](docs/download.svg)](./downloads/Covercut.zip?raw=1)

**[Download the complete ZIP](./downloads/Covercut.zip?raw=1)** · [Single-file Studio](./downloads/Covercut.html?raw=1) · [SHA-256 checksums](downloads/SHA256SUMS.txt)

**Extract the ZIP and open `Covercut.html` in desktop Chrome or Edge.** If GitHub opens a file preview, click **Download raw file**. The download is in this repository. No build or separate GitHub release is required.

## Start here

| Your device | Open Studio | Optional app window |
| --- | --- | --- |
| Windows | Right-click the ZIP, choose **Extract All**, then open `Covercut.html` | `desktop/Open-Windows.cmd` |
| Mac, Apple silicon or Intel | Double-click the ZIP, then use **Open With → Google Chrome** on `Covercut.html` | `desktop/Open-macOS.command` |
| Linux | Extract the ZIP and open `Covercut.html` in Chrome, Chromium or Edge | `sh desktop/Open-Linux.sh` |

Studio uses the installed browser. The optional launchers simply open a local browser window. If a launcher is blocked, open the HTML file directly. No administrator access is needed. Screen sharing, audio, clipboard and video codec support vary by system and browser. Keep the editor visible when recording or exporting video.

## Hide words on a live webpage

1. Keep the extracted **extension** folder somewhere permanent. If you have only Studio, click **Extension → Download extension ZIP** and extract it first.
2. Open `chrome://extensions` or `edge://extensions`. Enable **Developer mode**, click **Load unpacked** and select the folder containing `manifest.json`.
3. Pin Covercut. Highlight words on a regular web page and right-click to cover them. Choose Blur, Block or Sticker in the toolbar popup. **Cover repeats** includes other copies of the selection.
4. For many details at once, open **Find & cover private details**. Choose emails, phone numbers, IPv4 addresses or long numbers. Add up to 12 literal phrases, one per line. **Count matches** gives a preview. **Cover matches** applies them together and watches for new matching text.

Try the included `extension/popup.html` on a fictional receipt without installing anything. The practice menu is simulated.

**Check every match before recording.** Text matching can miss details or cover unrelated words. Fields, images, tooltips, the address bar and parts of complex pages can remain visible. Review again after the page changes. Lock prevents accidental edits. Reload clears page covers. The page itself keeps its original data.

## Edit in Studio

| Task | How to do it |
| --- | --- |
| Screenshot | Paste, drop or open your file. Drag a box or choose **Add cover**. Copy the finished PNG or export it at the original size. |
| Sensitive information | Use **Block** or **Sticker**. Choose **Make all solid** to convert blur and pixelation to opaque blocks. |
| Repeated layouts | Save the box positions under **Layouts & batch**. Load them onto another file of identical dimensions. Imported boxes appear as solid blocks. |
| Batch images | Choose up to 20 matching screenshots and approve each preview. Download one ZIP of PNG files. |
| Moving video detail | Open a clip, pause and select a cover. Choose **Mark position**, seek ahead, then move or resize it. Add points wherever the path changes. |
| Silent export | Turn off **Include original audio in export**. Video export runs in real time. |
| Screen recording | Choose **Record screen**, select a window or tab, add a cover and click **Start recording**. Shared audio is off by default. End with **Stop & save**. |

Moving covers interpolate in straight lines and hold at the endpoints. Live screen covers stay fixed. Review the entire recording, especially cuts, scrolling and fast motion. **Blur and pixelation retain image detail.** Audio receives no masking. Always check the downloaded file before sharing.

## Keyboard controls

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Cover selected webpage text | Alt + Shift + X | Option + Shift + X |
| Undo a webpage cover | Alt + Shift + Z | Option + Shift + Z |
| Add or duplicate a Studio cover | N or D | N or D |
| Move a cover | Arrows | Arrows |
| Resize a cover | Alt + arrows | Option + arrows |
| Undo or redo in Studio | Ctrl + Z or Ctrl + Shift + Z | ⌘ + Z or ⌘ + Shift + Z |
| Remove or deselect | Delete or Esc | Delete or Esc |

Hold Shift to move or resize by ten pixels. You can also type exact coordinates. Extension shortcuts are configurable in the browser's extension shortcut settings.

## Project

[Privacy and limits](PRIVACY.md) · [Contributing and tests](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

[NexDecode](https://nexdecode.app/) · [Instagram @nexdecodeapp](https://www.instagram.com/nexdecodeapp/)
