import { createBotCheck, sendReport } from "./api.js";
import { REPORT_TYPES, toPayload, validateForm } from "./payload.js";
import { STRINGS, pickLang } from "./strings.js";
import { STYLES } from "./styles.js";

/**
 * @typedef {import("./api.js").BotCheck} BotCheck
 * @typedef {import("./api.js").SendResult} SendResult
 * @typedef {import("./api.js").Theme} Theme
 * @typedef {import("./payload.js").FormValues} FormValues
 * @typedef {import("./strings.js").ReportStrings} ReportStrings
 * @typedef {import("./strings.js").StringKey} StringKey
 * @typedef {{ endpoint: string, siteKey: string, getTarget: () => import("./target.js").ReportTarget, openers: HTMLButtonElement[] }} ReportConfig
 * @typedef {{ type: HTMLSelectElement, details: HTMLTextAreaElement, source: HTMLInputElement }} Fields
 * @typedef {{ fields: Fields, group: HTMLFieldSetElement, send: HTMLButtonElement, form: HTMLFormElement }} FormParts
 * @typedef {FormParts & { host: HTMLDivElement, tab: HTMLButtonElement, close: HTMLButtonElement, dialog: HTMLDialogElement, panel: HTMLDivElement, status: HTMLParagraphElement, toast: HTMLParagraphElement, botCheckBox: HTMLDivElement }} View
 */

const TOAST_MS = 10_000;
const STATUS_ID = "status";
const TITLE_ID = "title";
const BOT_CHECK_SLOT = "bot-check";
const THEME_ATTRIBUTE = "data-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const ICON_VIEW_BOX = "0 0 24 24";
const SPEECH_BUBBLE_ALERT_PATH = "M3 4h18v13h-8l-5 4v-4H3zM12 7.5v3.5M12 14h.01";
const EMPTY_OPTION_LABEL = "—";
const ISOLATED_EVENTS = ["keydown", "keyup", "keypress", "wheel"];
/** @type {Record<keyof Fields, StringKey>} */
const INVALID_MESSAGES = { type: "invalidType", details: "invalidDetails", source: "invalidSource" };

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Partial<HTMLElementTagNameMap[K]>} [props]
 * @param {(Node | string)[]} children
 * @returns {HTMLElementTagNameMap[K]}
 */
function create(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

/** @returns {SVGSVGElement} */
function createIcon() {
  const icon = document.createElementNS(SVG_NAMESPACE, "svg");
  icon.setAttribute("viewBox", ICON_VIEW_BOX);
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NAMESPACE, "path");
  path.setAttribute("d", SPEECH_BUBBLE_ALERT_PATH);
  icon.append(path);
  return icon;
}

/** @param {string} label @returns {HTMLButtonElement} */
function createTab(label) {
  const props = { type: /** @type {const} */ ("button"), className: "tab", title: label, ariaLabel: label, ariaHasPopup: "dialog" };
  return create("button", props, create("span", {}, label), createIcon());
}

/** @param {ReportStrings} strings @returns {Fields} */
function createFields(strings) {
  const empty = create("option", { value: "" }, EMPTY_OPTION_LABEL);
  const options = REPORT_TYPES.map((type) => create("option", { value: type }, strings[type]));
  const fields = {
    type: create("select", { required: true, autofocus: true }, empty, ...options),
    details: create("textarea", { required: true, rows: 4 }),
    source: create("input", { type: "text", autocomplete: "off" }),
  };
  Object.values(fields).forEach((field) => field.setAttribute("aria-describedby", STATUS_ID));
  return fields;
}

/** @param {ReportStrings} strings @returns {FormParts} */
function createForm(strings) {
  const fields = createFields(strings);
  const send = create("button", { type: "submit", className: "send" }, strings.send);
  const group = create(
    "fieldset",
    {},
    create("label", {}, strings.type, fields.type),
    create("label", {}, strings.details, fields.details),
    create("label", {}, strings.source, fields.source),
    create("slot", { name: BOT_CHECK_SLOT }),
    create("div", { className: "footer" }, create("p", { className: "notice" }, strings.notice), send),
  );
  return { fields, send, group, form: create("form", { noValidate: true }, group) };
}

/** @param {ReportStrings} strings @param {string} lang @returns {View} */
function createView(strings, lang) {
  const parts = createForm(strings);
  const tab = createTab(strings.open);
  const close = create("button", { type: "button", className: "close", ariaLabel: strings.close }, "×");
  const status = create("p", { id: STATUS_ID, className: "status", ariaLive: "polite" });
  const toast = create("p", { className: "toast", role: "status" });
  const header = create("div", { className: "header" }, create("h2", { id: TITLE_ID }, strings.open), close);
  const panel = create("div", { className: "panel", tabIndex: -1 }, header, parts.form, status);
  const dialog = create("dialog", {}, panel);
  dialog.setAttribute("aria-labelledby", TITLE_ID);
  const botCheckBox = create("div", { slot: BOT_CHECK_SLOT });
  const host = create("div", {}, botCheckBox);
  const root = create("div", { className: "root", lang, dir: lang === "he" ? "rtl" : "ltr" }, dialog, toast);
  host.attachShadow({ mode: "open" }).append(create("style", {}, STYLES), root);
  return { ...parts, host, tab, close, dialog, panel, status, toast, botCheckBox };
}

