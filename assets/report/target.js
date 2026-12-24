/** @typedef {{ artifactId: string, href: string }} ReportTarget */

/** Inside a frame the hub's own button is used, and another site gets no form.
 * @param {{ top: unknown }} page @returns {boolean} */
export const isOpenedDirectly = (page) => page.top === page;

/**
 * @param {ReportTarget} page
 * @param {string | undefined} framedHref
 * @returns {ReportTarget}
 */
export function reportTarget(page, framedHref) {
  if (framedHref === undefined) return page;
  const framed = new URL(framedHref);
  const artifactId = framed.pathname.split("/")[1];
  if (framed.origin !== new URL(page.href).origin || !artifactId) return page;
  return { artifactId, href: framedHref };
}
