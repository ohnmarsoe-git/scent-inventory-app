import Link from "next/link";

import { btnPrimaryClass } from "@/lib/ui";

type PageHeaderProps = {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
  backHref?: string;
  backLabel?: string;
  children?: React.ReactNode;
};

export function PageHeader({
  title,
  description,
  actionHref,
  actionLabel,
  backHref,
  backLabel = "Back",
  children,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {backHref ? (
          <Link
            href={backHref}
            className="mb-2 inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-ink sm:min-h-0"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3 5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {backLabel}
          </Link>
        ) : null}
        <h1 className="text-ink">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-[65ch] text-sm text-muted">{description}</p>
        ) : null}
      </div>
      {children || (actionHref && actionLabel) ? (
        <div className="flex shrink-0 flex-wrap gap-2">
          {children}
          {actionHref && actionLabel ? (
            <Link href={actionHref} className={btnPrimaryClass}>
              {actionLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
