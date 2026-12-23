# Working on Covercut

Use a current Chromium browser, Node.js 22 or 24, and Python 3.10 or later. The extension runs directly from source. All automated checks and packaging use standard libraries.

## Source map

| Path | Responsibility |
| --- | --- |
| `extension/manifest.json` | Manifest V3 entry points, commands and permissions |
| `extension/worker.js` and `bridge.js` | Menu events, shortcuts, document targeting and toolbar status |
| `extension/shared.js` and `page.js` | Settings, text ranges, local history and redraw handling |
| `extension/popup.*` | Toolbar controls and interactive sample |
| `extension/studio/` | Canvas drawing, editing, capture and export |
| `tests/` | Offline unit checks and a browser test fixture |
| `tools/package.py` | Reproducible editor and ZIP with explicit file lists |

## Run checks

From the repository root, run these commands. On Windows, `py -3` also works in place of `python3`.

```sh
node --test tests/unit.test.cjs tests/page.test.cjs
python3 tools/package.py
python3 tools/verify.py
python3 -m http.server 8787 --bind 127.0.0.1
```

Open `http://127.0.0.1:8787/tests/browser.html` in Chrome and click **Run tests**. Keep the tab visible until the report finishes. The click supplies the user gesture needed by the media APIs. The tests use fake order data and a generated video stream. Screen sharing and downloads are simulated. No real desktop or microphone is captured. Reload to repeat. Stop the local server with Ctrl+C.

The workflow checks JavaScript syntax, settings, literal matches, permissions, resources, links and mocked browser events. It builds and verifies the ZIP. Run the separate browser suite for the real DOM, PNG and video checks.

## Before releasing

1. Bump the version in `extension/manifest.json`. Run both test suites and review the permission list.
2. Run the packaging script. Open `downloads/Covercut.html`, test its Extension download and compare the unzipped files to the source. Extract `downloads/Covercut.zip` and load its `extension` folder in a clean Chrome profile.
3. Open `http://127.0.0.1:8787/tests/order.html`. Test the native context menu and shortcuts on this plain page. Verify the second order number is covered when repeats are enabled. Try its redraw button, lock the page, test undo, then unlock and clear. Confirm a page refresh resets the session.
4. Open the extension popup on a restricted browser page. Check the warning and the Studio link. Test a real screen-share prompt, cancellation, browser-side stop and audio on/off. Verify the first and last video frames and inspect files after export. Repeat in Edge before claiming compatibility.
5. Review the README, privacy notes and license. Use synthetic data for screenshots or issue reports. Commit the rebuilt `downloads/` folder including its ZIP and checksums. The README points to these files directly. The workflow never publishes a release.

## Distributing the project

Upload the contents of the project root with README.md at the repository root. Keep the downloads and docs folders intact. The optional desktop launchers should be checked on each target system. For macOS and Linux, retain the executable bit where possible. If a launcher is unavailable, the editor works by opening the HTML directly.

The build uses stored ZIP entries, normalized text line endings, a fixed timestamp and only standard libraries. Checksums cover the two public downloads. The standalone file embeds the same extension that is shipped unpacked. Do not edit the generated files by hand.

## Changes

Prefer small, focused pull requests. Include a reproducible case and an expected result for bug fixes. Add regression coverage when behavior changes. For UI changes, show the popup at normal width and test keyboard operation. Document any change to permissions or handling of private text. Keep runtime dependencies local and keep branding outside all export surfaces.
