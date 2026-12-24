# Progress

## Phase 1 — Done
- `package.json` (`main`: `dist/main/index.js`, dev/build/typecheck scripts), strict `tsconfig.json` + `tsconfig.ui.json`, `.gitignore`, `flake.nix` + `flake.lock`, `scripts/dev.mjs`, `scripts/copy-static.mjs`.
- NixOS devShell: `nodejs_24` + nixpkgs Electron 45.4.1, `ELECTRON_SKIP_BINARY_DOWNLOAD=1`, `ELECTRON_BIN` pointing to nixpkgs Electron. npm `electron` pinned to 45.4.1 (same major).
- Folders `src/main`, `src/preload`, `src/ui`. Plain HTML/CSS/TS app UI; UI compiled as plain `<script defer>` with `import type` only for shared types; sandboxed preload uses `import type` only for `./api`.
- One window with 40px tab bar and two fixed tabs (`persist:account-1`, `persist:account-2`), each loading `https://claude.ai` via `WebContentsView`. Click tab to switch; live Electron-reported titles pushed via `onTabsUpdated`.
- Views sized with `win.getContentBounds()` below the 40px tab bar; only active view attached to `win.contentView`; bounds updated on resize/show.
- Security: claude.ai views `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, no preload/scripts; main window same flags; `will-navigate` + `will-redirect` main-frame URL checks (only `https://claude.ai` allowed, external http(s) opened in default browser, others blocked); `setWindowOpenHandler` denies popups; clipboard-only permissions for claude.ai; typed preload API with sender/argument checks.
- Typecheck and build pass.

## Left (later phases)
- Accounts management and single JSON store (`version` field, safe temp+rename write).
- Tabs: new/close/reorder, back/forward/reload, shortcuts.
- Restore/suspend, sign-in link box, files, search all accounts, memory notes, app lock.

## Known problems
- GUI launch could not be verified in this environment: nixpkgs Electron crashed on GPU/zygote init (`GPU process isn't usable. Goodbye.`) even with `--no-sandbox --disable-gpu --ozone-platform=x11`. Needs manual check on a real desktop (NixOS and Windows 10).
- Claude sign-in and persistence of two accounts after restart need manual verification.
