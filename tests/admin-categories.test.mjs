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
  let update;
  const actions = load("lib/actions/categories.ts", {
    "@/lib/storefront-cache": { storefrontCache: { categories: {}, catalogue: {} } },
    "next/cache": { revalidatePath() {}, updateTag() {} },
    "@/lib/validation": load("lib/validation.ts", { zod: { z } }),
    "@/lib/supabase/guards": guard,
    "@/lib/categories-api": {
      async getAllCategories() {
        if (!rows) throw new Error("Database unavailable");
        return rows;
      },
      async updateCategory(id, fields) {
        update = { id, fields };
        return { ok: true };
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
  await actions.updateCategoryAction("child", { name: "Footwear", displayOrder: 2, parentId: null, isActive: true });
  assert.deepEqual(update, { id: "child", fields: { name: "Footwear", displayOrder: 2 } });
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
