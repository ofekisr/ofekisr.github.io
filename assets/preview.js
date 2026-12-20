/**
 * @typedef {{ element: HTMLElement, href: string, image?: string, title: string }} PreviewTarget
 * @typedef {{ top: number, left: number, width: number, height: number }} Rect
 * @typedef {{ width: number, height: number }} Size
 * @typedef {{ root: HTMLDivElement, frame: HTMLIFrameElement, image: HTMLImageElement }} PreviewElements
 */

const FRAME_SIZE = { width: 1280, height: 800 };
const PREVIEW_SCALE = 0.25;
export const PREVIEW_SIZE = { width: FRAME_SIZE.width * PREVIEW_SCALE, height: FRAME_SIZE.height * PREVIEW_SCALE };
const HOVER_DELAY_MS = 250;
const VIEWPORT_MARGIN = 8;
const CARD_GAP = 8;
const CAN_HOVER_QUERY = "(hover: hover) and (pointer: fine)";

/** @param {number} value @param {number} min @param {number} max @returns {number} */
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

/**
 * @param {Rect} card
 * @param {Size} viewport
 * @returns {{ top: number, left: number }}
 */
export function placePreview(card, viewport) {
  const centeredLeft = card.left + card.width / 2 - PREVIEW_SIZE.width / 2;
  const left = clamp(centeredLeft, VIEWPORT_MARGIN, viewport.width - PREVIEW_SIZE.width - VIEWPORT_MARGIN);
  const above = card.top - CARD_GAP - PREVIEW_SIZE.height;
  const below = card.top + card.height + CARD_GAP;
  const preferred = above >= VIEWPORT_MARGIN ? above : below;
  const top = clamp(preferred, VIEWPORT_MARGIN, viewport.height - PREVIEW_SIZE.height - VIEWPORT_MARGIN);
  return { top, left };
}

/** @returns {PreviewElements} */
function createPreview() {
  const root = document.createElement("div");
  root.className = "preview";
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");
  root.style.width = `${PREVIEW_SIZE.width}px`;
  root.style.height = `${PREVIEW_SIZE.height}px`;
  const frame = document.createElement("iframe");
  frame.className = "preview-frame";
  frame.tabIndex = -1;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.width = `${FRAME_SIZE.width}px`;
  frame.style.height = `${FRAME_SIZE.height}px`;
  frame.style.transform = `scale(${PREVIEW_SCALE})`;
  const image = document.createElement("img");
  image.className = "preview-image";
  image.alt = "";
  image.decoding = "async";
  root.append(frame, image);
  return { root, frame, image };
}

/** @param {PreviewElements} preview @param {PreviewTarget} target */
function loadContent(preview, target) {
  const hasImage = target.image !== undefined;
  preview.image.hidden = !hasImage;
  preview.frame.hidden = hasImage;
  if (target.image !== undefined) {
    if (preview.image.getAttribute("src") !== target.image) preview.image.src = target.image;
    return;
  }
  if (preview.frame.getAttribute("src") !== target.href) {
    preview.frame.src = target.href;
    preview.frame.title = target.title;
  }
}

/** @param {PreviewElements} preview @param {PreviewTarget} target */
function openPreview(preview, target) {
  loadContent(preview, target);
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const { top, left } = placePreview(target.element.getBoundingClientRect(), viewport);
  preview.root.style.top = `${top}px`;
  preview.root.style.left = `${left}px`;
  preview.root.hidden = false;
}

/** @param {readonly PreviewTarget[]} targets */
export function attachPreview(targets) {
  if (!window.matchMedia(CAN_HOVER_QUERY).matches) return;
  const preview = createPreview();
  document.body.append(preview.root);
  let timer = 0;
  const hide = () => {
    window.clearTimeout(timer);
    preview.root.hidden = true;
  };
  const show = (/** @type {PreviewTarget} */ target) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => openPreview(preview, target), HOVER_DELAY_MS);
  };
  for (const target of targets) {
    target.element.addEventListener("pointerenter", () => show(target));
    target.element.addEventListener("focusin", () => show(target));
    target.element.addEventListener("pointerleave", hide);
    target.element.addEventListener("focusout", hide);
  }
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  window.addEventListener("scroll", hide, { passive: true });
}
