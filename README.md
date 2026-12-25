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
Open [src/main/search-config.ts](src/main/search-config.ts) and paste the real values from your browser (never commit guesses):
1. `LIBRARY_SEARCH_URL` — full `https://claude.ai/...` URL of the library chat search page.
2. `SEARCH_BOX_SELECTOR` — CSS selector for the search input (right-click the box in your browser -> Inspect -> Copy -> Copy outerHTML).
3. `CHAT_URL_PREFIX` — URL path prefix shown in the address bar when you open a chat, so login/home redirects never open stray tabs.

Until these values are set, the Search panel opens cleanly with a notice and still lets you search manually inside each pane and search your Memory notes.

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
