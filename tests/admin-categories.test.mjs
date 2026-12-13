import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { jsx } from "react/jsx-runtime";
import { z } from "zod";

function load(path, modules) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (name) => {
    assert.ok(Object.hasOwn(modules, name), `Unexpected dependency ${name}`);
    return modules[name];
  });
  return exports;
}

test("the category page uses the database role and distinguishes empty and failed reads", async (t) => {
  t.mock.method(console, "error", () => {});
  const owner = { email: "owner@example.test", role: "authenticated" };
  let user = owner;
  let role = "owner";
  let rows = [{ id: "child", parentId: "parent", isActive: false }];
  const guard = load("lib/supabase/guards.ts", {
    "server-only": {},
    "next/navigation": {
      redirect(path) {
        throw Object.assign(new Error(path), { digest: "NEXT_REDIRECT" });
      },
    },
    "@/lib/supabase/server": {
      createClient: () => ({
        auth: { getUser: async () => ({ data: { user } }) },
        from: () => ({
          select(column) {
            return { eq: () => ({ single: async () => ({ data: { [column]: column === "role" ? role : owner[column] } }) }) };
          },
        }),
      }),
    },
  });
  const original = { id: "child", name: "Shoes", slug: "shoes", parentId: "parent", displayOrder: 1, isActive: false };
  const invalidations = [];
  let update;
  let writeError;
  const actions = load("lib/actions/categories.ts", {
    "@/lib/storefront-cache": { storefrontCache: { categories: { tag: "categories" }, catalogue: { tag: "catalogue" } } },
    "next/cache": {
      revalidatePath(...args) { invalidations.push(args); },
      updateTag(tag) { invalidations.push(tag); },
    },
    "@/lib/validation": load("lib/validation.ts", { zod: { z } }),
    "@/lib/supabase/guards": guard,
    "@/lib/categories-api": {
      async getAllCategories() {
        if (!rows) throw new Error("Database unavailable");
        return rows;
      },
      async updateCategory(id, fields) {
        update = { id, fields };
        if (writeError) return { ok: false, error: writeError };
        return { ok: true, category: { ...original, ...fields } };
      },
    },
  });
  const CategoriesList = () => null;
  const { default: Page } = load("app/(admin)/admin/categories/page.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@/lib/actions/categories": actions,
    "@/components/admin/CategoriesList": { CategoriesList },
  });

  assert.deepEqual((await Page()).props.initialCategories, rows);
  const saved = await actions.updateCategoryAction("child", {
    name: "Footwear", displayOrder: 2, slug: "new-slug", parentId: null, isActive: true,
  });
  assert.deepEqual(saved, { ok: true, data: { ...original, name: "Footwear", displayOrder: 2 } });
  assert.deepEqual(invalidations, ["categories", "catalogue", ["/admin/categories"], ["/(shop)", "layout"], ["/sitemap.xml"]]);
  assert.deepEqual(update, { id: "child", fields: { name: "Footwear", displayOrder: 2 } });
  writeError = "Category update rejected";
  invalidations.length = 0;
  assert.deepEqual(await actions.updateCategoryAction("child", { name: "Footwear", displayOrder: 2 }), {
    ok: false, error: writeError,
  });
  assert.deepEqual(invalidations, []);
  assert.match((await actions.updateCategoryAction("child", { name: " ", displayOrder: 2 })).error, /name/i);
  rows = [];
  assert.deepEqual((await Page()).props.initialCategories, []);
  rows = null;
  assert.match(JSON.stringify((await Page()).props), /Categories could not load/);
  role = "worker";
  await assert.rejects(Page, /insufficient_role/);
  await assert.rejects(actions.updateCategoryAction("child", {}), /insufficient_role/);
  user = null;
  await assert.rejects(Page, /\/admin\/login/);
});

test("category persistence updates only the selected row's name and display order", async () => {
  const row = {
    id: "child", name: "Footwear", slug: "shoes", parent_id: "parent",
    display_order: 2, is_active: false,
  };
  const operations = [];
  const { updateCategory } = load("lib/categories-api.ts", {
    react: { cache: (read) => read },
    "@/lib/supabase/public": {},
    "@/lib/supabase/admin": {
      createAdminClient: () => ({
        from(table) {
          operations.push(["from", table]);
          return {
            update(values) { operations.push(["update", values]); return this; },
            eq(column, value) { operations.push(["eq", column, value]); return this; },
            select() { return this; },
            async single() { return { data: row, error: null }; },
          };
        },
      }),
    },
  });
  const result = await updateCategory("child", { name: "Footwear", displayOrder: 2 });
  assert.deepEqual(operations, [
    ["from", "categories"], ["update", { name: "Footwear", display_order: 2 }], ["eq", "id", "child"],
  ]);
  assert.deepEqual(result, {
    ok: true,
    category: { id: "child", name: "Footwear", slug: "shoes", parentId: "parent", displayOrder: 2, isActive: false },
  });
});
