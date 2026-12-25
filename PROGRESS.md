# Progress

## Phase 1 — Done
- `package.json`, strict `tsconfig.json` + `tsconfig.ui.json`, `.gitignore`, `flake.nix` + `flake.lock`, `scripts/dev.mjs`, `scripts/copy-static.mjs`.
- NixOS devShell with `nodejs_24` + nixpkgs Electron 45.4.1, `ELECTRON_SKIP_BINARY_DOWNLOAD=1`, `ELECTRON_BIN`.
- Main window with 40px tab bar and isolated `WebContentsView` sessions (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, clipboard-only permissions, external links routed to default browser).

## Phase 2 — Done
- `src/main/store.ts`: single `data.json` (`version: 1`) with safe atomic write (temp file + rename; remove target before rename on Windows).
- Accounts (add, rename, recolor, logout, delete) and multi-tab management (new tab picker, close, drag reorder, back/forward/reload).

## Phase 3 — Done
- Lazy tab restore, per-tab idle suspend timer (`suspendMinutes: number | null`, default `30`, `1` min testing option, `null` off).
- Shortcuts via `before-input-event` on main window and every claude.ai view (`Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+1..9`, `Ctrl+R`).

## Phase 4 — Done
- Sign-in link box (accepts only `https://claude.ai/`, `persistUrl = false`, never saved or logged).
- Native download save dialog (`will-download`), right-click context menu (`cut`/`copy`/`paste`/`selectAll`), same-origin popup routing to new tabs.

## Post-Phase-4 Fixes — Done
- `src/main/tab.ts`: added `did-navigate-in-page` listener (`isMainFrame` + `isAllowedOrigin` + `persistUrl`) so SPA chat navigations persist for Restore & Suspend.
- `src/main/tab-manager.ts`: `attach()` calls `tab.view.webContents.focus()` so consecutive `Ctrl+Tab` presses work without clicking inside the page; `setOverlayOpen(true)` focuses `win.webContents`; `suspendTab()` and `dispose()` capture live URLs (when `persistUrl` is true) before closing views.
- `src/ui/main.ts`: added global `Esc` handler (sub-dialogs return to Accounts; top-level dialogs close overlay), `Enter` submit binding via `bindEnter`, autofocus on dialog inputs/safe default buttons, mouse-wheel horizontal scroll on `#tabs`, and clearer Sign-in link explanation copy.
- `src/ui/index.html` & `src/ui/styles.css`: clear Sign-in link tooltip and styled thin dark scrollbar on `#tabs` (`scrollbar-width: thin` + `::-webkit-scrollbar`).
- `scripts/copy-static.mjs`: CRLF-safe `export {};` stripping across all `dist/ui/*.js` files.

## Phase 5 — Done (config values still needed from user)
- `src/main/search-config.ts`: single config file holding `LIBRARY_SEARCH_URL` and `SEARCH_BOX_SELECTOR` (left empty — never guessed).
- `src/main/search-focus.ts`: single minimal focus script using `JSON.stringify(selector)`, returning only `true | false`.
- `src/main/search-manager.ts`: `WebContentsView` pane grid (max 4 per page, Previous/Next, account checkboxes), sequential focus + `webContents.insertText(query)`, `"Search box not found"` status per pane, navigation-event chat detection opening a new tab of the same account and returning the pane to search.
- `src/ui/search-panel.ts`, `src/ui/index.html`, `src/ui/styles.css`: search bar, checkboxes, pagination, unconfigured notice, dynamic `topOffset` syncing via `ResizeObserver` so panes never cover UI.
- `Ctrl+Shift+F` wired in `shortcuts.ts` and `accounts.ts`.

## Phase 6 — Done
- `src/main/memory-notes.ts`: Electron 45 non-deprecated `safeStorage` async APIs (`isAsyncEncryptionAvailable`, `encryptStringAsync`, `decryptStringAsync`, `getSelectedStorageBackend` warning on Linux `basic_text`/`unknown`), refuses plaintext save if OS encryption unavailable, Arabic & English case-insensitive NFC line matching.
- `src/main/app-lock.ts`: salted `scrypt` password hashing (`node:crypto`) + `timingSafeEqual` verification.
- `src/main/store.ts`: backward-compatible `notes` and `appLock` fields (`version: 1`).
- `src/main/accounts.ts`, `src/main/ipc.ts`, `src/ui/main.ts`, `src/ui/index.html`: lock screen hides/detaches all views, blocks sensitive IPC & shortcuts while locked, wipes decrypted notes from memory on lock, starts locked without creating views if password is set, shows screen-lock-only disclaimer, wires `Ctrl+Shift+L`.

