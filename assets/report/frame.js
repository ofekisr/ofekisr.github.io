/** @typedef {{ location: { origin: string } }} PageWindow */

/**
 * Reading another site's window throws, and so does reading any window from a sandboxed frame.
 * @param {PageWindow & { top: PageWindow | null }} page
 * @returns {boolean}
 */
export function isShownBySite(page) {
  try {
    return page.top?.location.origin === page.location.origin;
  } catch {
    return false;
  }
}
