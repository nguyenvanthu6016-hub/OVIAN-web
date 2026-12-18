"use client";

import { useParams } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { systemStrings } from "@/lib/i18n/system-strings";
import { routes } from "@/lib/routes";
import { Button, ButtonLink } from "@/components/ui/primitives";

function useLocale(): Locale {
  const p = useParams<{ locale?: string }>();
  return isLocale(p?.locale) ? p.locale : "vi";
}

export function NotFoundView() {
  const locale = useLocale();
  const s = systemStrings[locale];
  return (
    <div className="container-page page-x py-20">
      <p className="text-caption text-ink-muted">404</p>
      <h1 className="mt-2 text-display">{s.notFoundTitle}</h1>
      <p className="mt-3 max-w-prose text-ink">{s.notFoundBody}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href={routes.home(locale)}>{s.goHome}</ButtonLink>
        <ButtonLink href={routes.products(locale)} variant="secondary">{s.allProducts}</ButtonLink>
      </div>
    </div>
  );
}

export function ErrorView({ reset }: { reset: () => void }) {
  const locale = useLocale();
  const s = systemStrings[locale];
  return (
    <div className="container-page page-x py-20">
      <h1 className="text-display">{s.genericTitle}</h1>
      <p className="mt-3 max-w-prose text-ink">{s.genericBody}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={reset}>{s.retry}</Button>
        <ButtonLink href={routes.home(locale)} variant="secondary">{s.goHome}</ButtonLink>
      </div>
    </div>
  );
}
