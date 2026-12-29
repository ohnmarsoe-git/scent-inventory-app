"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { fieldClass, PERFUME_GENDER_LABELS } from "@/lib/ui";

type SearchFilterProps = {
  placeholder?: string;
  showArchivedToggle?: boolean;
  showOutOfStockToggle?: boolean;
  showGenderFilter?: boolean;
};

export function SearchFilter({
  placeholder = "Search…",
  showArchivedToggle = true,
  showOutOfStockToggle = false,
  showGenderFilter = false,
}: SearchFilterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const qParam = searchParams.get("q") ?? "";
  const genderParam = searchParams.get("gender") ?? "";
  const archived = searchParams.get("archived") === "1";
  const outOfStock = searchParams.get("stock") === "out";
  const [q, setQ] = useState(qParam);

  function hrefFor(params: URLSearchParams) {
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  useEffect(() => {
    setQ(qParam);
  }, [qParam]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (q === qParam) return;
      const params = new URLSearchParams(searchParams.toString());
      if (q) params.set("q", q);
      else params.delete("q");
      params.delete("page");
      startTransition(() => {
        router.push(hrefFor(params));
      });
    }, 280);
    return () => window.clearTimeout(handle);
  }, [q, qParam, router, pathname, searchParams]);

  function updateParam(key: string, enabled: boolean, value = "1") {
    const params = new URLSearchParams(searchParams.toString());
    if (enabled) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    startTransition(() => {
      router.push(hrefFor(params));
    });
  }

  function setGender(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("gender", value);
    else params.delete("gender");
    params.delete("page");
    startTransition(() => {
      router.push(hrefFor(params));
    });
  }

  return (
    <div role="search" className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
      <input
        type="search"
        value={q}
        placeholder={placeholder}
        enterKeyHint="search"
        aria-label={placeholder}
        className={`${fieldClass} sm:max-w-sm`}
        onChange={(e) => setQ(e.target.value)}
        aria-busy={pending}
      />
      {showGenderFilter ? (
        <label className="flex min-h-[var(--control-h)] items-center gap-2 text-sm text-ink-2">
          <span className="sr-only">Gender</span>
          <select
            className={`${fieldClass} w-auto min-w-[9rem]`}
            value={genderParam}
            onChange={(e) => setGender(e.target.value)}
            aria-label="Filter by gender"
          >
            <option value="">All genders</option>
            {Object.entries(PERFUME_GENDER_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {showArchivedToggle ? (
        <label className="flex min-h-[var(--control-h)] items-center gap-2 text-sm text-ink-2">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={archived}
            onChange={(e) => updateParam("archived", e.target.checked)}
          />
          Archived only
        </label>
      ) : null}
      {showOutOfStockToggle ? (
        <label className="flex min-h-[var(--control-h)] items-center gap-2 text-sm text-ink-2">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={outOfStock}
            onChange={(e) =>
              updateParam("stock", e.target.checked, "out")
            }
          />
          Out of stock
        </label>
      ) : null}
    </div>
  );
}
