import { isOpenedDirectly, reportTarget } from "./report/target.js";
import { mountReport } from "./report/view.js";

/** @returns {string | undefined} */
function readFramedHref() {
  const frame = document.querySelector("iframe[data-report-frame]");
  if (!(frame instanceof HTMLIFrameElement) || frame.closest("[hidden]")) return undefined;
  try {
    return frame.contentWindow?.location.href;
  } catch {
    return undefined;
  }
}

function start() {
  if (!isOpenedDirectly(window)) return;
  /** @type {HTMLScriptElement | null} */
  const tag = document.querySelector("script[data-artifact-id]");
  const { artifactId, endpoint, siteKey } = tag?.dataset ?? {};
  if (!artifactId || !endpoint || !siteKey) return;
  const getTarget = () => reportTarget({ artifactId, href: window.location.href }, readFramedHref());
  /** @type {NodeListOf<HTMLButtonElement>} */
  const openers = document.querySelectorAll("button[data-report-open]");
  mountReport({ endpoint, siteKey, getTarget, openers: [...openers] });
}

try {
  start();
} catch (error) {
  console.warn("Report form is unavailable", error);
}
