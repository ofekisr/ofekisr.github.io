/**
 * @typedef {import("./lib.js").Artifact} Artifact
 * @typedef {{ shell: HTMLDivElement, home: HTMLDivElement, frame: HTMLIFrameElement, title: HTMLHeadingElement, meta: HTMLParagraphElement, openTab: HTMLAnchorElement, sheet: HTMLDivElement, scrim: HTMLDivElement, openSheet: HTMLButtonElement }} ShellElements
 */

import { LOCALE, cloneTemplate, entryHref, fillPreview, metaLine, requireElement } from "./lib.js";

const SITE_NAME = "אופק ישראל";

/**
 * @param {string} hash
 * @param {readonly Artifact[]} artifacts
 * @returns {Artifact | undefined}
 */
export function resolveRoute(hash, artifacts) {
  const id = hash.replace(/^#/, "");
  return artifacts.find((artifact) => artifact.id === id);
}

/** @returns {ShellElements} */
function queryElements() {
  return {
    shell: requireElement(document, "#shell", HTMLDivElement),
    home: requireElement(document, "#home", HTMLDivElement),
    frame: requireElement(document, "#frame", HTMLIFrameElement),
    title: requireElement(document, "#stage-title", HTMLHeadingElement),
    meta: requireElement(document, "#stage-meta", HTMLParagraphElement),
    openTab: requireElement(document, "#open-tab", HTMLAnchorElement),
    sheet: requireElement(document, "#sheet", HTMLDivElement),
    scrim: requireElement(document, "#scrim", HTMLDivElement),
    openSheet: requireElement(document, "#open-sheet", HTMLButtonElement),
  };
}

/** @param {HTMLTemplateElement} template @param {Artifact} artifact @returns {HTMLLIElement} */
function renderMenuItem(template, artifact) {
  const item = requireElement(cloneTemplate(template), "li", HTMLLIElement);
  const link = requireElement(item, ".menu-item", HTMLAnchorElement);
  link.href = `#${artifact.id}`;
  link.dataset.id = artifact.id;
  link.lang = artifact.lang;
  link.dir = LOCALE[artifact.lang].dir;
  fillPreview(requireElement(item, ".menu-thumb", HTMLImageElement), artifact);
  requireElement(item, ".menu-title", HTMLSpanElement).textContent = artifact.title;
  requireElement(item, ".menu-kind", HTMLElement).textContent = artifact.kind ?? "";
  return item;
}

/** @param {readonly Artifact[]} artifacts */
function fillMenus(artifacts) {
  const template = requireElement(document, "#menu-item-template", HTMLTemplateElement);
  for (const selector of ["#menu-list", "#sheet-list"]) {
    const list = requireElement(document, selector, HTMLUListElement);
    list.append(...artifacts.map((artifact) => renderMenuItem(template, artifact)));
  }
}

/** @param {string | undefined} currentId */
function markCurrent(currentId) {
  for (const link of document.querySelectorAll(".menu-item")) {
    if (link instanceof HTMLElement && link.dataset.id === currentId) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

/** @param {ShellElements} elements @param {boolean} isOpen */
function setSheet(elements, isOpen) {
  elements.sheet.hidden = !isOpen;
  elements.scrim.hidden = !isOpen;
  if (isOpen) requireElement(elements.sheet, "#close-sheet", HTMLButtonElement).focus();
}

/** @param {ShellElements} elements @param {Artifact} artifact */
function showArtifact(elements, artifact) {
  const href = entryHref(artifact);
  if (elements.frame.getAttribute("src") !== href) elements.frame.src = href;
  elements.frame.title = artifact.title;
  elements.title.textContent = artifact.title;
  elements.title.lang = artifact.lang;
  elements.meta.textContent = metaLine(artifact);
  elements.openTab.href = href;
  document.title = `${artifact.title} | ${SITE_NAME}`;
  elements.home.hidden = true;
  elements.shell.hidden = false;
  elements.title.focus({ preventScroll: true });
}

/** @param {ShellElements} elements @param {string} homeTitle @param {string | undefined} lastId */
function showHome(elements, homeTitle, lastId) {
  elements.shell.hidden = true;
  elements.home.hidden = false;
  document.title = homeTitle;
  if (lastId === undefined) return;
  const card = document.querySelector(`.card-link[href="#${CSS.escape(lastId)}"]`);
  if (card instanceof HTMLElement) card.focus();
}

/** @param {ShellElements} elements */
function bindSheet(elements) {
  const close = () => {
    setSheet(elements, false);
    elements.openSheet.focus();
  };
  elements.openSheet.addEventListener("click", () => setSheet(elements, true));
  requireElement(elements.sheet, "#close-sheet", HTMLButtonElement).addEventListener("click", close);
  elements.scrim.addEventListener("click", close);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.sheet.hidden) close();
  });
}

/** @param {ShellElements} elements */
function bindFullscreen(elements) {
  const viewport = requireElement(document, "#viewport", HTMLDivElement);
  requireElement(document, "#fullscreen", HTMLButtonElement).addEventListener("click", () => {
    viewport.requestFullscreen?.().catch(() => window.open(elements.openTab.href, "_blank", "noopener"));
  });
}

/** @param {readonly Artifact[]} artifacts */
export function mountShell(artifacts) {
  const elements = queryElements();
  const homeTitle = document.title;
  fillMenus(artifacts);
  bindSheet(elements);
  bindFullscreen(elements);
  /** @type {string | undefined} */
  let lastId;
  const route = () => {
    const artifact = resolveRoute(location.hash, artifacts);
    setSheet(elements, false);
    markCurrent(artifact?.id);
    if (artifact === undefined) return showHome(elements, homeTitle, lastId);
    lastId = artifact.id;
    showArtifact(elements, artifact);
  };
  window.addEventListener("hashchange", route);
  route();
}
