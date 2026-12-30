"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { fieldClass } from "@/lib/ui";

type ScentOption = {
  perfume_id: string;
  label: string;
  ml_on_hand: number;
};

type ScentPickerProps = {
  options: ScentOption[];
  value: string;
  onChange: (perfumeId: string) => void;
  label: string;
  /** Scents already used on other lines of this order. */
  usedIds?: string[];
  autoOpen?: boolean;
  inputId?: string;
};

type Row = ScentOption & { brand: string; name: string; search: string };

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function splitLabel(label: string) {
  const at = label.indexOf(" \u2014 ");
  return at > 0
    ? { brand: label.slice(0, at), name: label.slice(at + 3) }
    : { brand: "", name: label };
}

function formatMl(ml: number) {
  return String(Math.round(ml * 100) / 100);
}

function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const lower = text.toLowerCase();
  const marks = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    for (let at = lower.indexOf(term); at !== -1; at = lower.indexOf(term, at + term.length)) {
      marks.fill(true, at, at + term.length);
    }
  }
  const parts: Array<{ text: string; on: boolean }> = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.on === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], on: marks[i] });
  }
  return (
    <>
      {parts.map((part, i) =>
        part.on ? (
          <mark key={i} className="bg-transparent font-semibold text-accent-deep underline decoration-2 underline-offset-2">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function ScentPicker({
  options,
  value,
  onChange,
  label,
  usedIds = [],
  autoOpen = false,
  inputId,
}: ScentPickerProps) {
  const id = useId();
  const listId = `${id}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [active, setActive] = useState(0);

  const rows = useMemo<Row[]>(
    () =>
      options.map((option) => ({
        ...option,
        ...splitLabel(option.label),
        search: normalize(option.label),
      })),
    [options],
  );
  const brands = useMemo(
    () => [...new Set(rows.map((row) => row.brand).filter(Boolean))],
    [rows],
  );
  const selected = rows.find((row) => row.perfume_id === value);
  const terms = useMemo(() => normalize(query).split(" ").filter(Boolean), [query]);

  const results = useMemo(() => {
    const matches = rows.filter(
      (row) =>
        (!brand || row.brand === brand) &&
        terms.every((term) => row.search.includes(term)),
    );
    if (!terms.length) return matches;
    const score = (row: Row) => {
      const name = normalize(row.name);
      const words = row.search.split(" ");
      if (name.startsWith(terms.join(" "))) return 0;
      if (terms.every((term) => words.some((word) => word.startsWith(term)))) return 1;
      return 2;
    };
    return matches
      .map((row, index) => ({ row, index, rank: score(row) }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.row);
  }, [rows, brand, terms]);

  const grouped = !terms.length && !brand && brands.length > 1;
  const activeIndex = Math.min(active, Math.max(0, results.length - 1));
  const activeRow = results[activeIndex];

  function openList() {
    if (open) return;
    setQuery("");
    setBrand("");
    setActive(Math.max(0, rows.findIndex((row) => row.perfume_id === value)));
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery("");
    setBrand("");
  }

  function choose(row: Row) {
    if (row.perfume_id !== value) onChange(row.perfume_id);
    close();
    if (window.matchMedia("(pointer: coarse)").matches) inputRef.current?.blur();
  }

  useEffect(() => {
    if (autoOpen) inputRef.current?.focus();
  }, [autoOpen]);

  useEffect(() => {
    if (!open || !inputRef.current) return;
    const top = inputRef.current.getBoundingClientRect().top;
    const room = window.innerHeight - top;
    if (room < 520) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: Math.max(0, top - 96), behavior: still ? "auto" : "smooth" });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    if (!list || !item) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop + 28) list.scrollTop = Math.max(0, top - 28);
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [open, activeIndex, results]);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return openList();
      if (!results.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!open) openList();
      else if (activeRow) choose(activeRow);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Tab" && open) {
      close();
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        if (!rootRef.current?.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <div className="relative">
        <svg
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeRow ? `${id}-${activeRow.perfume_id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className={`${fieldClass} truncate pl-9 pr-20 font-medium`}
          placeholder={open ? "Search brand or scent" : "Choose a scent"}
          value={open ? query : (selected?.label ?? "")}
          onFocus={openList}
          onClick={openList}
          onChange={(event) => {
            const next = event.target.value;
            const shown = selected?.label ?? "";
            setOpen(true);
            setQuery(
              open
                ? next
                : next.startsWith(shown)
                  ? next.slice(shown.length)
                  : "",
            );
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {!open && selected ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted">
            {formatMl(selected.ml_on_hand)} ml
          </span>
        ) : null}
      </div>

      {open ? (
        <div
          className="mt-1 overflow-hidden rounded-card bg-field ring-1 ring-rule-2 md:absolute md:inset-x-0 md:z-[var(--z-dropdown)] md:shadow-float"
          onMouseDown={(event) => event.preventDefault()}
        >
          {brands.length > 1 ? (
            <div
              role="group"
              aria-label="Filter by brand"
              className="flex gap-1.5 overflow-x-auto border-b border-rule p-2"
            >
              {["", ...brands].map((name) => (
                <button
                  key={name || "all"}
                  type="button"
                  tabIndex={-1}
                  aria-pressed={brand === name}
                  className={`min-h-8 shrink-0 whitespace-nowrap rounded-control border px-2.5 text-xs font-medium transition-colors ${
                    brand === name
                      ? "border-ink bg-ink text-paper"
                      : "border-rule-2 bg-paper text-ink-2 hover:bg-paper-2"
                  }`}
                  onClick={() => {
                    setBrand(name);
                    setActive(0);
                  }}
                >
                  {name || "All brands"}
                </button>
              ))}
            </div>
          ) : null}

          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Scents"
            className="relative max-h-72 overflow-y-auto overscroll-contain"
          >
            {results.map((row, index) => {
              const isSelected = row.perfume_id === value;
              const isActive = index === activeIndex;
              const showHeader =
                grouped && row.brand && results[index - 1]?.brand !== row.brand;
              return (
                <div key={row.perfume_id} role="presentation">
                  {showHeader ? (
                    <div
                      role="presentation"
                      className="sticky top-0 z-[var(--z-base)] bg-paper-2 px-3 py-1 text-xs font-semibold text-ink-2"
                    >
                      {row.brand}
                    </div>
                  ) : null}
                  <div
                    id={`${id}-${row.perfume_id}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-label={`${row.label}, ${formatMl(row.ml_on_hand)} ml`}
                    data-index={index}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 ${
                      isActive ? "bg-accent-wash" : ""
                    }`}
                    onMouseMove={() => {
                      if (!isActive) setActive(index);
                    }}
                    onClick={() => choose(row)}
                  >
                    <span className="w-4 shrink-0 text-accent-deep" aria-hidden="true">
                      {isSelected ? (
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                          <path d="m3 8.5 3 3 7-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink">
                        <Highlight text={row.name} terms={terms} />
                      </span>
                      {!grouped && !brand && row.brand ? (
                        <span className="block text-xs text-muted">
                          <Highlight text={row.brand} terms={terms} />
                        </span>
                      ) : null}
                    </span>
                    {usedIds.includes(row.perfume_id) ? (
                      <span className="tag shrink-0 bg-paper-3 text-ink-2">In order</span>
                    ) : null}
                    <span className="shrink-0 text-xs tabular-nums text-muted">
                      {formatMl(row.ml_on_hand)} ml
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {!results.length ? (
            <div className="px-3 py-4 text-sm text-muted" role="status">
              No scent matches “{query.trim()}”{brand ? ` in ${brand}` : ""}.
              {brand ? (
                <button
                  type="button"
                  tabIndex={-1}
                  className="ml-2 font-medium text-accent underline"
                  onClick={() => {
                    setBrand("");
                    setActive(0);
                  }}
                >
                  Search all brands
                </button>
              ) : null}
            </div>
          ) : (
            <p className="flex justify-between gap-3 border-t border-rule px-3 py-1.5 text-xs text-muted" role="status">
              <span className="tabular-nums">
                {results.length} of {rows.length} scents
              </span>
              <span className="hidden md:inline">Use the arrow keys and Enter</span>
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
