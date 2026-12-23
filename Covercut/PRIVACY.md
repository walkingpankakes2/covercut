# How Covercut handles data

Covercut changes the view on your device. The underlying site still has its original data. Use it to prepare what a recording shows. A local page edit cannot remove information from the site, sanitize a document for distribution or hide data from scripts already on the page.

## Page covers

- Opening the popup or invoking a command loads the masking code in the active document. The popup receives status and counts. Chrome can include the selected text in a context-menu event. The worker passes that value to the same document for a selection check and never writes it to storage.
- Selected text nodes are split at the selection boundaries. The selected fragments are replaced by spans. Their originals stay in the document's isolated JavaScript memory so undo can restore them. The substitute blur is drawn from a pattern. Mask widths can disclose approximate text length.
- Each document has separate history. Undo retains text for redo. Clearing covers discards the history. Refreshing or closing a document ends its session. A browser can keep a suspended document in its back/forward cache. Recheck when navigating.
- A mutation observer watches the document while covers are active. It tries to repair replaced content using the original phrase and local element position. The optional repeat mode searches the document and changed sections, using case-sensitive literal substring matches with normalized whitespace. A short or common term could match unrelated words.
- The extension limits a selection to 4,096 UTF-16 code units, a document to 100 active operations and a repeat operation to 100 matches. Repeat mode requires at least three code units. Scans are bounded by document size and rate. A warning means you should review the result. Complex rendering, partial replacement, cross-origin frames, shadow roots, virtualized lists, browser pages and reloads can leave gaps. An edit lock only blocks Covercut's own commands.
- The page may react to changes in its markup, redraw text, or expose values elsewhere. Review hover text, screen-reader output, the address bar, browser suggestions, titles and status bars. Keep original files and private details out of public bug reports.

## Find and cover

Scanning runs locally on the active document. It checks ordinary page text for the selected patterns. Phone and long-number patterns can overlap. They are formatting heuristics and do not validate identities or accounts. Custom lines use case-insensitive substring matching with normalized whitespace. The popup sends them to the tab when you count or apply. The result contains totals and status messages. Custom words stay out of preference storage and the badge. Applied scans and their undo history can retain those terms in the tab until cleared or reloaded. A scan is limited to 100 matches. New matching text is covered only after a successful application. The original webpage and other software may still expose what you type or select.

## Studio

Studio reads files you choose, drop or paste. Screen capture starts with the browser's sharing picker. A preview is shown before recording. Shared audio is included only if available and enabled. Imported video audio is included by default. Switch it off to export silently. Audio receives no masking.

The recorder captures only the rendered output canvas and any selected audio tracks. Live covers are fixed rectangles. Imported video can use manually placed positions, interpolated in straight lines. This cannot track objects automatically. If the source moves underneath one, the details can become visible elsewhere. Exports are buffered in memory. Long, high-resolution clips can exhaust browser resources. Recording stops at about 512 MiB of encoded chunks and may produce a partial file. Studio uses generic download names. Downloaded files remain on your device until you remove them.

Copy PNG writes the composited image to the system clipboard when allowed. Clipboard history and sync are controlled by your system. Layout files store dimensions and rectangle coordinates. Batch exports use generic filenames, keep visible sticker labels and replace soft effects with opaque blocks. Check every image for changed locations. A batch is limited to 20 images, 40 MB per file and 60 megapixels in total.

The downloadable HTML includes the optional extension ZIP as embedded data. Clicking the extension download link saves that data without contacting a server. Optional desktop launchers open the local HTML in an installed browser.

## Extension permissions

| Permission | Purpose |
| --- | --- |
| `activeTab` | Temporary access when you invoke Covercut |
| `scripting` | Run the bundled page editor in the chosen document |
| `contextMenus` | Register selection and undo actions |
| `storage` | Keep the style, preset index and repeat preference in local extension storage |

Covercut has no persistent host permissions. The package contains its own code, fonts use the local system, and the extension requests no browsing history, cookie or clipboard-reading permission. Page contents, filenames and recordings are never sent to a service by Covercut. Ordinary external links open in a separate tab with the referrer suppressed. Visiting a linked site is subject to that site's privacy practices.
