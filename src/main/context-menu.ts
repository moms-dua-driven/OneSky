import { Menu, type BrowserWindow, type ContextMenuParams, type WebContents } from 'electron';

export function attachContextMenu(webContents: WebContents, win: BrowserWindow): void {
  webContents.on('context-menu', (_event, params: ContextMenuParams) => {
    if (win.isDestroyed()) {
      return;
    }
    const hasSelection = params.selectionText.length > 0;
    const menu = Menu.buildFromTemplate([
      { role: 'cut', enabled: params.isEditable && hasSelection },
      { role: 'copy', enabled: hasSelection },
      { role: 'paste', enabled: params.isEditable },
      { role: 'selectAll', enabled: params.isEditable },
    ]);
    menu.popup({
      window: win,
      ...(params.frame ? { frame: params.frame } : {}),
      x: params.x,
      y: params.y,
      sourceType: params.menuSourceType,
    });
  });
}
