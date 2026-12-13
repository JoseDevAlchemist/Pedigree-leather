"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { createCategoryAction, updateCategoryAction } from "@/lib/actions/categories";
import { useToast } from "@/components/admin/Toast";
import type { Category } from "@/lib/types";

const secondaryButton = "inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";
const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-background hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";
const fieldClass = "mt-1 w-full rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function CategoriesList({ initialCategories }: { initialCategories: Category[] }) {
  const toast = useToast();
  const [categories, setCategories] = useState(initialCategories);
  const [editor, setEditor] = useState<{ category: Category | null } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function openEditor(category: Category | null, button: HTMLButtonElement) {
    trigger.current = button;
    setEditor({ category });
  }

  function closeEditor() {
    setEditor(null);
    trigger.current?.focus();
  }

  function handleSaved(category: Category) {
    setCategories((current) =>
      [...current.filter(({ id }) => id !== category.id), category].sort(
        (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
      ),
    );
    toast.success(editor?.category ? "Category updated" : "Category created", category.name);
    closeEditor();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-serif text-2xl font-semibold text-foreground">Categories</h2>
        <button
          type="button"
          aria-haspopup="dialog"
          className={primaryButton}
          onClick={(event) => openEditor(null, event.currentTarget)}
        >
          <Plus size={16} aria-hidden="true" />
          New category
        </button>
      </div>

      <div className="border-t border-border pt-6">
        <h3 className="mb-4 font-serif text-lg font-semibold text-foreground">
          All categories ({categories.length})
        </h3>
        {categories.length === 0 ? (
          <p className="text-sm text-muted">No categories yet. Select New category to add the first one.</p>
        ) : (
          <div
            role="region"
            aria-label="Category list"
            tabIndex={0}
            className="max-w-full overflow-x-auto rounded-xl border border-border bg-card"
          >
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-sm font-semibold text-muted">Name</th>
                  <th className="hidden px-4 py-3 text-sm font-semibold text-muted lg:table-cell">Slug</th>
                  <th className="hidden px-4 py-3 text-sm font-semibold text-muted lg:table-cell">Parent</th>
                  <th className="hidden px-4 py-3 text-sm font-semibold text-muted sm:table-cell">Order</th>
                  <th className="px-4 py-3 text-sm font-semibold text-muted">Status</th>
                  <th className="px-4 py-3 text-sm font-semibold text-muted text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {categories.map((cat) => {
                  const parent = categories.find((c) => c.id === cat.parentId);
                  return (
                    <tr key={cat.id} className="hover:bg-muted/30">
                      <td className="wrap-anywhere px-3 py-3 text-sm text-foreground sm:px-4">
                        {cat.name}
                      </td>
                      <td className="hidden break-all px-4 py-3 font-mono text-sm text-muted lg:table-cell">
                        /category/{cat.slug}
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-muted lg:table-cell">
                        {parent ? parent.name : "—"}
                      </td>
                      <td className="hidden px-4 py-3 text-sm text-muted sm:table-cell">
                        {cat.displayOrder}
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {cat.isActive ? (
                          <span className="text-xs font-medium text-accent">Active</span>
                        ) : (
                          <span className="text-xs font-medium text-muted">Inactive</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-right">
                        <button
                          type="button"
                          aria-label={`Edit ${cat.name}`}
                          aria-haspopup="dialog"
                          onClick={(event) => openEditor(cat, event.currentTarget)}
                          className={secondaryButton}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editor && (
        <CategoryEditor
          category={editor.category}
          categories={categories}
          onCancel={closeEditor}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

function CategoryEditor({
  category,
  categories,
  onCancel,
  onSaved,
}: {
  category: Category | null;
  categories: Category[];
  onCancel: () => void;
  onSaved: (category: Category) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const submission = useRef(false);
  const initialName = category?.name ?? "";
  const initialOrder = String(category?.displayOrder ?? 0);
  const [name, setName] = useState(initialName);
  const [displayOrder, setDisplayOrder] = useState(initialOrder);
  const [slug, setSlug] = useState("");
  const [parentId, setParentId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveUnconfirmed, setSaveUnconfirmed] = useState(false);
  const dirty = name !== initialName || displayOrder !== initialOrder || !!slug || !!parentId || !isActive;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function cancel() {
    if (submission.current) return;
    if (dirty && !window.confirm("Discard unsaved category changes?")) return;
    dialog.current?.close();
    onCancel();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submission.current || !dirty || saveUnconfirmed) return;
    submission.current = true;
    setSaving(true);
    setError("");

    const fields = { name, displayOrder: Number(displayOrder) };
    try {
      const result = category
        ? await updateCategoryAction(category.id, fields)
        : await createCategoryAction({ ...fields, slug, parentId: parentId || null, isActive });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      onSaved(result.data);
    } catch {
      setError("The save could not be confirmed. Close the editor and reload the list to check the category.");
      setSaveUnconfirmed(true);
    } finally {
      submission.current = false;
      setSaving(false);
    }
  }

  const parentName = categories.find(({ id }) => id === category?.parentId)?.name;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="category-editor-title"
      aria-describedby={category ? "category-editor-name" : undefined}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-background text-foreground backdrop:bg-black/45 md:left-auto md:w-[28rem] md:border-l md:border-border"
    >
      <form onSubmit={submit} className="flex h-full flex-col">
        <header className="border-b border-border px-5 py-5 sm:px-6">
          <h2 id="category-editor-title" className="font-serif text-2xl font-semibold">
            {category ? "Edit category" : "New category"}
          </h2>
          {category && (
            <p id="category-editor-name" className="mt-1 break-words text-sm text-muted">{category.name}</p>
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <fieldset disabled={saving || saveUnconfirmed} className="grid min-w-0 gap-4">
            <label className="block text-sm font-medium">
              Name
              <input className={fieldClass} required minLength={2} maxLength={80} value={name}
                onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="block text-sm font-medium">
              Display order
              <input className={fieldClass} required type="number" min={0} max={2147483647} step={1}
                value={displayOrder} onChange={(event) => setDisplayOrder(event.target.value)} />
            </label>
            {category ? (
              <dl className="grid gap-3 border-t border-border pt-4 text-sm">
                <div><dt className="font-medium">Slug</dt><dd className="break-all text-muted">{category.slug}</dd></div>
                <div><dt className="font-medium">Parent category</dt><dd className="break-words text-muted">{parentName ?? (category.parentId ? "Parent unavailable" : "None")}</dd></div>
                <div><dt className="font-medium">Status</dt><dd className="text-muted">{category.isActive ? "Active" : "Inactive"}</dd></div>
              </dl>
            ) : (
              <>
                <label className="block text-sm font-medium">
                  Slug
                  <input className={fieldClass} required value={slug} onChange={(event) => setSlug(event.target.value)} />
                </label>
                <label className="block text-sm font-medium">
                  Parent category
                  <select className={fieldClass} value={parentId} onChange={(event) => setParentId(event.target.value)}>
                    <option value="">None</option>
                    {categories.filter(({ parentId }) => !parentId).map(({ id, name }) => (
                      <option key={id} value={id}>{name}</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
                  Active (visible in shop)
                </label>
              </>
            )}
          </fieldset>
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
          <button type="button" className={secondaryButton} onClick={cancel} disabled={saving}>Cancel</button>
          <button type="submit" className={primaryButton} disabled={saving || !dirty || saveUnconfirmed}>
            {saving ? "Saving…" : category ? "Save Changes" : "Create category"}
          </button>
          <span className="sr-only" role="status">{saving ? "Saving category" : ""}</span>
        </footer>
      </form>
    </dialog>
  );
}
