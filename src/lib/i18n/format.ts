import { intlLocale, type Locale } from "./config";

const vndFormatters = new Map<Locale, Intl.NumberFormat>();

/** Prices are always VND. Vietnamese: "1.290.000 ₫"; English: "₫1,290,000". */
export function formatPrice(amount: number, locale: Locale): string {
  let f = vndFormatters.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(intlLocale[locale], { style: "currency", currency: "VND", maximumFractionDigits: 0 });
    vndFormatters.set(locale, f);
  }
  return f.format(amount);
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(intlLocale[locale], { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
}

export function formatNumber(n: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale[locale]).format(n);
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
