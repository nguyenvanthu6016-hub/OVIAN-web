import { intlLocale, type Locale } from "./config";

/**
 * Prices are always VND. Vietnamese: "1.290.000 ₫"; English: "₫1,290,000".
 *
 * Written out by hand rather than with Intl.NumberFormat: building the first one held a slow phone
 * up for about 70 ms while the page was opening, on every page that shows a price. The output is
 * the same to the character (tests/unit/format.test.ts), no-break space included.
 */
export function formatPrice(amount: number, locale: Locale): string {
  const n = Math.round(Math.abs(amount));
  const digits = String(n).replace(/\B(?=(\d{3})+$)/g, locale === "vi" ? "." : ",");
  const sign = amount < 0 ? "-" : "";
  return locale === "vi" ? `${sign}${digits}\u00a0₫` : `${sign}₫${digits}`;
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

/**
 * Replace {name} placeholders.
 *
 * Lives here rather than in `./dictionaries` on purpose: client components import it, and pulling
 * it from the dictionaries module would put every string of both languages into the JavaScript
 * each page downloads (about 12 KB compressed), although the server already hands each component
 * its text.
 */
export function t(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
