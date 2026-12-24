/**
 * @typedef {"open" | "type" | "bug" | "incorrect-data" | "missing-data" | "enhancement" | "details" | "source" | "notice" | "send" | "sending" | "close" | "success" | "viewIssue" | "invalidType" | "invalidDetails" | "invalidSource" | "rateLimited" | "failed"} StringKey
 * @typedef {Record<StringKey, string>} ReportStrings
 * @typedef {"he" | "en"} Lang
 */

const DEFAULT_LANG = "he";

/** @type {Record<Lang, ReportStrings>} */
export const STRINGS = {
  he: {
    open: "דיווח על בעיה",
    type: "סוג הדיווח",
    bug: "תקלה",
    "incorrect-data": "מידע שגוי",
    "missing-data": "מידע חסר",
    enhancement: "הצעה לשיפור",
    details: "פרטים",
    source: "מקור / קישור (לא חובה)",
    notice: "הדיווח יפורסם בפומבי. אין לכלול פרטים אישיים.",
    send: "שליחה",
    sending: "שולח…",
    close: "סגירה",
    success: "תודה! הדיווח נשלח.",
    viewIssue: "צפייה בדיווח",
    invalidType: "יש לבחור סוג דיווח.",
    invalidDetails: "יש לכתוב בין 10 ל־2000 תווים.",
    invalidSource: "המקור ארוך מדי (עד 500 תווים).",
    rateLimited: "נשלחו יותר מדי דיווחים. נסו שוב בעוד דקה.",
    failed: "השליחה נכשלה. הטקסט נשמר, אפשר לנסות שוב.",
  },
  en: {
    open: "Report a problem",
    type: "Report type",
    bug: "Bug",
    "incorrect-data": "Incorrect data",
    "missing-data": "Missing data",
    enhancement: "Suggestion",
    details: "Details",
    source: "Source / link (optional)",
    notice: "Your report will be public. Do not include personal details.",
    send: "Send",
    sending: "Sending…",
    close: "Close",
    success: "Thank you! Your report was sent.",
    viewIssue: "View the report",
    invalidType: "Choose a report type.",
    invalidDetails: "Write between 10 and 2000 characters.",
    invalidSource: "The source is too long (up to 500 characters).",
    rateLimited: "Too many reports. Try again in a minute.",
    failed: "Sending failed. Your text is still here, so you can try again.",
  },
};

/** @param {string} lang @returns {Lang} */
export function pickLang(lang) {
  const primary = lang.toLowerCase().split("-")[0];
  return primary === "" || primary === DEFAULT_LANG ? DEFAULT_LANG : "en";
}
