import { mountReport } from "./report/view.js";

function start() {
  if (window.self !== window.top) return;
  /** @type {HTMLScriptElement | null} */
  const tag = document.querySelector("script[data-artifact-id]");
  const { artifactId, endpoint, siteKey } = tag?.dataset ?? {};
  if (!artifactId || !endpoint || !siteKey) return;
  mountReport({ artifactId, endpoint, siteKey });
}

try {
  start();
} catch (error) {
  console.warn("Report form is unavailable", error);
}
