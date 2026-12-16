"use client";

import { LayoutGrid, Table2 } from "lucide-react";
import { useSyncExternalStore } from "react";

export type ProductViewMode = "table" | "grid";

const STORAGE_KEY = "pedigree.admin.products.view";

/* Every hook instance in this tab hears a change made by another. */
const listeners = new Set<() => void>();

/* Set only when storage refuses to write, so the switch still works for this visit. */
let unsaved: ProductViewMode | null = null;

function readView(): ProductViewMode {
  if (unsaved) return unsaved;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "grid" ? "grid" : "table";
  } catch {
    /* Storage can be blocked (private mode, a strict policy): use the default. */
    return "table";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  /* Another tab changing the choice. */
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The product list's layout, remembered in localStorage.
 *
 * The server always renders the table, the default, because it cannot read
 * localStorage; a saved "grid" takes over as soon as the page hydrates.
 */
export function useProductView(): [ProductViewMode, (view: ProductViewMode) => void] {
  const view = useSyncExternalStore(subscribe, readView, () => "table" as const);

  const setView = (next: ProductViewMode) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      unsaved = null;
    } catch {
      unsaved = next;
    }
    listeners.forEach((listener) => listener());
  };

  return [view, setView];
}

const OPTIONS: { value: ProductViewMode; label: string; Icon: typeof Table2 }[] = [
  { value: "table", label: "Table", Icon: Table2 },
  { value: "grid", label: "Grid", Icon: LayoutGrid },
];

export function ProductViewToggle({
  view,
  onChange,
}: {
  view: ProductViewMode;
  onChange: (view: ProductViewMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Layout"
      className="inline-flex shrink-0 gap-1 rounded-md border border-border bg-card p-1"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = view === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(value)}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              active ? "bg-primary text-background" : "text-muted hover:bg-primary/8 hover:text-foreground"
            }`}
          >
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
