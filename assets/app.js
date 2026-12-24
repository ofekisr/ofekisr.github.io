/**
 * @typedef {import("./lib.js").Artifact} Artifact
 * @typedef {{ query: string, selectedTags: Set<string> }} FilterState
 * @typedef {{ artifact: Artifact, element: HTMLLIElement }} RenderedCard
 */

import { LOCALE, cloneTemplate, fillPreview, isNew, requireElement } from "./lib.js";
import { mountShell } from "./shell.js";

export { formatDate } from "./lib.js";

const ARTIFACTS_URL = "./artifacts.json";
const SEARCH_MIN_ARTIFACTS = 10;
const TAG_FILTER_MIN_ARTIFACTS = 7;

const MESSAGES = {
  loadFailed: "טעינת הקטלוג נכשלה. נסו לרענן את הדף.",
  empty: "עדיין אין תוצרים בקטלוג.",
  noMatches: "לא נמצאו תוצרים התואמים לסינון.",
  /** @param {number} visible @param {number} total */
  showing: (visible, total) => (visible === total ? `${total} תוצרים` : `מוצגים ${visible} מתוך ${total} תוצרים`),
};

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

/** @param {Artifact} artifact @param {FilterState} state @returns {boolean} */
export function matchesFilters(artifact, state) {
  const hasAllSelectedTags = [...state.selectedTags].every((tag) => artifact.tags.includes(tag));
  if (!hasAllSelectedTags) return false;
  const query = state.query.trim().toLocaleLowerCase();
  if (query === "") return true;
  return searchableText(artifact).includes(query);
}

/** @param {Artifact} artifact @returns {string} */
const searchableText = (artifact) =>
  [artifact.title, artifact.description, artifact.kind, artifact.hook, ...(artifact.highlights ?? []), ...artifact.tags]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();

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

/** @param {HTMLTemplateElement} template @param {Artifact} artifact @returns {DocumentFragment} */
function renderDetails(template, artifact) {
  const details = cloneTemplate(template);
  const hook = requireElement(details, ".card-hook", HTMLParagraphElement);
  const description = requireElement(details, ".card-description", HTMLParagraphElement);
  const highlights = requireElement(details, ".card-highlights", HTMLUListElement);
  const hasHighlights = (artifact.highlights?.length ?? 0) > 0;
  hook.textContent = artifact.hook ?? "";
  hook.hidden = artifact.hook === undefined;
  description.textContent = artifact.description;
  description.hidden = hasHighlights;
  highlights.hidden = !hasHighlights;
  fillList(highlights, artifact.highlights ?? []);
  requireElement(details, ".card-cta", HTMLSpanElement).textContent = artifact.cta ?? LOCALE[artifact.lang].cta;
  return details;
}

/** @param {HTMLLIElement} card @param {Artifact} artifact */
function fillCaption(card, artifact) {
  const kind = requireElement(card, ".kind", HTMLSpanElement);
  kind.textContent = artifact.kind ?? "";
  kind.hidden = artifact.kind === undefined;
  requireElement(card, ".badge-new", HTMLSpanElement).hidden = !isNew(artifact.updated, new Date());
  const link = requireElement(card, ".card-link", HTMLAnchorElement);
  link.textContent = artifact.title;
  link.href = `#${artifact.id}`;
  link.setAttribute("aria-describedby", `details-${artifact.id}`);
}

/** @param {{ card: HTMLTemplateElement, details: HTMLTemplateElement }} templates @param {Artifact} artifact @returns {HTMLLIElement} */
function renderCard(templates, artifact) {
  const card = requireElement(cloneTemplate(templates.card), ".card", HTMLLIElement);
  const body = requireElement(card, ".card-body", HTMLElement);
  body.lang = artifact.lang;
  body.dir = LOCALE[artifact.lang].dir;
  fillPreview(requireElement(card, ".card-image", HTMLImageElement), artifact);
  fillCaption(card, artifact);
  requireElement(card, ".card-veil", HTMLDivElement).append(renderDetails(templates.details, artifact));
  const details = requireElement(card, ".card-details", HTMLDivElement);
  details.id = `details-${artifact.id}`;
  details.append(renderDetails(templates.details, artifact));
  return card;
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
  const templates = {
    card: requireElement(document, "#card-template", HTMLTemplateElement),
    details: requireElement(document, "#details-template", HTMLTemplateElement),
  };
  const cards = artifacts.map((artifact) => ({ artifact, element: renderCard(templates, artifact) }));
  results.append(...cards.map((card) => card.element));
  /** @type {FilterState} */
  const state = { query: "", selectedTags: new Set() };
  const refresh = () => updateStatus(status, applyFilters(cards, state), cards.length);
  const tags = collectTags(artifacts);
  revealControls(controlVisibility(artifacts.length, tags.length));
  bindControls(tags, state, refresh);
  refresh();
}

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
    const artifacts = await loadArtifacts();
    mountCatalog(artifacts);
    mountShell(artifacts);
  } catch (error) {
    console.error(error);
    requireElement(document, "#status", HTMLParagraphElement).textContent = MESSAGES.loadFailed;
  }
}

if (typeof document !== "undefined") main();
