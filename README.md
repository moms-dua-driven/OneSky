# OneSky (Claude Tabs)

A personal desktop app that keeps multiple `claude.ai` accounts signed in side by side in browser-style tabs, with unified chat search across accounts, encrypted memory notes, and an optional screen lock. Runs on **Windows 10** and **NixOS**.

## Prerequisites
- **Windows 10:** Node.js 24+ and npm.
- **NixOS:** Nix with flakes enabled (`nix develop` provides Node.js 24 and nixpkgs Electron).

## Install & Run

### Windows 10
```bash
npm install
npm run build
npm run dev
```

### NixOS
```bash
nix develop
npm install
npm run build
npm run dev
```
Inside `nix develop`, `ELECTRON_SKIP_BINARY_DOWNLOAD=1` and `ELECTRON_BIN` are set automatically so npm does not download a second Electron binary.

## Typecheck & Build
```bash
npm run typecheck
npm run build
```

## Configure Search All Accounts (`Ctrl+Shift+F`)
[src/main/search-config.ts](src/main/search-config.ts) is verified against live `claude.ai` with:
1. `LIBRARY_SEARCH_URL`: `https://claude.ai/recents?view=history&tab=active&of=recents`
2. `SEARCH_BOX_SELECTOR`: `input[type="search"][aria-label="Search"], input[type="search"]`
3. `CHAT_URL_PREFIX`: `/chat/`

If Claude updates its UI and a pane shows **"Search box not found"**, right-click the search input in your browser -> Inspect -> Copy -> Copy outerHTML, and update `SEARCH_BOX_SELECTOR` in [src/main/search-config.ts](src/main/search-config.ts).

## Shortcuts
- `Ctrl+T` — New tab (choose account)
- `Ctrl+W` — Close active tab
- `Ctrl+Tab` / `Ctrl+Shift+Tab` — Next / previous tab
- `Ctrl+1` .. `Ctrl+9` — Jump to tab
- `Ctrl+R` — Reload active tab
- `Ctrl+Shift+F` — Search all accounts (and Memory notes)
- `Ctrl+Shift+L` — Lock screen (or open lock password setup if none is set yet)
- `Esc` — Close open dialog / search panel (or go back inside Accounts sub-dialogs)
- `Enter` — Confirm/save in dialogs with input fields

## Packaging

### Windows Portable `.exe`
Install `electron-builder` on Windows (for example `npm install --no-save electron-builder` or globally), then run:
```bash
npm run dist:win
```
The portable executable is written to `release/` using [electron-builder.json](electron-builder.json).

### NixOS Flake Package
```bash
nix build
```
On the first run, Nix will report the real `npmDepsHash` (`got: sha256-...`); replace `pkgs.lib.fakeHash` in [flake.nix](flake.nix) with that hash, then run `nix build` again. Launch the built app with `./result/bin/onesky`.

## Security Summary
- Account views use `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and no preload script.
- Only `https://claude.ai` top-level pages load inside views; other links open in the default browser.
- Only clipboard permissions (`clipboard-read`, `clipboard-sanitized-write`) are allowed for `https://claude.ai`.
- Memory notes are encrypted via Electron `safeStorage` async APIs; the app warns on weak encryption and refuses to save plaintext if OS encryption is unavailable.
- App lock stores only a salted `scrypt` hash and hides/detaches all views while locked (screen lock only; does not encrypt session files).
- No cookies, tokens, passwords, or page content are read, logged, or saved.
