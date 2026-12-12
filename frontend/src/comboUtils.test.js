import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyComboUnit,
  resizeComboUnits,
  syncAllComboUnits,
  getMissingComboStep,
  hasAnyCoffeeSelection,
  buildComboCartItems,
} from "./comboUtils.js";

const COMBO_STEPS = [
  {
    id: "infusion",
    title: "Elegí tu Infusión",
    type: "single",
    required: true,
    options: ["Café", "Café con leche", "Lágrima", "Té"],
  },
  {
    id: "panaderia",
    title: "Elegí Panadería",
    type: "multiple",
    required: true,
    min: 2,
    max: 2,
    options: ["Medialuna", "Criollo"],
  },
];

const COMBO_PRODUCT = {
  id: "combo-nanifer",
  name: "Combo NaniFer",
  price: 10000,
  sizes: [{ name: "Único", salePrice: 10000 }],
};

const fakeMoney = (n) => `$${Number(n).toLocaleString("es-AR")}`;

test("crea unidades independientes al subir cantidad de 1 a 3", () => {
  const initial = [createEmptyComboUnit(COMBO_STEPS)];
  initial[0].selections.infusion = "Café con leche";
  initial[0].selections.panaderia = ["Medialuna", "Medialuna"];

  const resized = resizeComboUnits(initial, 3, COMBO_STEPS, false);
  assert.equal(resized.length, 3);
  assert.equal(resized[0].selections.infusion, "Café con leche");
  assert.equal(resized[1].selections.infusion, "");
  assert.equal(resized[2].selections.infusion, "");

  assert.equal(getMissingComboStep(COMBO_STEPS, resized[0].selections), null);
  assert.equal(getMissingComboStep(COMBO_STEPS, resized[1].selections)?.id, "infusion");
});

test("arma 3 combos distintos en 3 líneas separadas con upgrade de café solo en uno", () => {
  const units = [
    {
      selections: { infusion: "Lágrima", panaderia: ["Medialuna", "Medialuna"] },
      upgradeCoffee: false,
      notes: "sin azúcar",
    },
    {
      selections: { infusion: "Café con leche", panaderia: ["Criollo", "Criollo"] },
      upgradeCoffee: true,
      notes: "",
    },
    {
      selections: { infusion: "Café", panaderia: ["Medialuna", "Criollo"] },
      upgradeCoffee: false,
      notes: "",
    },
  ];

  const items = buildComboCartItems({
    product: COMBO_PRODUCT,
    comboSteps: COMBO_STEPS,
    comboUnits: units,
    defaultSize: "Único",
    baseUnitPrice: 10000,
    isCoffeeUpgradeEnabled: true,
    coffeeUpgradePrice: 500,
    coffeeUpgradeLabel: "Café Grande",
    moneyFn: fakeMoney,
  });

  assert.equal(items.length, 3);
  assert.equal(items[0].quantity, 1);
  assert.equal(items[0].unitPrice, 10000);
  assert.match(items[0].notes, /Lágrima/);
  assert.match(items[0].notes, /sin azúcar/);

  // Solo el Combo 2 tiene el upgrade de Café Grande
  assert.equal(items[1].quantity, 1);
  assert.equal(items[1].unitPrice, 10500);
  assert.equal(items[1].upgradeCoffee, true);
  assert.deepEqual(items[1].extras, ["Café Grande (+$500)"]);
  assert.match(items[1].notes, /Café con leche \(GRANDE\)/);

  assert.equal(items[2].quantity, 1);
  assert.equal(items[2].unitPrice, 10000);
  assert.deepEqual(items[2].extras, []);
});

test("agrupa automáticamente los combos idénticos y separa el distinto", () => {
  const units = [
    {
      selections: { infusion: "Lágrima", panaderia: ["Medialuna", "Medialuna"] },
      upgradeCoffee: false,
      notes: "",
    },
    {
      selections: { infusion: "Lágrima", panaderia: ["Medialuna", "Medialuna"] },
      upgradeCoffee: false,
      notes: "",
    },
    {
      selections: { infusion: "Café", panaderia: ["Medialuna", "Medialuna"] },
      upgradeCoffee: false,
      notes: "",
    },
  ];

  const items = buildComboCartItems({
    product: COMBO_PRODUCT,
    comboSteps: COMBO_STEPS,
    comboUnits: units,
    defaultSize: "Único",
    baseUnitPrice: 10000,
    isCoffeeUpgradeEnabled: true,
    coffeeUpgradePrice: 500,
    coffeeUpgradeLabel: "Café Grande",
    moneyFn: fakeMoney,
  });

  assert.equal(items.length, 2);
  assert.equal(items[0].quantity, 2);
  assert.match(items[0].notes, /Lágrima/);
  assert.equal(items[1].quantity, 1);
  assert.match(items[1].notes, /Café/);
});

test("sincroniza todos los combos al activar 'Todos los combos iguales' y los fusiona en 1 ítem", () => {
  const units = resizeComboUnits([createEmptyComboUnit(COMBO_STEPS)], 3, COMBO_STEPS, false);
  units[0].selections.infusion = "Café con leche";
  units[0].selections.panaderia = ["Criollo", "Criollo"];

  const synced = syncAllComboUnits(units, 0);
  assert.equal(synced.length, 3);
  assert.equal(synced[1].selections.infusion, "Café con leche");
  assert.deepEqual(synced[2].selections.panaderia, ["Criollo", "Criollo"]);

  // Clonar no debe compartir referencias
  synced[1].selections.panaderia.push("Medialuna");
  assert.deepEqual(synced[0].selections.panaderia, ["Criollo", "Criollo"]);

  const items = buildComboCartItems({
    product: COMBO_PRODUCT,
    comboSteps: COMBO_STEPS,
    comboUnits: syncAllComboUnits(units, 0),
    defaultSize: "Único",
    baseUnitPrice: 10000,
    isCoffeeUpgradeEnabled: true,
    coffeeUpgradePrice: 500,
    coffeeUpgradeLabel: "Café Grande",
    moneyFn: fakeMoney,
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].quantity, 3);
});

test("mantiene detección de café aunque otro paso sea panadería", () => {
  assert.equal(
    hasAnyCoffeeSelection({ infusion: "Café con leche", otro: "Tostadas" }),
    true
  );
  assert.equal(
    hasAnyCoffeeSelection({ infusion: "Té", otro: "Tostadas" }),
    false
  );
});
