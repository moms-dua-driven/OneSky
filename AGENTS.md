# Project: Claude Tabs

## Goal
A personal desktop app that keeps several Claude accounts signed in at once, in browser-style tabs, and runs claude.ai's own chat search in all of them from one search bar. One user, their own accounts. Must run on NixOS and Windows 10.

## Words
- **Account**: a name, a color, and its own persistent Electron session (partition `persist:...`).
- **Tab**: one view of claude.ai that belongs to one account. Several tabs may share an account.

## Tech (ask before changing)
- Electron + TypeScript in `strict` mode.
- App UI in plain HTML, CSS and TypeScript. No React or other UI framework.
- Show claude.ai with `WebContentsView`. Not `BrowserView`, `<webview>` or iframe.
- These views draw above the app's HTML, so hide the visible view while a dialog or menu is open.
- App data lives in one JSON file in `app.getPath('userData')`, with a `version` field, written safely (temp file, then rename).
- NixOS: `flake.nix` dev shell with Node.js and the nixpkgs Electron, with `ELECTRON_SKIP_BINARY_DOWNLOAD=1`. The npm `electron` package (for types) must have the same major version.
- Windows: the normal npm `electron` package.

## Security rules (never break)
1. Never read, copy, log or save cookies, tokens, passwords or page content (chats, memory, search results). Only the tab title and URL that Electron reports may be used.
2. No Claude API, no OAuth tokens, no internal claude.ai endpoints, no requests from the app itself to claude.ai.
3. No preload or script in claude.ai views. The only exception is the focus script in Search.
4. No automatic messages, no background polling, no automatic account switching.
5. Do not change the user agent or get around bot checks or login blocks. If something is blocked, tell me.
6. claude.ai views use `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
7. The app UI talks to the main process through a small typed preload API. Check the sender and arguments of every message.
8. Top-level pages stay on `https://claude.ai`. Other links open in the default browser. Ask me before allowing another domain.
9. Allow only clipboard permissions for claude.ai. Deny all others.
10. No user data or secrets in Git.

## Features
### Accounts
Add, rename, change color, log out (clear that session's storage), delete (confirm, close its tabs, clear storage). All accounts stay signed in together and after restart.

### Tabs
Browser-style tab bar showing account color, account name and page title. New tab asks which account. Close, drag to reorder, back, forward, reload.

### Restore and suspend
Reopen last tabs (account + URL). Load a tab only when first viewed. Unload tabs not viewed for 30 minutes and reload them on click. The time can be changed or turned off. Never unload the visible tab.

### Shortcuts (must work while typing inside claude.ai)
Ctrl+T new, Ctrl+W close, Ctrl+Tab and Ctrl+Shift+Tab switch, Ctrl+1 to 9 jump, Ctrl+R reload, Ctrl+Shift+F search all, Ctrl+Shift+L lock.

### Sign-in link
An email sign-in link may open in the default browser. An "Open sign-in link" box loads a pasted link in the chosen account. Accept only `https://claude.ai/` URLs. Never log or save the link.

### Files
Uploads, downloads with a save dialog, copy and paste, right-click menu (cut, copy, paste, select all).

### Search all accounts (Ctrl+Shift+F)
- Use claude.ai's own chat search in the library (searches by topic headings). Do not build a chat index.
- One search bar on top. Below it, one pane per selected account, side by side, with its name and color. Checkboxes choose accounts. At most 4 panes per page, with Previous and Next.
- Each pane is a `WebContentsView` using that account's session, loading `LIBRARY_SEARCH_URL`.
- On Enter, one pane at a time: the focus script finds the box with `SEARCH_BOX_SELECTOR`, focuses it, selects its text and returns true or false. Then call `webContents.insertText(query)`. Nothing else is read.
- If the box is not found, show "Search box not found" on that pane. I can still type there by hand.
- When I click a result and the pane's URL becomes a chat, open that URL in a new tab of the same account and return the pane to search. Use navigation events only.
- Keep `LIBRARY_SEARCH_URL` and `SEARCH_BOX_SELECTOR` in one config file. Ask me for the real values. Never guess them.

### Memory notes
One text box per account where I paste its memory by hand. Encrypt with `safeStorage`; if only weak or no encryption is available, warn me. Search also checks these notes (Arabic and English, ignore case) and shows matching lines above the panes.

### App lock
Optional password at start and on Ctrl+Shift+L. Store only a salted scrypt hash. Hide all views while locked. Tell the user that this locks the screen only and does not encrypt session files.

## How you must work
- Do only the phase I give you. No extra features.
- First read this file, `PROGRESS.md` and the code. Write a short plan and wait for my "go".
- Do not guess APIs. Check `node_modules/electron/electron.d.ts` for the installed version.
- Never invent claude.ai URLs, selectors or behavior. Ask me.
- After coding, run the type check and build, fix errors, and give me manual test steps.
- Do not say something works unless you ran it. Say what you could not test.
- If a test fails, explain the cause before changing code.
- Keep files small, with one job each.
- At the end of a phase, update `PROGRESS.md` (done, left, known problems) and commit.
