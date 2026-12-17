import assert from "node:assert/strict";
import test from "node:test";

const { defaultBuyableColor, defaultColorIndex, firstPhotoAngle, hasPhoto } = await import(
  "../lib/product-photos.ts"
);

const angles = ["front", "side-left", "back"];
const color = (name, images, stockQuantity = 1) => ({
  name,
  stockQuantity,
  images: { front: null, "side-left": null, back: null, ...images },
});

const black = color("Black", {});
const coffee = color("Coffee", { back: "coffee-back.webp" });
const tan = color("Tan", { front: "tan-front.webp" });

test("opens on the first photographed colour, not the first colour", () => {
  assert.equal(defaultColorIndex([black, coffee, tan], angles), 1);
});

test("falls back to the first colour when none is photographed", () => {
  assert.equal(defaultColorIndex([black, color("Brown", {})], angles), 0);
  assert.equal(defaultColorIndex([], angles), 0);
});

test("a photo outside the product's views does not count", () => {
  const laces = color("Laces only", { laces: "laces.webp" });
  assert.equal(hasPhoto(laces, angles), false);
});

test("finds the first photographed view in the product's order", () => {
  assert.equal(firstPhotoAngle(coffee, angles), "back");
  assert.equal(firstPhotoAngle(black, angles), undefined);
});

test("sells an in-stock photographed colour, else any in-stock colour", () => {
  assert.equal(defaultBuyableColor([black, coffee], angles), coffee);
  assert.equal(defaultBuyableColor([black, color("Coffee", { back: "c.webp" }, 0)], angles), black);
  assert.equal(defaultBuyableColor([color("Gone", {}, 0)], angles), undefined);
});