## Phase 7 — Done
- `electron-builder.json` + `package.json` `dist:win` script for Windows portable `.exe` (`fileOptions.files` matching electron-builder v27 schema).
- `flake.nix`: added `packages.default` (`buildNpmPackage` wrapper using nixpkgs Electron; `devShells.default` untouched).
- `README.md`: install, run, search-config, shortcuts, packaging, and security summary for Windows 10 and NixOS.
- Security audit search verified across `src/`:
  - `executeJavaScript`: `src/main/search-manager.ts:309` (focus script returning boolean only).
  - `preload`: `src/main/window.ts:14` (main app UI window only; zero preloads on `claude.ai` views).
  - `cookie`: `src/main/search-focus.ts:4` (comment only; zero runtime reads).
  - `console.`: `src/main/window.ts:35`, `src/ui/main.ts:70` (error fallbacks only; zero sensitive data logged).
  - `fetch(`, `localStorage`, `http://`, `userAgent`: 0 matches.

## Post-Review Hardening (`anti-inbitah` + `clean-code-guard`) — Done
- Fixed overlay handling so modal dialogs (`Accounts`, `Sign-in link`, `Lock`) detach active Search `WebContentsView` panes instead of rendering beneath them; `open-sign-in-link` closes Search cleanly.
- Added `CHAT_URL_PREFIX` guard to `src/main/search-config.ts` so `/login` and `/new` redirects are never mistaken for clicked search results.
- Removed state mutation from `SearchManager.getState()` so clearing all checkboxes stays empty cleanly (`Select at least one account above to search`).
- Added `if (this.locked)` guards after every `await` in `accounts.ts` to eliminate the `Ctrl+Shift+L` async lock race; synced Search pane lifecycle on `add`/`rename`/`recolor`/`logout`/`delete` before `clearStorageData()`.
- Added `decryptFailed` recovery in `getMemoryNote` so unreadable OS-keyring notes open the Notes dialog with a warning and working Clear/Save buttons.
- Added `currentPassword` verification when changing an existing app-lock password (parity with remove).
- Saved live SPA URLs on `win.on('close')` before view destruction (`dispose()` stays on `closed`).
- Fixed `electron-builder.json` (`files` at root for v26+v27 compatibility; `productName: "claude-tabs"` matching dev `userData`), `flake.nix` (`--add-flags $out/share/onesky`), and `.gitignore` (`release/`, `result`).
- Added `pendingQuery` handling for Search panes still loading and re-ran active query on `setPage()`.
- Extracted `src/ui/security-dialogs.ts` out of `src/ui/main.ts` and removed unused `FIXED_TABS`.

## Left / User Action Needed
- Verify `SEARCH_BOX_SELECTOR` in `src/main/search-config.ts` on a logged-in `claude.ai/recents` page (currently pre-filled with `https://claude.ai/recents`, `input[type="search"], input[placeholder*="Search" i], [role="searchbox"]`, and `/chat/`). If a pane reports `"Search box not found"`, replace it using DevTools `Copy outerHTML`.
- On NixOS, run `nix build` once to replace `pkgs.lib.fakeHash` with the real `npmDepsHash`.
- On Windows, run `npm install --no-save electron-builder && npm run dist:win` to produce the portable `.exe`.

## Known problems / Not yet tested in this session
- Full Electron GUI launch could not be run in this session (npm `electron@45.4.1` lazy binary download timed out during check); live desktop tests on Windows 10 and NixOS remain required for real Google/claude.ai sign-in, consecutive `Ctrl+Tab`, mouse-wheel scrolling, SPA restore/suspend, download save dialog, file upload, Search panes, OS `safeStorage` encryption backend, and lock screen.
- `nix build` and `electron-builder --win portable` were not executed here (no Nix on Windows; `electron-builder` not installed).
