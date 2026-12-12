import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSearchText, searchMenuProducts } from "./menuSearch.js";

const CATEGORIES = [
  { id: "cat-beb", name: "Bebidas" },
  { id: "cat-mer", name: "Meriendas/Desayunos" },
  { id: "cat-tacc", name: "Sin TACC" },
  { id: "cat-com", name: "Comidas" },
];

const PRODUCTS = [
  {
    id: "beb-heineken",
    name: "Heineken 1L",
    category: "Bebidas",
    description: "Botella bien fría",
    available: true,
    order: 1,
  },
  {
    id: "beb-corona",
    name: "Corona 330ml",
    category: "Bebidas",
    description: "Porrón",
    available: true,
    order: 2,
  },
  {
    id: "beb-coca",
    name: "Coca Cola 500ml",
    category: "Bebidas",
    description: "Gaseosa",
    available: true,
    order: 3,
  },
  {
    id: "caf-cafe-leche",
    name: "Café con leche",
    category: "Meriendas/Desayunos",
    description: "Clásico cremoso",
    available: true,
    order: 1,
  },
  {
    id: "caf-lagrima",
    name: "Lágrima",
    category: "Meriendas/Desayunos",
    description: "Leche con un toque de café",
    available: true,
    order: 2,
  },
  {
    id: "tacc-brownie",
    name: "Brownie de Chocolate",
    category: "Sin TACC",
    publicCategories: ["cat-tacc"],
    description: "Apto celíacos",
    available: true,
    order: 1,
  },
  {
    id: "com-tostado",
    name: "Tostado de Jamón y Queso",
    category: "Comidas",
    description: "Pan de miga tostado",
    available: true,
    order: 1,
  },
];

test("normalizeSearchText quita tildes y normaliza espacios", () => {
  assert.equal(normalizeSearchText("  Café  Lágrima "), "cafe lagrima");
});

test("buscar 'cer' encuentra cervezas aunque el nombre sea solo la marca (Heineken, Corona)", () => {
  const results = searchMenuProducts(PRODUCTS, CATEGORIES, "cer");
  const ids = results.map((p) => p.id);
  assert.ok(ids.includes("beb-heineken"));
  assert.ok(ids.includes("beb-corona"));
  assert.ok(!ids.includes("beb-coca"));
});

test("buscar sin tildes ('cafe', 'lagrima') prioriza coincidencias en el nombre", () => {
  const cafeResults = searchMenuProducts(PRODUCTS, CATEGORIES, "cafe");
  assert.equal(cafeResults[0].id, "caf-cafe-leche");
  assert.ok(cafeResults.some((p) => p.id === "caf-lagrima"));

  const lagrimaResults = searchMenuProducts(PRODUCTS, CATEGORIES, "lagrima");
  assert.equal(lagrimaResults[0].id, "caf-lagrima");
});

test("buscar 'sin tacc' devuelve productos de esa categoría aunque no esté en el nombre", () => {
  const results = searchMenuProducts(PRODUCTS, CATEGORIES, "sin tacc");
  assert.deepEqual(
    results.map((p) => p.id),
    ["tacc-brownie"]
  );
});

test("buscar desde dentro de una categoría igualmente encuentra productos de toda la carta", () => {
  const results = searchMenuProducts(PRODUCTS, CATEGORIES, "tostado", {
    activeCategory: CATEGORIES[1], // Meriendas/Desayunos
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "com-tostado");
});