/** @param {HTMLElement} host */
function followPageTheme(host) {
  const page = document.documentElement;
  const copyTheme = () => {
    const theme = page.getAttribute(THEME_ATTRIBUTE);
    if (theme) host.setAttribute(THEME_ATTRIBUTE, theme);
    else host.removeAttribute(THEME_ATTRIBUTE);
  };
  copyTheme();
  new MutationObserver(copyTheme).observe(page, { attributeFilter: [THEME_ATTRIBUTE] });
}

/** @param {View} view @param {string} message @param {boolean} [isError] */
function showStatus({ status }, message, isError = false) {
  status.toggleAttribute("data-error", isError);
  status.replaceChildren(message);
}

/** @param {View} view */
function clearFeedback(view) {
  showStatus(view, "");
  Object.values(view.fields).forEach((field) => field.removeAttribute("aria-invalid"));
}

/** @param {View} view @param {ReportStrings} strings @param {FormValues} values @returns {boolean} */
function reportInvalidField(view, strings, values) {
  const invalid = validateForm(values);
  if (!invalid) return false;
  const field = view.fields[invalid.field];
  field.setAttribute("aria-invalid", "true");
  showStatus(view, strings[INVALID_MESSAGES[invalid.field]], true);
  field.focus();
  return true;
}

/** @param {HTMLElement} toast @param {(Node | string)[]} content */
function showToast(toast, ...content) {
  toast.replaceChildren(...content);
  const [message] = toast.childNodes;
  const hide = () => {
    if (toast.firstChild !== message) return;
    if (toast.matches(":hover, :focus-within")) setTimeout(hide, TOAST_MS);
    else toast.replaceChildren();
  };
  setTimeout(hide, TOAST_MS);
}

/** @param {View} view @param {ReportStrings} strings @param {SendResult} result */
function showResult(view, strings, result) {
  view.group.disabled = false;
  if (!result.ok) {
    showStatus(view, strings[result.reason], true);
    if (view.dialog.open) view.send.focus();
    return;
  }
  const link = create("a", { href: result.url, target: "_blank", rel: "noopener noreferrer" }, strings.viewIssue);
  view.form.reset();
  showStatus(view, "");
  view.dialog.close();
  showToast(view.toast, strings.success, " ", link);
}

/** @param {HTMLElement} element @returns {Theme} */
function effectiveTheme(element) {
  const schemes = getComputedStyle(element).colorScheme.split(" ");
  if (!schemes.includes("dark")) return "light";
  if (!schemes.includes("light")) return "dark";
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** @param {View} view @param {string} siteKey */
function createLazyBotCheck({ botCheckBox, panel }, siteKey) {
  /** @type {Promise<BotCheck> | undefined} */
  let loading;
  return () => {
    loading ??= createBotCheck(botCheckBox, siteKey, effectiveTheme(panel)).catch((error) => {
      loading = undefined;
      throw error;
    });
    return loading;
  };
}

/** @param {ReportConfig} config @param {() => Promise<BotCheck>} loadBotCheck @param {FormValues} values @returns {Promise<SendResult>} */
async function submitReport({ getTarget, endpoint }, loadBotCheck, values) {
  /** @type {SendResult} */
  let result = { ok: false, reason: "failed" };
  try {
    const botCheck = await loadBotCheck();
    try {
      const token = await botCheck.getToken();
      result = await sendReport(endpoint, toPayload(values, { ...getTarget(), token }));
    } finally {
      botCheck.reset();
    }
  } catch (error) {
    console.warn("Report was not completed", error);
  }
  return result;
}

/** @param {View} view @param {ReportStrings} strings @param {(values: FormValues) => Promise<SendResult>} submit */
async function handleSubmit(view, strings, submit) {
  if (view.group.disabled) return;
  clearFeedback(view);
  const { type, details, source } = view.fields;
  const values = { type: type.value, details: details.value, source: source.value };
  if (reportInvalidField(view, strings, values)) return;
  view.panel.focus();
  view.group.disabled = true;
  showStatus(view, strings.sending);
  showResult(view, strings, await submit(values));
}

/** @param {View} view @param {ReportStrings} strings @param {ReportConfig} config */
function connect(view, strings, config) {
  const loadBotCheck = createLazyBotCheck(view, config.siteKey);
  const openers = config.openers.length > 0 ? config.openers : [view.tab];
  if (openers.includes(view.tab)) view.dialog.before(view.tab);
  let lastOpener = openers[0];
  for (const opener of openers) {
    opener.hidden = false;
    opener.addEventListener("click", () => {
      lastOpener = opener;
      view.dialog.showModal();
      loadBotCheck().catch(() => undefined);
    });
  }
  view.close.addEventListener("click", () => view.dialog.close());
  view.dialog.addEventListener("close", () => lastOpener?.focus());
  view.form.addEventListener("input", () => clearFeedback(view));
  view.form.addEventListener("submit", (event) => {
    event.preventDefault();
    handleSubmit(view, strings, (values) => submitReport(config, loadBotCheck, values));
  });
}

/** @param {ReportConfig} config */
export function mountReport(config) {
  const lang = pickLang(document.documentElement.lang);
  const strings = STRINGS[lang];
  const view = createView(strings, lang);
  for (const type of ISOLATED_EVENTS) view.host.addEventListener(type, (event) => event.stopPropagation());
  followPageTheme(view.host);
  connect(view, strings, config);
  document.body.append(view.host);
}
