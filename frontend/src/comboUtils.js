export function isCoffeeOption(optionName) {
  if (!optionName) return false;
  const n = String(optionName).toLowerCase();
  if (
    n.includes("té") ||
    n.includes("te") ||
    n.includes("mate") ||
    n.includes("jugo") ||
    n.includes("chocolatada")
  ) {
    return false;
  }
  return (
    n.includes("caf") ||
    n.includes("cortado") ||
    n.includes("leche") ||
    n.includes("lágrima") ||
    n.includes("lagrima") ||
    n.includes("jarrito") ||
    n.includes("capuchino") ||
    n.includes("submarino") ||
    n.includes("expreso") ||
    n.includes("espresso") ||
    n.includes("americano")
  );
}

export function createEmptyComboUnit(comboSteps = []) {
  const selections = {};
  for (const step of comboSteps) {
    if (step.type === "multiple") {
      selections[step.id] = [];
    } else {
      selections[step.id] = step.options?.length === 1 ? step.options[0] : "";
    }
  }
  return {
    selections,
    upgradeCoffee: false,
    notes: "",
  };
}

export function cloneComboUnit(unit) {
  const selections = {};
  for (const [k, v] of Object.entries(unit?.selections || {})) {
    selections[k] = Array.isArray(v) ? [...v] : v;
  }
  return {
    selections,
    upgradeCoffee: Boolean(unit?.upgradeCoffee),
    notes: unit?.notes || "",
  };
}

export function hasAnyCoffeeSelection(selections = {}) {
  return Object.values(selections).some(
    (v) => typeof v === "string" && isCoffeeOption(v)
  );
}

export function getMissingComboStep(comboSteps = [], selections = {}) {
  return (
    comboSteps.find((step) => {
      if (!step.required) return false;
      const val = selections[step.id];
      if (step.type === "multiple") {
        const min = step.min || step.max || 1;
        return !val || val.length < min;
      }
      return !val || !String(val).trim();
    }) || null
  );
}

export function resizeComboUnits(units, newQty, comboSteps, allSame = false) {
  const safeQty = Math.max(1, Math.min(99, Number(newQty) || 1));
  const current = Array.isArray(units) && units.length > 0
    ? units
    : [createEmptyComboUnit(comboSteps)];

  if (safeQty <= current.length) {
    return current.slice(0, safeQty);
  }

  const next = [...current];
  while (next.length < safeQty) {
    next.push(
      allSame
        ? cloneComboUnit(current[0])
        : createEmptyComboUnit(comboSteps)
    );
  }
  return next;
}

export function syncAllComboUnits(units, sourceIdx = 0) {
  if (!Array.isArray(units) || units.length <= 1) return units;
  const template = units[sourceIdx] || units[0];
  return units.map(() => cloneComboUnit(template));
}

export function buildComboCartItems({
  product,
  comboSteps,
  comboUnits,
  defaultSize,
  baseUnitPrice,
  isCoffeeUpgradeEnabled,
  coffeeUpgradePrice,
  coffeeUpgradeLabel,
  selectedPrep = "",
  moneyFn,
}) {
  const merged = [];

  for (const unitObj of comboUnits) {
    const unitUpgrade = Boolean(
      unitObj.upgradeCoffee &&
        isCoffeeUpgradeEnabled &&
        hasAnyCoffeeSelection(unitObj.selections)
    );
    const summaryParts = [];
    for (const step of comboSteps) {
      const val = unitObj.selections?.[step.id];
      if (Array.isArray(val) && val.length > 0) {
        const counts = {};
        val.forEach((v) => {
          counts[v] = (counts[v] || 0) + 1;
        });
        const str = Object.entries(counts)
          .map(([k, c]) => (c > 1 ? `${c}x ${k}` : k))
          .join(", ");
        summaryParts.push(`${step.title}: ${str}`);
      } else if (val) {
        const isCoffee = isCoffeeOption(val);
        const displayVal = isCoffee && unitUpgrade ? `${val} (GRANDE)` : val;
        summaryParts.push(`${step.title}: ${displayVal}`);
      }
    }

    const comboSummary = summaryParts.join(" · ");
    let extraNote = (unitObj.notes || "").trim();
    if (selectedPrep) {
      extraNote = extraNote ? `${selectedPrep} | ${extraNote}` : selectedPrep;
    }
    const comboFinalNotes = [comboSummary, extraNote].filter(Boolean).join(" | ");

    const comboExtras = unitUpgrade
      ? [`${coffeeUpgradeLabel} (+${moneyFn(coffeeUpgradePrice)})`]
      : [];

    const itemPrice =
      Number(baseUnitPrice) + (unitUpgrade ? Number(coffeeUpgradePrice) : 0);

    const candidate = {
      productId: product.id,
      name: product.name,
      size: defaultSize || product.sizes?.[0]?.name || "",
      flavors: [],
      extras: comboExtras,
      preparation: selectedPrep,
      comboSelections: unitObj.selections,
      upgradeCoffee: unitUpgrade,
      notes: comboFinalNotes,
      quantity: 1,
      unitPrice: itemPrice,
    };

    const existing = merged.find(
      (m) =>
        m.productId === candidate.productId &&
        m.size === candidate.size &&
        JSON.stringify(m.extras) === JSON.stringify(candidate.extras) &&
        m.notes === candidate.notes &&
        m.preparation === candidate.preparation &&
        m.unitPrice === candidate.unitPrice
    );

    if (existing) {
      existing.quantity += 1;
    } else {
      merged.push(candidate);
    }
  }

  return merged;
}
