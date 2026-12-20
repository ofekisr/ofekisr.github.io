/**
 * @typedef {"he" | "en"} Lang
 * @typedef {{ id: string, title: string, description: string, tags: string[], version: string, updated: string, lang: Lang, entry: string, highlights?: string[], preview?: string }} Artifact
 * @typedef {{ query: string, selectedTags: Set<string> }} FilterState
 * @typedef {{ artifact: Artifact, element: HTMLLIElement }} RenderedCard
 */

import { attachPreview } from "./preview.js";

const ARTIFACTS_URL = "./artifacts.json";
const SEARCH_MIN_ARTIFACTS = 10;
const TAG_FILTER_MIN_ARTIFACTS = 7;
const ISO_DATE_LENGTH = 10;
const CENTURY_DIGITS = 2;

/** @type {Record<Lang, { version: string, updated: string, dir: "rtl" | "ltr" }>} */
const CARD_LOCALE = {
  he: { version: "גרסה", updated: "עודכן", dir: "rtl" },
  en: { version: "Version", updated: "Updated", dir: "ltr" },
};

const MESSAGES = {
  loadFailed: "טעינת הקטלוג נכשלה. נסו לרענן את הדף.",
  empty: "עדיין אין תוצרים בקטלוג.",
  noMatches: "לא נמצאו תוצרים התואמים לסינון.",
  /** @param {number} visible @param {number} total */
  showing: (visible, total) => (visible === total ? `${total} תוצרים` : `מוצגים ${visible} מתוך ${total} תוצרים`),
};

/**
 * @template {Element} T
 * @param {ParentNode} root
 * @param {string} selector
 * @param {{ new (): T, prototype: T }} type
 * @returns {T}
 */
