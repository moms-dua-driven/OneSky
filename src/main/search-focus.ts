/**
 * Builds the single permitted script for claude.ai Search panes.
 * It only finds the search box, focuses it, selects its text, and returns true/false.
 * It never reads, copies, or returns page text, values, cookies, or tokens.
 */
export function buildFocusSearchBoxScript(selector: string): string {
  const escapedSelector = JSON.stringify(selector);
  return `(() => {
  const el = document.querySelector(${escapedSelector});
  if (!(el instanceof HTMLElement)) {
    return false;
  }
  el.focus();
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.select();
  } else if (el.isContentEditable) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
  return true;
})()`;
}
