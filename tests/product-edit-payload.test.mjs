import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (id) => imports[id] ?? require(id));
  return exports;
}

const angles = load("lib/angles.ts");
const { inlineEditFor, productEditPayload, savedPhotoSlots } = load("lib/product-edit.ts", { "@/lib/angles": angles });
const { productEditSchema } = load("lib/validation.ts");

const COLOUR = "6f9b2a4e-1c3d-4e5f-8a9b-0c1d2e3f4a5b";
const OTHER = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

function product(overrides = {}) {
  return {
    id: "0e1f2a3b-4c5d-4e6f-8a7b-9c0d1e2f3a4b",
    name: "The Weekday Tote",
    slug: "the-weekday-tote",
    description: "Full-grain leather tote.",
    category: "bag",
    categoryId: null,
    basePrice: 14500,
    basePriceUsd: null,
    discountPercent: 10,
    featured: false,
    active: true,
    barcode: "LB-532",
    publishToPos: true,
    isWebsitePublished: true,
    totalStock: 3,
    stockTrackingMode: "color",
    createdAt: "2026-01-01T00:00:00Z",
    angles: ["back", "front"],
    colors: [
      { id: COLOUR, name: "Tan", hex: "#A0522D", stockQuantity: 2, images: { back: "https://x.test/b.webp", front: "https://x.test/f.webp" } },
      { id: OTHER, name: "Black", hex: "#111111", stockQuantity: 1, images: { back: null, front: null } },
    ],
    editSnapshot: {
      product: [],
      colors: [
        { id: COLOUR, name: "Tan", hex: "#A0522D", order: 0, images: [
          { id: "i1", angle: "front", url: "https://x.test/f.webp", order: 1 },
          { id: "i2", angle: "back", url: "https://x.test/b.webp", order: 0 },
        ] },
        { id: OTHER, name: "Black", hex: "#111111", order: 1, images: [] },
      ],
    },
    ...overrides,
  };
}

test("photo slots follow the saved order, and an unphotographed colour gets the defaults", () => {
  const item = product();
  assert.deepEqual(savedPhotoSlots(item, item.colors[0]), ["back", "front"]);
  assert.deepEqual(savedPhotoSlots(item, item.colors[1]), angles.categoryAngles("bag"));
});

test("an unchanged payload passes the edit form's schema and keeps every photo", () => {
  const parsed = productEditSchema.safeParse(productEditPayload(product()));
  assert.equal(parsed.success, true, parsed.error?.issues[0]?.message);
  assert.deepEqual(parsed.data.colors[0].images, [
    { angle: "back", url: "https://x.test/b.webp" },
    { angle: "front", url: "https://x.test/f.webp" },
  ]);
  assert.deepEqual(parsed.data.colors[1].images, []);
  assert.equal(parsed.data.colors[0].id, COLOUR);
  assert.equal(parsed.data.barcode, "LB-532");
});

test("the patch changes only the edited field", () => {
  const before = productEditPayload(product());
  const after = productEditPayload(product(), { name: "The Weekend Tote" });
  assert.equal(after.name, "The Weekend Tote");
  assert.deepEqual({ ...after, name: before.name }, before);
});

test("the form's rules still apply to an inline edit", () => {
  const short = productEditSchema.safeParse(productEditPayload(product(), { name: "X" }));
  assert.equal(short.success, false);

  const emptyActive = productEditSchema.safeParse(productEditPayload(product(), { description: "" }));
  assert.equal(emptyActive.success, false);
  assert.equal(emptyActive.error.issues[0].message, "Write a description before making this product active");

  const codeInSlug = productEditSchema.safeParse(
    productEditPayload(product({ slug: "lb-532-tote", isWebsitePublished: false }), { isWebsitePublished: true }),
  );
  assert.equal(codeInSlug.success, false);

  const negative = productEditSchema.safeParse(productEditPayload(product(), { basePrice: -1 }));
  assert.equal(negative.success, false);
});

test("the Website switch turned off only unpublishes: active and POS stay as saved", () => {
  for (const saved of [
    { active: true, publishToPos: true },
    { active: false, publishToPos: true },
    { active: true, publishToPos: false },
  ]) {
    const item = product(saved);
    const before = productEditSchema.parse(productEditPayload(item));
    const after = productEditSchema.parse(productEditPayload(item, inlineEditFor("published", false)));

    assert.deepEqual(inlineEditFor("published", false), { isWebsitePublished: false });
    assert.equal(after.isWebsitePublished, false);
    assert.equal(after.active, saved.active);
    assert.equal(after.publishToPos, saved.publishToPos);
    assert.deepEqual({ ...after, isWebsitePublished: before.isWebsitePublished }, before);
  }
});

test("the Website switch turned on publishes and switches the product on", () => {
  const after = productEditSchema.parse(
    productEditPayload(product({ active: false, isWebsitePublished: false, publishToPos: false }), inlineEditFor("published", true)),
  );
  assert.equal(after.isWebsitePublished, true);
  assert.equal(after.active, true);
  assert.equal(after.publishToPos, false);
});
