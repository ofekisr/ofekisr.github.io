export const STYLES = `
:host {
  all: initial !important;
  position: fixed !important;
  inset-block-start: 216px !important;
  left: 0 !important;
  z-index: 50 !important;
  color-scheme: inherit !important;
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", "Arial Hebrew", Arial, sans-serif !important;
}
:host([data-theme="light"]) { color-scheme: light !important; }
:host([data-theme="dark"]) { color-scheme: dark !important; }
@media print { :host { display: none !important; } }

*, *::before, *::after { box-sizing: border-box; }

.root {
  --surface: #ffffff;
  --text: #1a1a1a;
  --muted: #555555;
  --border: #d6d6d1;
  --accent: #0b6b63;
  --on-accent: #ffffff;
  --error: #b3261e;
  --radius: 12px;
  color-scheme: light;
  color: var(--text);
}
@supports (color: light-dark(#ffffff, #000000)) {
  .root {
    --surface: light-dark(#ffffff, #1c1c1c);
    --text: light-dark(#1a1a1a, #ececec);
    --muted: light-dark(#555555, #a8a8a8);
    --border: light-dark(#d6d6d1, #3a3a3a);
    --accent: light-dark(#0b6b63, #6fd3c7);
    --on-accent: light-dark(#ffffff, #0b1f1d);
    --error: light-dark(#b3261e, #ffb4ab);
    color-scheme: inherit;
  }
}

:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }

button, input, select, textarea { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: progress; opacity: 0.6; }

.tab {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 14px 7px;
  border: 1px solid var(--surface);
  border-left: 0;
  border-radius: 0 10px 10px 0;
  box-shadow: 0 2px 10px rgb(0 0 0 / 0.35);
  background: var(--accent);
  color: var(--on-accent);
  font-size: 16px;
  font-weight: 700;
  line-height: 20px;
  white-space: nowrap;
  writing-mode: vertical-rl;
}
.tab svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (max-width: 640px) {
  .tab { justify-content: center; width: 32px; height: 48px; padding: 0; }
  .tab span { display: none; }
}

dialog {
  width: min(480px, calc(100vw - 24px));
  max-width: none;
  max-height: calc(100dvh - 24px);
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
}
.panel { padding: 16px; }
.panel:focus { outline: none; }
/* Turnstile needs at least 300px of content width. */
@media (max-width: 359px) {
  dialog { width: 100vw; }
  .panel { padding-inline: 8px; }
}
dialog::backdrop { background: rgb(0 0 0 / 0.5); }

.header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h2 { margin: 0; font-size: 20px; line-height: 1.3; }
.close {
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: var(--radius);
  background: none;
  font-size: 24px;
  line-height: 1;
}

::slotted(*) {
  display: block !important;
  width: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  background: none !important;
}

fieldset { display: grid; gap: 12px; min-width: 0; margin: 0; padding: 0; border: 0; }
label { display: grid; gap: 4px; font-weight: 600; }
input, select, textarea {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--muted);
  border-radius: var(--radius);
  background: var(--surface);
  font-weight: 400;
}
textarea { min-height: 112px; resize: vertical; }
[aria-invalid="true"] { border: 2px solid var(--error); }

.footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.notice { margin: 0; font-size: 14px; }
.send {
  flex-shrink: 0;
  min-height: 44px;
  padding: 8px 24px;
  border: 0;
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
}

.toast {
  position: fixed;
  inset-block-start: 72px;
  left: 50%;
  width: max-content;
  max-width: calc(100vw - 24px);
  margin: 0;
  padding: 14px 20px;
  transform: translateX(-50%);
  border-radius: var(--radius);
  background: var(--accent);
  box-shadow: 0 6px 24px rgb(0 0 0 / 0.4);
  color: var(--on-accent);
  font-weight: 700;
}
.toast:empty { padding: 0; box-shadow: none; }
.toast a { color: inherit; text-underline-offset: 3px; }
.toast a:focus-visible { outline-color: currentColor; }

.status { min-height: 24px; margin: 12px 0 0; }
.status[data-error] { color: var(--error); }
`;
