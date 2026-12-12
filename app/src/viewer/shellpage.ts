// The hosted viewer's page (what will live at trysketchcraft.com/view/): the exported page's own template (page.html), so the
// viewer's controls are the same markup, with the shell's chrome (shell.html) added and the model file taken out. Pure, so a test
// can check it, and the build (vite.shell.config.ts) only has to write it.

/** What the hosted viewer may load: its own script and styles, and https for the model's data (the link is checked in source.ts).
 *  No inline script, no script from anywhere else. */
export const SHELL_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src https:; base-uri 'none'; form-action 'none'";

const swap = (html: string, from: string | RegExp, to: string): string => {
  const out = html.replace(from, () => to);
  // a template that no longer has what the shell changes must fail the build, not ship half a shell
  if (out === html) throw new Error(`the page template has no ${String(from)}`);
  return out;
};

/** `index.html` of the hosted viewer, from the exported page's template and the shell's chrome (both with their slots filled by `fill`). */
export function shellPage(pageTemplate: string, chrome: string, fill: (template: string) => string): string {
  let html = pageTemplate;
  html = swap(html, /content="default-src[^"]*"/, `content="${SHELL_CSP}"`);
  html = swap(html, '<script src="model.js"></script>\n', "");
  html = swap(html, '<script src="viewer.js"></script>', '<script src="shell.js"></script>');
  html = swap(html, '<div id="stage"></div>', `<div id="stage"></div>\n${chrome.trim()}`);
  return fill(html);
}