function requireElement(root, selector, type) {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Missing element: ${selector}`);
  return element;
}

/** @param {string} iso @returns {string} */
export function formatDate(iso) {
  const [year = "", month = "", day = ""] = iso.slice(0, ISO_DATE_LENGTH).split("-");
  return `${day}-${month}-${year.slice(CENTURY_DIGITS)}`;
}

/**
 * @param {number} artifactCount
 * @param {number} tagCount
 * @returns {{ isSearchVisible: boolean, isTagFilterVisible: boolean }}
 */
export function controlVisibility(artifactCount, tagCount) {
  return {
    isSearchVisible: artifactCount >= SEARCH_MIN_ARTIFACTS,
    isTagFilterVisible: artifactCount >= TAG_FILTER_MIN_ARTIFACTS && tagCount > 0,
  };
}

/** @param {Artifact} artifact @returns {string} */
const entryHref = (artifact) => `./${artifact.id}/${artifact.entry}`;

/** @param {Artifact} artifact @returns {string | undefined} */
const previewSrc = (artifact) => (artifact.preview ? `./${artifact.id}/${artifact.preview}` : undefined);

/**
 * @param {Artifact} artifact
 * @param {FilterState} state
 * @returns {boolean}
 */
export function matchesFilters(artifact, state) {
  const hasAllSelectedTags = [...state.selectedTags].every((tag) => artifact.tags.includes(tag));
  if (!hasAllSelectedTags) return false;
  const query = state.query.trim().toLocaleLowerCase();
  if (query === "") return true;
  return searchableText(artifact).includes(query);
}

/** @param {Artifact} artifact @returns {string} */
const searchableText = (artifact) =>
  [artifact.title, artifact.description, ...(artifact.highlights ?? []), ...artifact.tags].join(" ").toLocaleLowerCase();

/** @returns {Promise<Artifact[]>} */
async function loadArtifacts() {
  const response = await fetch(ARTIFACTS_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const catalog = await response.json();
  if (!Array.isArray(catalog?.artifacts)) throw new Error("Malformed artifacts.json");
  return catalog.artifacts;
}

/** @param {HTMLUListElement} list @param {readonly string[]} items */
function fillList(list, items) {
  for (const text of items) {
    const item = document.createElement("li");
    item.textContent = text;
    list.append(item);
  }
}

/** @param {HTMLLIElement} card @param {Artifact} artifact */
function fillSummary(card, artifact) {
  const description = requireElement(card, ".card-description", HTMLParagraphElement);
  const highlights = requireElement(card, ".card-highlights", HTMLUListElement);
  const hasHighlights = (artifact.highlights?.length ?? 0) > 0;
  description.textContent = artifact.description;
  description.hidden = hasHighlights;
  highlights.hidden = !hasHighlights;
  fillList(highlights, artifact.highlights ?? []);
}

/** @param {HTMLTemplateElement} template @param {Artifact} artifact @returns {HTMLLIElement} */
function renderCard(template, artifact) {
  const fragment = /** @type {DocumentFragment} */ (template.content.cloneNode(true));
  const card = requireElement(fragment, ".card", HTMLLIElement);
  const locale = CARD_LOCALE[artifact.lang];
  const body = requireElement(card, ".card-body", HTMLElement);
  body.lang = artifact.lang;
  body.dir = locale.dir;
  const link = requireElement(card, ".card-link", HTMLAnchorElement);
  link.textContent = artifact.title;
  link.href = entryHref(artifact);
  fillSummary(card, artifact);
  fillList(requireElement(card, ".card-tags", HTMLUListElement), artifact.tags);
  fillMeta(card, artifact, locale);
  return card;
}

/** @param {HTMLLIElement} card @param {Artifact} artifact @param {typeof CARD_LOCALE[Lang]} locale */
function fillMeta(card, artifact, locale) {
  requireElement(card, ".card-version-label", HTMLSpanElement).textContent = locale.version;
  requireElement(card, ".card-version", HTMLSpanElement).textContent = artifact.version;
  requireElement(card, ".card-updated-label", HTMLSpanElement).textContent = locale.updated;
  const updated = requireElement(card, ".card-updated", HTMLTimeElement);
  updated.dateTime = artifact.updated;
  updated.textContent = formatDate(artifact.updated);
}

/** @param {readonly Artifact[]} artifacts @returns {string[]} */
const collectTags = (artifacts) => [...new Set(artifacts.flatMap((artifact) => artifact.tags))].sort();

/** @param {string} tag @param {(tag: string) => void} onToggle @returns {HTMLButtonElement} */
function renderTagChip(tag, onToggle) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "tag-chip";
  chip.textContent = tag;
  chip.setAttribute("aria-pressed", "false");
  chip.addEventListener("click", () => {
    const isPressed = chip.getAttribute("aria-pressed") === "true";
    chip.setAttribute("aria-pressed", String(!isPressed));
    onToggle(tag);
  });
  return chip;
}

/** @param {readonly RenderedCard[]} cards @param {FilterState} state @returns {number} */
function applyFilters(cards, state) {
  let visible = 0;
  for (const { artifact, element } of cards) {
    const isMatch = matchesFilters(artifact, state);
    element.hidden = !isMatch;
    if (isMatch) visible += 1;
  }
  return visible;
}

/** @param {HTMLElement} status @param {number} visible @param {number} total */
function updateStatus(status, visible, total) {
  if (total === 0) status.textContent = MESSAGES.empty;
  else if (visible === 0) status.textContent = MESSAGES.noMatches;
  else status.textContent = MESSAGES.showing(visible, total);
}

/** @param {readonly Artifact[]} artifacts */
function mountCatalog(artifacts) {
  const results = requireElement(document, "#results", HTMLUListElement);
  const status = requireElement(document, "#status", HTMLParagraphElement);
  const template = requireElement(document, "#card-template", HTMLTemplateElement);
  const cards = artifacts.map((artifact) => ({ artifact, element: renderCard(template, artifact) }));
  results.append(...cards.map((card) => card.element));
  /** @type {FilterState} */
  const state = { query: "", selectedTags: new Set() };
  const refresh = () => updateStatus(status, applyFilters(cards, state), cards.length);
  const tags = collectTags(artifacts);
  revealControls(controlVisibility(artifacts.length, tags.length));
  bindControls(tags, state, refresh);
  attachPreview(cards.map(({ artifact, element }) => toPreviewTarget(artifact, element)));
  refresh();
}

/** @param {Artifact} artifact @param {HTMLLIElement} element @returns {import("./preview.js").PreviewTarget} */
const toPreviewTarget = (artifact, element) => ({
  element,
  href: entryHref(artifact),
  image: previewSrc(artifact),
  title: artifact.title,
});

/** @param {ReturnType<typeof controlVisibility>} visibility */
function revealControls({ isSearchVisible, isTagFilterVisible }) {
  requireElement(document, ".search-field", HTMLDivElement).hidden = !isSearchVisible;
  requireElement(document, ".tag-filter", HTMLFieldSetElement).hidden = !isTagFilterVisible;
  requireElement(document, ".controls", HTMLElement).hidden = !isSearchVisible && !isTagFilterVisible;
}

/** @param {readonly string[]} tags @param {FilterState} state @param {() => void} refresh */
function bindControls(tags, state, refresh) {
  const search = requireElement(document, "#search", HTMLInputElement);
  search.addEventListener("input", () => {
    state.query = search.value;
    refresh();
  });
  const toggleTag = (/** @type {string} */ tag) => {
    if (!state.selectedTags.delete(tag)) state.selectedTags.add(tag);
    refresh();
  };
  const tagList = requireElement(document, "#tag-list", HTMLDivElement);
  tagList.append(...tags.map((tag) => renderTagChip(tag, toggleTag)));
}

async function main() {
  try {
    mountCatalog(await loadArtifacts());
  } catch (error) {
    console.error(error);
    requireElement(document, "#status", HTMLParagraphElement).textContent = MESSAGES.loadFailed;
  }
}

if (typeof document !== "undefined") main();
