import React, { useState, useRef } from "react";
import { Modal } from "../components";
import { money, estimate, isIceCreamProduct, getIceCreamMaxFlavors, ASK_ICE_CREAM_FLAVORS, isIceCreamDipEligible } from "../domain";
import { useStore } from "../store";
import {
  isCoffeeOption,
  createEmptyComboUnit,
  cloneComboUnit,
  hasAnyCoffeeSelection,
  getMissingComboStep,
  resizeComboUnits,
  syncAllComboUnits,
  buildComboCartItems,
} from "../comboUtils";

export { isCoffeeOption };

export default function Product({ product: initialProduct, onClose, onAdd, manual = false }) {
  const { catalog } = useStore();
  const p = catalog.products.find(x => x.id === initialProduct.id) || initialProduct;
  const defaultSize =
    p.sizes?.find(s => s.available !== false && s.isDefault)?.name ||
    p.sizes?.find(s => s.available !== false && (s.name.toLowerCase().includes("entera") || (p.price != null && Number(s.salePrice) === Number(p.price))))?.name ||
    p.sizes?.find(s => s.available !== false)?.name ||
    p.sizes?.[0]?.name ||
    "";
  const [size, setSize] = useState(defaultSize);
  const [chosen, setChosen] = useState([]);
  const [extras, setExtras] = useState([]);
  const [notes, setNotes] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [flavorCounts, setFlavorCounts] = useState({});

  const isIceCream = isIceCreamProduct(p);
  const selectedSizeObj = p.sizes?.find((s) => s.name === size);
  const max = selectedSizeObj?.max;
  const iceCreamMax = max || getIceCreamMaxFlavors(p);

  const banoChocolateProduct = (catalog.products || []).find(
    (item) =>
      item.id === "hel-bano-chocolate" ||
      (item.name || "").toLowerCase().includes("baño de chocolate") ||
      (item.name || "").toLowerCase().includes("bano de chocolate")
  );
  const banoChocolatePrice = banoChocolateProduct?.price != null ? Number(banoChocolateProduct.price) : 0;
  const [chocolateDip, setChocolateDip] = useState(false);

  const prepOptions = p.preparationOptions || [];
  const [selectedPrep, setSelectedPrep] = useState(prepOptions.length === 1 ? prepOptions[0] : "");

  const isCombo = Boolean(p.comboConfig?.is_combo && p.comboConfig.steps?.length > 0);
  const comboSteps = isCombo ? p.comboConfig.steps : [];

  const upgradeConfig = p.comboConfig?.upgradeCoffee || {
    enabled: true,
    price: 500,
    label: "Café Grande",
  };
  const isCoffeeUpgradeEnabled = Boolean(isCombo && upgradeConfig.enabled !== false);
  const coffeeUpgradePrice = Number(upgradeConfig.price) || 500;
  const coffeeUpgradeLabel = (upgradeConfig.label || "Café Grande").trim();

  const [comboUnits, setComboUnits] = useState(() => [createEmptyComboUnit(comboSteps)]);
  const [activeComboIdx, setActiveComboIdx] = useState(0);
  const [allCombosSame, setAllCombosSame] = useState(false);
  const comboSwitcherRef = useRef(null);

  const safeComboIdx = Math.min(activeComboIdx, Math.max(0, comboUnits.length - 1));
  const activeComboUnit = comboUnits[safeComboIdx] || createEmptyComboUnit(comboSteps);
  const comboSelections = activeComboUnit.selections;
  const upgradeCoffee = Boolean(activeComboUnit.upgradeCoffee);

  const effectiveExtras = chocolateDip ? [...extras, "Baño de chocolate"] : extras;
  const extraPricesMap = { "Baño de chocolate": banoChocolatePrice };
  const baseUnit = estimate(p, size, effectiveExtras, extraPricesMap);
  const comboTotalPrice = isCombo
    ? comboUnits.reduce(
        (sum, u) =>
          sum +
          baseUnit +
          (u.upgradeCoffee && isCoffeeUpgradeEnabled && hasAnyCoffeeSelection(u.selections)
            ? coffeeUpgradePrice
            : 0),
        0
      )
    : baseUnit * quantity;
  const unit = baseUnit;
  const toggle = (v, list, set) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const productFlavors = p.flavorOptions || [];
  const requiresFlavorOption = !manual && productFlavors.length > 0;

  // Helper para detectar si la presentación elegida es un pack (ej: docena = 12, media docena = 6)
  const getPackUnits = (sizeObj) => {
    if (!sizeObj) return 1;
    if (sizeObj.max != null && Number(sizeObj.max) > 0) {
      return Number(sizeObj.max);
    }
    const sName = (sizeObj.name || "").toLowerCase();
    if (
      sName.includes("media docena") ||
      sName.includes("1/2 docena") ||
      sName.includes("1/2docena") ||
      sName.includes("6 u") ||
      sName.includes("6u")
    ) {
      return 6;
    }
    if (sName.includes("docena") || sName.includes("12 u") || sName.includes("12u")) {
      return 12;
    }
    const match = sName.match(/(\d+)\s*(u|un|unid|unidades)\b/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > 1) return n;
    }
    return 1;
  };

  const unitsPerPack = getPackUnits(selectedSizeObj);
  const isPack = unitsPerPack > 1;
  const totalUnitsNeeded = isPack ? unitsPerPack * quantity : quantity;
  const totalSelectedFlavors = Object.values(flavorCounts).reduce((a, b) => a + (b || 0), 0);

  const missingFlavorOption =
    requiresFlavorOption && totalSelectedFlavors < totalUnitsNeeded;

  const requiresIceCreamFlavors = ASK_ICE_CREAM_FLAVORS && !manual && !productFlavors.length && iceCreamMax;
  const missingIceCreamFlavors = requiresIceCreamFlavors && !chosen.length;
  const missingPreparation = !isCombo && prepOptions.length > 0 && !selectedPrep;

  const updateQuantity = (newQty) => {
    const q = Math.max(1, Math.min(99, newQty));
    setQuantity(q);
    if (isCombo) {
      const nextSame = q <= 1 ? false : allCombosSame;
      if (q <= 1 && allCombosSame) {
        setAllCombosSame(false);
      }
      setComboUnits((prev) => resizeComboUnits(prev, q, comboSteps, nextSame));
      setActiveComboIdx((idx) => Math.min(idx, q - 1));
    }
    const newNeeded = isPack ? unitsPerPack * q : q;
    if (totalSelectedFlavors > newNeeded) {
      setFlavorCounts({});
    }
  };

  const isMultiSize = Boolean(
    p.sizes &&
    p.sizes.length > 1 &&
    !isCombo &&
    !isIceCream &&
    !requiresFlavorOption &&
    !Boolean(!manual && !productFlavors.length && p.sizes.some(s => s.max && s.max > 0))
  );

  const [sizeCounts, setSizeCounts] = useState(() => {
    const init = {};
    if (p.sizes && p.sizes.length > 1) {
      p.sizes.forEach(s => {
        init[s.name] = (s.name === defaultSize) ? 1 : 0;
      });
    }
    return init;
  });

  const updateSizeCount = (sizeName, newCount) => {
    const c = Math.max(0, Math.min(99, newCount));
    setSizeCounts(prev => ({
      ...prev,
      [sizeName]: c
    }));
  };

  const totalMultiUnits = isMultiSize
    ? Object.values(sizeCounts).reduce((a, b) => a + (b || 0), 0)
    : quantity;

  const totalMultiPrice = isMultiSize
    ? Object.entries(sizeCounts).reduce(
        (sum, [sz, cnt]) => sum + (cnt || 0) * estimate(p, sz, extras),
        0
      )
    : unit * quantity;

  const updateActiveComboUnit = (updater) => {
    setComboUnits((prev) => {
      const targetIdx = Math.min(activeComboIdx, Math.max(0, prev.length - 1));
      const base = prev[targetIdx] || createEmptyComboUnit(comboSteps);
      const updated = updater(base);
      if (allCombosSame) {
        return prev.map(() => cloneComboUnit(updated));
      }
      return prev.map((u, i) => (i === targetIdx ? updated : u));
    });
  };

  const toggleAllCombosSame = () => {
    if (!allCombosSame) {
      setComboUnits((prev) => {
        const targetIdx = Math.min(activeComboIdx, Math.max(0, prev.length - 1));
        const activeHasAny = Object.values(prev[targetIdx]?.selections || {}).some((v) =>
          Array.isArray(v) ? v.length > 0 : Boolean(v)
        );
        const sourceIdx = activeHasAny ? targetIdx : 0;
        return syncAllComboUnits(prev, sourceIdx);
      });
      setActiveComboIdx(0);
      setAllCombosSame(true);
    } else {
      setAllCombosSame(false);
    }
  };

  const selectComboSingle = (stepId, opt) => {
    updateActiveComboUnit((u) => {
      const isDeselecting = u.selections[stepId] === opt;
      const nextVal = isDeselecting ? "" : opt;
      const nextSelections = { ...u.selections, [stepId]: nextVal };
      const stillHasCoffee = hasAnyCoffeeSelection(nextSelections);
      return {
        ...u,
        selections: nextSelections,
        upgradeCoffee: stillHasCoffee ? u.upgradeCoffee : false,
      };
    });
  };

  const toggleComboMultiple = (stepId, opt, max = 2) => {
    updateActiveComboUnit((u) => {
      const current = u.selections[stepId] || [];
      const count = current.filter((x) => x === opt).length;
      let nextList;
      if (current.length < max) {
        nextList = [...current, opt];
      } else if (count > 0) {
        const idx = current.lastIndexOf(opt);
        nextList = [...current];
        nextList.splice(idx, 1);
      } else {
        nextList = [...current.slice(1), opt];
      }
      return {
        ...u,
        selections: { ...u.selections, [stepId]: nextList },
      };
    });
  };

  const setActiveUpgradeCoffee = (nextVal) => {
    updateActiveComboUnit((u) => ({
      ...u,
      upgradeCoffee: Boolean(nextVal),
    }));
  };

  const setActiveComboNotes = (nextText) => {
    updateActiveComboUnit((u) => ({
      ...u,
      notes: nextText,
    }));
  };

  const activeMissingComboStep = isCombo
    ? getMissingComboStep(comboSteps, comboSelections)
    : null;

  const firstIncompleteComboIdx = isCombo
    ? comboUnits.findIndex((u) => Boolean(getMissingComboStep(comboSteps, u.selections)))
    : -1;

  const completedCombosCount = isCombo
    ? comboUnits.filter((u) => !getMissingComboStep(comboSteps, u.selections)).length
    : 0;

  const needsNextComboJump =
    isCombo &&
    quantity > 1 &&
    !allCombosSame &&
    !activeMissingComboStep &&
    firstIncompleteComboIdx !== -1;

  const buttonText = () => {
    if (isMultiSize) {
      if (totalMultiUnits === 0) {
        return `Elegí al menos un tamaño · $0`;
      }
      return `Agregar ${totalMultiUnits} ${totalMultiUnits === 1 ? "unidad" : "unidades"} · ${money(totalMultiPrice)}`;
    }
    if (isCombo) {
      const prefix = quantity > 1 && !allCombosSame ? `Combo ${safeComboIdx + 1}: ` : "";
      if (activeMissingComboStep) {
        if (activeMissingComboStep.type === "multiple") {
          const cur = (comboSelections[activeMissingComboStep.id] || []).length;
          const min = activeMissingComboStep.min || activeMissingComboStep.max || 1;
          const rem = min - cur;
          return `${prefix}${activeMissingComboStep.title} (faltan ${rem}) · ${money(comboTotalPrice)}`;
        }
        return `${prefix}${activeMissingComboStep.title} · ${money(comboTotalPrice)}`;
      }
      if (needsNextComboJump) {
        return `Siguiente: armar Combo ${firstIncompleteComboIdx + 1} →`;
      }
      if (quantity > 1) {
        return `Agregar ${quantity} combos · ${money(comboTotalPrice)}`;
      }
      return `Agregar · ${money(comboTotalPrice)}`;
    }
    if (missingFlavorOption) {
      const remaining = totalUnitsNeeded - totalSelectedFlavors;
      if (totalUnitsNeeded === 1) {
        return `Elegí un sabor · ${money(unit * quantity)}`;
      }
      const isEmpanada = (p.name || "").toLowerCase().includes("empanada");
      const unitWord = isEmpanada ? "empanada" : "unidad";
      const pluralWord = isEmpanada ? "empanadas" : "unidades";
      return `Faltan ${remaining} ${remaining === 1 ? unitWord : pluralWord} · ${money(unit * quantity)}`;
    }
    if (missingPreparation) {
      return `Elegí si es con agua o con leche · ${money(unit * quantity)}`;
    }
    if (missingIceCreamFlavors) {
      return `Elegí los sabores · ${money(unit * quantity)}`;
    }
    return `Agregar · ${money(unit * quantity)}`;
  };

  const handleAdd = () => {
    let finalNotes = notes.trim();
    if (selectedPrep) {
      finalNotes = finalNotes ? `${selectedPrep} | ${finalNotes}` : selectedPrep;
    }

    if (isCombo) {
      if (needsNextComboJump) {
        setActiveComboIdx(firstIncompleteComboIdx);
        comboSwitcherRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }

      const items = buildComboCartItems({
        product: p,
        comboSteps,
        comboUnits,
        defaultSize,
        baseUnitPrice: baseUnit,
        isCoffeeUpgradeEnabled,
        coffeeUpgradePrice,
        coffeeUpgradeLabel,
        selectedPrep,
        moneyFn: money,
      });

      if (items.length === 1) {
        onAdd(items[0]);
      } else if (items.length > 1) {
        onAdd(items);
      }
      return;
    }

    if (isMultiSize) {
      const items = Object.entries(sizeCounts)
        .filter(([_, count]) => count > 0)
        .map(([szName, count]) => ({
          productId: p.id,
          name: p.name,
          size: szName,
          flavors: chosen,
          extras: effectiveExtras,
          preparation: selectedPrep,
          notes: finalNotes,
          quantity: count,
          unitPrice: estimate(p, szName, effectiveExtras, extraPricesMap),
        }));
      if (items.length === 1) {
        onAdd(items[0]);
      } else if (items.length > 1) {
        onAdd(items);
      }
      return;
    }

    if (productFlavors.length > 0) {
      if (isPack) {
        const flavorBreakdown = Object.entries(flavorCounts)
          .filter(([_, count]) => count > 0)
          .map(([fl, count]) => (count > 1 ? `${count}x ${fl}` : fl));

        onAdd({
          productId: p.id,
          name: p.name,
          size: selectedSizeObj?.name || size,
          flavors: flavorBreakdown,
          extras: effectiveExtras,
          preparation: selectedPrep,
          notes: finalNotes,
          quantity,
          unitPrice: unit,
        });
      } else {
        const items = Object.entries(flavorCounts)
          .filter(([_, count]) => count > 0)
          .map(([fl, count]) => ({
            productId: p.id,
            name: p.name,
            size,
            flavors: [fl],
            extras: effectiveExtras,
            preparation: selectedPrep,
            notes: finalNotes,
            quantity: count,
            unitPrice: unit,
          }));

        if (items.length === 1) {
          onAdd(items[0]);
        } else if (items.length > 1) {
          onAdd(items);
        }
      }
      return;
    }

    onAdd({
      productId: p.id,
      name: p.name,
      size,
      flavors: chosen,
      extras: effectiveExtras,
      preparation: selectedPrep,
      notes: finalNotes,
      quantity,
      unitPrice: unit,
    });
  };

  return (
    <Modal title={p.name} onClose={onClose}>
      {p.description && <p className="product-modal-desc">{p.description}</p>}

      {/* Selector de cantidad interactivo */}
      {!isMultiSize && (
        <div className="product-qty-row">
        <span className="product-qty-label">Cantidad:</span>
        <div className="product-stepper">
          <button
            type="button"
            className="stepper-btn"
            disabled={quantity <= 1}
            onClick={() => updateQuantity(quantity - 1)}
            aria-label="Disminuir cantidad"
          >
            −
          </button>
          <span className="stepper-val">{quantity}</span>
          <button
            type="button"
            className="stepper-btn"
            disabled={quantity >= 99}
            onClick={() => updateQuantity(quantity + 1)}
            aria-label="Aumentar cantidad"
          >
            +
          </button>
        </div>
      </div>
      )}

      {isCombo ? (
        <div className="combo-builder-container">
          {quantity > 1 && (
            <div className="combo-multi-bar" ref={comboSwitcherRef}>
              <div className="combo-multi-top">
                <span className="combo-multi-status">
                  {allCombosSame
                    ? `Configurando los ${quantity} combos iguales`
                    : `Armá cada combo (${completedCombosCount}/${quantity} listos)`}
                </span>
                <button
                  type="button"
                  className={`combo-same-btn ${allCombosSame ? "active" : ""}`}
                  aria-pressed={allCombosSame}
                  onClick={toggleAllCombosSame}
                >
                  {allCombosSame ? "✓ Todos los combos iguales" : "Todos los combos iguales"}
                </button>
              </div>

              {!allCombosSame && (
                <div className="combo-unit-tabs" role="tablist" aria-label="Combos a configurar">
                  {comboUnits.map((u, i) => {
                    const isReady = !getMissingComboStep(comboSteps, u.selections);
                    const isActive = i === safeComboIdx;
                    return (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        key={i}
                        className={`combo-unit-tab ${isActive ? "active" : ""} ${isReady ? "ready" : "pending"}`}
                        onClick={() => setActiveComboIdx(i)}
                      >
                        <span>Combo {i + 1}</span>
                        <span className="combo-unit-tab-dot" aria-hidden="true">
                          {isReady ? "✓" : "•"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {comboSteps.map((step, idx) => {
            const stepNum = idx + 1;
            const isMultiple = step.type === "multiple";
            const val = comboSelections[step.id];
            const max = step.max || 2;
            const min = step.min || max;
            const currentCount = isMultiple ? (val || []).length : (val ? 1 : 0);
            const isCompleted = isMultiple ? currentCount >= min : Boolean(val);

            return (
              <div
                key={step.id}
                className={`combo-step-card ${isCompleted ? "completed" : "active"}`}
              >
                <div className="combo-step-header">
                  <div className="combo-step-title-wrap">
                    <span className="combo-step-number">{stepNum}</span>
                    <strong className="combo-step-title">{step.title}</strong>
                  </div>
                  {isMultiple ? (
                    <span className={`combo-step-badge ${isCompleted ? "ready" : ""}`}>
                      {currentCount} / {max} {isCompleted ? "✓" : "elegidos"}
                    </span>
                  ) : val ? (
                    <span className="combo-step-badge ready">✓ {val}</span>
                  ) : (
                    <span className="combo-step-badge">Requerido</span>
                  )}
                </div>

                <div className="combo-options-grid">
                  {step.options?.map((opt) => {
                    const countInMultiple = isMultiple
                      ? (val || []).filter((x) => x === opt).length
                      : 0;
                    const isSelected = isMultiple ? countInMultiple > 0 : val === opt;

                    return (
                      <button
                        type="button"
                        key={opt}
                        className={`combo-option-chip ${isSelected ? "selected" : ""}`}
                        onClick={() => {
                          if (isMultiple) {
                            toggleComboMultiple(step.id, opt, max);
                          } else {
                            selectComboSingle(step.id, opt);
                          }
                        }}
                      >
                        <span>{opt}</span>
                        {isMultiple && countInMultiple > 0 && (
                          <span className="combo-option-count-badge">
                            {countInMultiple}
                          </span>
                        )}
                        {!isMultiple && isSelected && <span>✓</span>}
                      </button>
                    );
                  })}
                </div>

                {isCoffeeUpgradeEnabled && !isMultiple && isCoffeeOption(val) && (
                  <div className="combo-coffee-upgrade-card">
                    <div className="combo-coffee-upgrade-left">
                      <span className="coffee-upgrade-icon">☕✨</span>
                      <div className="coffee-upgrade-texts">
                        <strong>¿Agrandar a Café Grande?</strong>
                        <small>
                          El combo incluye tamaño mediano. Agrandalo por +{money(coffeeUpgradePrice)}.
                        </small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`combo-coffee-upgrade-btn ${upgradeCoffee ? "active" : ""}`}
                      onClick={() => setActiveUpgradeCoffee(!upgradeCoffee)}
                    >
                      {upgradeCoffee ? "✓ Grande sumado" : `+ Agrandar (+${money(coffeeUpgradePrice)})`}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {p.sizes?.length > 0 && (
            isMultiSize ? (
              <fieldset className="product-sizes-fieldset">
                <legend>Presentación · Elegí la cantidad de cada tamaño</legend>
                <div className="size-stepper-list">
                  {p.sizes.map((z) => {
                    const count = sizeCounts[z.name] || 0;
                    const variantPrice =
                      z.salePrice != null && z.salePrice !== ""
                        ? z.salePrice
                        : z.price != null && p.price != null
                        ? Number(p.price) + Number(z.price)
                        : z.price != null
                        ? z.price
                        : p.price;

                    return (
                      <div
                        key={z.name}
                        className={`size-stepper-row ${count > 0 ? "active" : ""}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 14px",
                          marginBottom: 8,
                          borderRadius: 10,
                          background: count > 0 ? "#fdf7f2" : "#fbf9f6",
                          border: count > 0 ? "1.5px solid #d97706" : "1px solid #e2d7c9"
                        }}
                      >
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <strong style={{ fontSize: 15, color: "#24140b" }}>{z.name}</strong>
                          <span style={{ fontSize: 13, color: "#716055" }}>
                            {variantPrice != null ? money(variantPrice) : ""}
                            {z.available === false ? " · Sin stock" : ""}
                          </span>
                        </div>
                        <div className="product-stepper" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <button
                            type="button"
                            className="stepper-btn"
                            disabled={count <= 0}
                            onClick={() => updateSizeCount(z.name, count - 1)}
                            aria-label={`Disminuir ${z.name}`}
                            style={{ width: 34, height: 34, borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18, cursor: count <= 0 ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                          >
                            −
                          </button>
                          <span className="stepper-val" style={{ minWidth: 28, textAlign: "center", fontWeight: 800, fontSize: 16 }}>
                            {count}
                          </span>
                          <button
                            type="button"
                            className="stepper-btn"
                            disabled={z.available === false || count >= 99}
                            onClick={() => updateSizeCount(z.name, count + 1)}
                            aria-label={`Aumentar ${z.name}`}
                            style={{ width: 34, height: 34, borderRadius: 8, border: "1px solid #cbd5e1", background: "#ffffff", fontSize: 18, cursor: z.available === false ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <fieldset>
                <legend>Presentación</legend>
                {p.sizes.map((z) => (
                  <label className="option" key={z.name}>
                    <input
                      type="radio"
                      name="size"
                      checked={size === z.name}
                      disabled={z.available === false}
                      onChange={() => {
                        setSize(z.name);
                        setChosen([]);
                        setFlavorCounts({});
                      }}
                    />
                    {z.name}{z.available === false ? " · Sin stock" : ""}
                    <span>
                      <strong>
                        {(() => {
                          const variantPrice =
                            z.salePrice != null && z.salePrice !== ""
                              ? z.salePrice
                              : z.price != null && p.price != null
                              ? Number(p.price) + Number(z.price)
                              : z.price != null
                              ? z.price
                              : p.price;
                          return variantPrice != null ? money(variantPrice) : "";
                        })()}
                      </strong>
                    </span>
                  </label>
                ))}
              </fieldset>
            )
          )}

          {/* Selección de sabor / variedad con panel de surtido interactivo */}
          {productFlavors.length > 0 && (
            totalUnitsNeeded === 1 ? (
              <fieldset className="product-flavor-fieldset">
                <legend>Sabor o variedad {manual ? "(opcional)" : "· Elegí 1"}</legend>
                {productFlavors.map((fl) => (
                  <label className="option" key={fl}>
                    <input
                      type="radio"
                      name="productFlavor_single"
                      checked={(flavorCounts[fl] || 0) === 1}
                      onChange={() => setFlavorCounts({ [fl]: 1 })}
                    />
                    {fl}
                  </label>
                ))}
              </fieldset>
            ) : (
              <div className="flavor-assortment-container">
                <div className="flavor-assortment-header">
                  <span className="flavor-assortment-title">
                    🥟 Sabores ({totalUnitsNeeded} {totalUnitsNeeded === 1 ? "unidad" : "unidades"}):
                  </span>
                  <span className={`flavor-assortment-badge ${totalSelectedFlavors === totalUnitsNeeded ? "ready" : ""}`}>
                    {totalSelectedFlavors} / {totalUnitsNeeded} {totalSelectedFlavors === totalUnitsNeeded ? "✓" : "elegidas"}
                  </span>
                </div>

                {/* Acciones rápidas: Todas de un sabor o Limpiar */}
                <div className="flavor-assortment-quick-actions">
                  <span className="quick-action-label">⚡ Todas de:</span>
                  {productFlavors.slice(0, 5).map((fl) => (
                    <button
                      type="button"
                      key={fl}
                      className="quick-all-btn"
                      onClick={() => setFlavorCounts({ [fl]: totalUnitsNeeded })}
                      title={`Elegir todas de ${fl}`}
                    >
                      {fl}
                    </button>
                  ))}
                  {totalSelectedFlavors > 0 && (
                    <button
                      type="button"
                      className="quick-clear-btn"
                      onClick={() => setFlavorCounts({})}
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                {/* Lista interactiva con [+] y [-] por sabor */}
                <div className="flavor-stepper-list">
                  {productFlavors.map((fl) => {
                    const count = flavorCounts[fl] || 0;
                    const canIncrease = totalSelectedFlavors < totalUnitsNeeded;
                    const canDecrease = count > 0;

                    return (
                      <div key={fl} className={`flavor-stepper-row ${count > 0 ? "active" : ""}`}>
                        <span className="flavor-stepper-name">{fl}</span>
                        <div className="flavor-stepper-controls">
                          <button
                            type="button"
                            className="flavor-stepper-btn"
                            disabled={!canDecrease}
                            onClick={() => {
                              if (!canDecrease) return;
                              setFlavorCounts((prev) => {
                                const nextCount = (prev[fl] || 0) - 1;
                                if (nextCount <= 0) {
                                  const copy = { ...prev };
                                  delete copy[fl];
                                  return copy;
                                }
                                return { ...prev, [fl]: nextCount };
                              });
                            }}
                            aria-label={`Quitar 1 ${fl}`}
                          >
                            −
                          </button>
                          <span className="flavor-stepper-count">{count}</span>
                          <button
                            type="button"
                            className="flavor-stepper-btn"
                            disabled={!canIncrease}
                            onClick={() => {
                              if (!canIncrease) return;
                              setFlavorCounts((prev) => ({
                                ...prev,
                                [fl]: (prev[fl] || 0) + 1,
                              }));
                            }}
                            aria-label={`Agregar 1 ${fl}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}

          {prepOptions.length > 0 && (
            <fieldset className="product-flavor-fieldset" style={{ borderLeft: '4px solid #0284c7', background: '#f0f9ff' }}>
              <legend style={{ color: '#0369a1', fontWeight: 'bold' }}>
                🥛 Elaboración / Base {selectedPrep ? `(✓ ${selectedPrep})` : '· Elegí 1 opción (Requerido)'}
              </legend>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                {prepOptions.map((opt) => {
                  const isSelected = selectedPrep === opt;
                  return (
                    <button
                      type="button"
                      key={opt}
                      onClick={() => setSelectedPrep(opt)}
                      style={{
                        flex: '1 1 45%',
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: isSelected ? '2px solid #0284c7' : '1.5px solid #bae6fd',
                        background: isSelected ? '#0284c7' : '#ffffff',
                        color: isSelected ? '#ffffff' : '#0369a1',
                        fontWeight: 700,
                        fontSize: '15px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        transition: 'all 0.15s ease',
                        boxShadow: isSelected ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none'
                      }}
                    >
                      {isSelected ? '✓ ' : ''}{opt}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Sabores de heladería */}
          {ASK_ICE_CREAM_FLAVORS && (isIceCream || (!manual && !productFlavors.length && Boolean(max && max > 0))) && Boolean(iceCreamMax && iceCreamMax > 0) && (
            <fieldset>
              <legend>
                Sabores de helado {manual ? `(opcional · hasta ${iceCreamMax})` : `· elegí de 1 a ${iceCreamMax}`}
                {chosen.length > 0 && ` (${chosen.length}/${iceCreamMax})`}
              </legend>
              {catalog.flavors.map((f) => (
                <label
                  className={"option " + (!f.available ? "unavailable" : "")}
                  key={f.name}
                >
                  <input
                    type="checkbox"
                    checked={chosen.includes(f.name)}
                    disabled={
                      !f.available ||
                      (!chosen.includes(f.name) && chosen.length >= iceCreamMax)
                    }
                    onChange={() => toggle(f.name, chosen, setChosen)}
                  />
                  {f.name}
                  <span>{!f.available ? "Agotado" : ""}</span>
                </label>
              ))}
            </fieldset>
          )}

          {/* Adicional Baño de Chocolate para helados */}
          {(isIceCreamDipEligible(p) || isIceCream) && (
            <div
              className="chocolate-addon-card"
              style={{
                marginTop: '12px',
                marginBottom: '10px',
                padding: '12px 14px',
                borderRadius: '10px',
                background: chocolateDip ? '#fef3c7' : '#fffbeb',
                border: chocolateDip ? '2px solid #b45309' : '1.5px solid #fde68a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onClick={() => setChocolateDip(!chocolateDip)}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  cursor: 'pointer',
                  margin: 0,
                  width: '100%',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <input
                    type="checkbox"
                    checked={chocolateDip}
                    onChange={(e) => setChocolateDip(e.target.checked)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ width: '18px', height: '18px', accentColor: '#b45309', cursor: 'pointer' }}
                  />
                  <span style={{ fontSize: '15px', fontWeight: 700, color: '#78350f' }}>
                    🍫 ¿Agregar Baño de Chocolate?
                  </span>
                </div>
                <strong style={{ fontSize: '14px', color: '#b45309' }}>
                  {banoChocolatePrice > 0 ? `+${money(banoChocolatePrice)}` : '(Incluido)'}
                </strong>
              </label>
            </div>
          )}

        </>
      )}

      <label>
        {isCombo && quantity > 1 && !allCombosSame
          ? `Observaciones (Combo ${safeComboIdx + 1})`
          : "Observaciones"}
        <textarea
          value={isCombo ? activeComboUnit.notes || "" : notes}
          maxLength={300}
          onChange={(e) =>
            isCombo ? setActiveComboNotes(e.target.value) : setNotes(e.target.value)
          }
          placeholder="Por ejemplo: bien fría, vaso con hielo, etc."
        />
      </label>

      <button
        className="primary full"
        disabled={
          !p.available ||
          missingPreparation ||
          (isCombo && Boolean(activeMissingComboStep)) ||
          (isMultiSize && totalMultiUnits < 1) ||
          (!isCombo && !isMultiSize && p.sizes?.length > 0 && !p.sizes.some(z => z.name === size && z.available !== false)) ||
          (!isCombo && !isMultiSize && missingIceCreamFlavors) ||
          (!isCombo && !isMultiSize && missingFlavorOption) ||
          (!isMultiSize && (!Number.isInteger(quantity) || quantity < 1 || quantity > 99))
        }
        onClick={handleAdd}
      >
        {buttonText()}
      </button>
    </Modal>
  );
}
