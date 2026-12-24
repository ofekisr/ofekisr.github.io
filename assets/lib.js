/**
 * @typedef {"he" | "en"} Lang
 * @typedef {{ id: string, title: string, description: string, tags: string[], version: string, updated: string, lang: Lang, entry: string, highlights?: string[], preview?: string, kind?: string, hook?: string, cta?: string }} Artifact
 */

const ISO_DATE_LENGTH = 10;
const CENTURY_DIGITS = 2;
const NEW_WINDOW_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** @type {Record<Lang, { version: string, updated: string, cta: string, dir: "rtl" | "ltr" }>} */
export const LOCALE = {
  he: { version: "גרסה", updated: "עודכן", cta: "לפתוח", dir: "rtl" },
  en: { version: "Version", updated: "Updated", cta: "Open", dir: "ltr" },
};

/**
 * @template {Element} T
 * @param {ParentNode} root
 * @param {string} selector
 * @param {{ new (): T, prototype: T }} type
 * @returns {T}
 */
export function requireElement(root, selector, type) {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

/** @param {HTMLTemplateElement} template @returns {DocumentFragment} */
export const cloneTemplate = (template) => /** @type {DocumentFragment} */ (template.content.cloneNode(true));

/** @param {string} iso @returns {string} */
export function formatDate(iso) {
  const [year = "", month = "", day = ""] = iso.slice(0, ISO_DATE_LENGTH).split("-");
  return `${day}-${month}-${year.slice(CENTURY_DIGITS)}`;
}

/** @param {Artifact} artifact @returns {string} */
export const entryHref = (artifact) => `./${artifact.id}/${artifact.entry}`;

/** @param {Artifact} artifact @returns {string | undefined} */
export const previewSrc = (artifact) => (artifact.preview ? `./${artifact.id}/${artifact.preview}` : undefined);

/** @param {HTMLImageElement} image @param {Artifact} artifact */
export function fillPreview(image, artifact) {
  const src = previewSrc(artifact);
  image.hidden = src === undefined;
  if (src !== undefined) image.src = src;
}

/**
 * @param {string} updated ISO date or datetime from meta.json
 * @param {Date} now
 * @returns {boolean} whether the card gets a "חדש" badge
 */
export function isNew(updated, now) {
  const updatedAt = Date.parse(updated);
  if (Number.isNaN(updatedAt)) return false;
  const age = now.getTime() - updatedAt;
  return age >= 0 && age <= NEW_WINDOW_DAYS * DAY_MS;
}

/** @param {Artifact} artifact @returns {string} */
export function metaLine(artifact) {
  const locale = LOCALE[artifact.lang];
  return `${locale.version} ${artifact.version} · ${locale.updated} ${formatDate(artifact.updated)}`;
}
