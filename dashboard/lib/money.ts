const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const dateTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dayThisYear = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const dayOtherYear = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

// Plain digits or Indian grouping (1,00,000): a stray comma in "1,50" must not turn into ₹150
const AMOUNT = /^₹?(\d+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/;

export function formatPaise(paise: number) {
  return rupees.format(paise / 100);
}

// A real minus sign, so −₹499.00 is as wide as +₹250.00
export function formatSigned(paise: number) {
  return (paise < 0 ? "−" : "+") + formatPaise(Math.abs(paise));
}

export function formatDateTime(iso: string) {
  return joinAmPm(dateTime.format(new Date(iso)));
}

// "Today", "Yesterday", "Wed, 16 Dec", or "16 Dec 2025" for an earlier year
export function formatDay(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() === today.getFullYear() ? dayThisYear : dayOtherYear).format(date);
}

export function formatTime(iso: string) {
  return joinAmPm(time.format(new Date(iso)));
}

// A no-break space before am/pm, so "8:23 pm" never splits across two lines
function joinAmPm(text: string) {
  return text.replace(/ ([ap]m)$/, "\u00a0$1");
}

// The platform's 2%, rounded half up to whole paise the way the server does it
export function platformFee(paise: number) {
  return Math.round(paise / 50);
}

export function parseRupees(text: string): number | null {
  const amount = text.trim();
  if (!AMOUNT.test(amount)) return null;

  const [whole, fraction = ""] = amount.replace(/[₹,]/g, "").split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  // Past 2^53 a number can't hold every paisa, so the amount would change on its way to the server
  return Number.isSafeInteger(paise) ? paise : null;
}
