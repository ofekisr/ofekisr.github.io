import { createBotCheck, sendReport } from "./api.js";
import { toPayload, validateForm } from "./payload.js";
import { STRINGS, pickLang } from "./strings.js";
import { STYLES } from "./styles.js";

/**
 * @typedef {import("./api.js").BotCheck} BotCheck
 * @typedef {import("./api.js").SendResult} SendResult
 * @typedef {import("./payload.js").FormValues} FormValues
 * @typedef {import("./strings.js").ReportStrings} ReportStrings
 * @typedef {import("./strings.js").StringKey} StringKey
 * @typedef {{ artifactId: string, endpoint: string, siteKey: string }} ReportConfig
 * @typedef {{ type: HTMLSelectElement, details: HTMLTextAreaElement, source: HTMLInputElement }} Fields
 * @typedef {{ fields: Fields, group: HTMLFieldSetElement, send: HTMLButtonElement, form: HTMLFormElement }} FormParts
 * @typedef {FormParts & { host: HTMLDivElement, tab: HTMLButtonElement, close: HTMLButtonElement, dialog: HTMLDialogElement, panel: HTMLDivElement, status: HTMLParagraphElement, botCheckBox: HTMLDivElement }} View
 */

const STATUS_ID = "status";
const TITLE_ID = "title";
const BOT_CHECK_SLOT = "bot-check";
const THEME_ATTRIBUTE = "data-theme";
const EMPTY_OPTION_LABEL = "—";
const ISOLATED_EVENTS = ["keydown", "keyup", "keypress", "wheel"];
/** @type {readonly StringKey[]} */
const TYPE_OPTIONS = ["bug", "incorrect-data", "missing-data", "enhancement"];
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

/** @param {ReportStrings} strings @returns {Fields} */
function createFields(strings) {
  const empty = create("option", { value: "" }, EMPTY_OPTION_LABEL);
  const options = TYPE_OPTIONS.map((type) => create("option", { value: type }, strings[type]));
  const fields = {
    type: create("select", { required: true, autofocus: true }, empty, ...options),
    details: create("textarea", { required: true, rows: 4, dir: "auto" }),
    source: create("input", { type: "text", dir: "auto", autocomplete: "off" }),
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
  const tab = create("button", { type: "button", className: "tab", ariaHasPopup: "dialog" }, strings.open);
  const close = create("button", { type: "button", className: "close", ariaLabel: strings.close }, "×");
  const status = create("p", { id: STATUS_ID, className: "status", ariaLive: "polite" });
  const header = create("div", { className: "header" }, create("h2", { id: TITLE_ID }, strings.open), close);
  const panel = create("div", { className: "panel", tabIndex: -1 }, header, parts.form, status);
  const dialog = create("dialog", {}, panel);
  dialog.setAttribute("aria-labelledby", TITLE_ID);
  const botCheckBox = create("div", { slot: BOT_CHECK_SLOT });
  const host = create("div", {}, botCheckBox);
  const root = create("div", { className: "root", lang, dir: lang === "he" ? "rtl" : "ltr" }, tab, dialog);
  host.attachShadow({ mode: "open" }).append(create("style", {}, STYLES), root);
  return { ...parts, host, tab, close, dialog, panel, status, botCheckBox };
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
  showStatus(view, strings.success);
  view.status.append(" ", link);
  if (view.dialog.open) link.focus();
}

/** @param {HTMLElement} container @param {string} siteKey */
function createLazyBotCheck(container, siteKey) {
  /** @type {Promise<BotCheck> | undefined} */
  let loading;
  return () => {
    loading ??= createBotCheck(container, siteKey).catch((error) => {
      loading = undefined;
      throw error;
    });
    return loading;
  };
}

/** @param {ReportConfig} config @param {() => Promise<BotCheck>} loadBotCheck @param {FormValues} values @returns {Promise<SendResult>} */
async function submitReport({ artifactId, endpoint }, loadBotCheck, values) {
  /** @type {SendResult} */
  let result = { ok: false, reason: "failed" };
  try {
    const botCheck = await loadBotCheck();
    try {
      const token = await botCheck.getToken();
      result = await sendReport(endpoint, toPayload(values, { artifactId, href: window.location.href, token }));
    } finally {
      botCheck.reset();
    }
  } catch {
    return result;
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
  const loadBotCheck = createLazyBotCheck(view.botCheckBox, config.siteKey);
  view.tab.addEventListener("click", () => {
    view.dialog.showModal();
    loadBotCheck().catch(() => undefined);
  });
  view.close.addEventListener("click", () => view.dialog.close());
  view.dialog.addEventListener("close", () => view.tab.focus());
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
