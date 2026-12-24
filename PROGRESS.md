# Progress

## Phase 1 — Done
- `package.json` (`main`: `dist/main/index.js`, dev/build/typecheck scripts), strict `tsconfig.json` + `tsconfig.ui.json`, `.gitignore`, `flake.nix` + `flake.lock`, `scripts/dev.mjs`, `scripts/copy-static.mjs`.
- NixOS devShell: `nodejs_24` + nixpkgs Electron 45.4.1, `ELECTRON_SKIP_BINARY_DOWNLOAD=1`, `ELECTRON_BIN` pointing to nixpkgs Electron. npm `electron` pinned to 45.4.1 (same major).
- Folders `src/main`, `src/preload`, `src/ui`. Plain HTML/CSS/TS app UI; UI compiled as plain `<script defer>` with `import type` only for shared types; sandboxed preload uses `import type` only for `./api`.
- One window with 40px tab bar and two fixed tabs (`persist:account-1`, `persist:account-2`), each loading `https://claude.ai` via `WebContentsView`. Click tab to switch; live Electron-reported titles pushed via `onTabsUpdated`.
- Views sized with `win.getContentBounds()` below the 40px tab bar; only active view attached to `win.contentView`; bounds updated on resize/show.
- Security: claude.ai views `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no preload/scripts; main window same flags; `will-navigate` + `will-redirect` main-frame URL checks (only `https://claude.ai` allowed, external http(s) opened in default browser, others blocked); `setWindowOpenHandler` denies popups; clipboard-only permissions for claude.ai; typed preload API with sender/argument checks.
- Typecheck and build pass.

## Phase 2 — Done
- `src/main/store.ts`: single `data.json` in `app.getPath('userData')` with `version: 1`, accounts and saved tabs. Safe write (temp file + rename; remove target before rename on Windows). First run seeds `account-1` / `account-2` with `persist:account-1` / `persist:account-2`, preserving Phase 1 sessions. Only account metadata and Electron-reported tab URL stored.
- `src/main/accounts.ts`: add, rename, recolor, log out, delete accounts. Logout closes that account's tabs, calls `clearStorageData()` on its partition only, opens a fresh `https://claude.ai` tab. Delete confirms, removes account, closes its tabs, clears its storage; last account cannot be deleted.
- `src/main/tab-manager.ts`, `src/main/tab.ts`, `src/main/view.ts`: multiple tabs per account, new tab account picker, close, HTML drag-to-reorder, select, back/forward/reload with navigation state. Startup restores saved tabs (account + origin-checked URL). Lazy load / suspend remain Phase 3.
- `src/main/ipc.ts`, `src/preload/api.ts`, `src/preload/index.ts`: typed `getState` + `onStateUpdated` push and command API; every channel checks `event.sender === win.webContents` and validates name/color/id/index/boolean.
- `src/ui/*`: tab bar with color/account/title/close, nav controls, account and new-tab dialogs. Opening a dialog calls `setOverlayOpen(true)` so the active `WebContentsView` is detached; reattached on close. Build cleans `dist`, compiles UI as plain script (strips type-only `export {}`).
- Typecheck, build, and headless smoke tests of store and URL rules pass.

## Phase 3 — Done
- `src/main/store.ts`: `suspendMinutes: number | null` persisted in `data.json` (`version: 1`), default `30`, `null` = off, validated on load/backward-compatible with existing files.
- `src/main/tab.ts`, `src/main/tab-manager.ts`: saved tabs restore as metadata only (`Tab.view: WebContentsView | null`); view created on first view and loaded with the saved URL. Idle inactive tabs unload via per-tab `setTimeout` (no polling), keeping Electron-reported title/URL so clicking reloads that URL. Active tab never unloaded; timers cleared on activation and rescheduled when the interval changes. `TabInfo.loaded` marks suspended tabs in the tab bar.
- `src/main/shortcuts.ts`: `shortcutFromInput` + `attachShortcuts` using `webContents.on('before-input-event')` on both the app window and every claude.ai view, with `event.preventDefault()` on match so shortcuts work while typing inside claude.ai. Phase 3 bindings: `Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Ctrl+1..9`, `Ctrl+R`. `Ctrl+Shift+F` and `Ctrl+Shift+L` left unbound for later phases.
- `src/main/accounts.ts`, `src/main/ipc.ts`, `src/main/window.ts`: shortcut dispatch, `set-suspend-minutes` IPC with sender/argument checks, `open-dialog` push channel (`Ctrl+T` detaches the active view then opens the account picker).
- `src/preload/api.ts`, `src/preload/index.ts`, `src/ui/*`: `suspendMinutes` in `AppState`, `onOpenDialog`, suspend selector in Accounts dialog (Off / 1 minute (testing) / 30 minutes), dimmed title for suspended tabs.
- Typecheck, build, and headless smoke tests of shortcut parser, store settings, and lazy load / idle unload / click reload pass. Shortcut parser caught and fixed an `isAutoRepeat` guard bug.

## Left (later phases)
- Sign-in link box, files (upload/download/save dialog/context menu).
- Search all accounts (`Ctrl+Shift+F`; `LIBRARY_SEARCH_URL` and `SEARCH_BOX_SELECTOR` still needed from user).
- Memory notes (`safeStorage`), app lock (`Ctrl+Shift+L`, scrypt).

## Known problems
- GUI launch could not be verified in this environment: nixpkgs Electron crashed on GPU/zygote init (`GPU process isn't usable. Goodbye.`) even with `--no-sandbox --disable-gpu --ozone-platform=x11`. Needs manual check on a real desktop (NixOS and Windows 10).
- Account sign-in persistence, logout storage clearing, drag reorder, dialogs, restart restore, 1-minute suspend, and shortcuts inside claude.ai need manual verification on a real desktop. In particular, whether Chromium lets `before-input-event` capture `Ctrl+Tab`/`Ctrl+Shift+Tab` before browser-level handling must be checked on NixOS and Windows 10.
