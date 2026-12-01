import React, { useState, useEffect, useMemo } from "react";
import { ArrowUp, ArrowDown, ArrowUpToLine, ArrowDownToLine, GripVertical, Camera, CheckCircle2 } from "lucide-react";
import { Modal } from "../components";
import { money } from "../domain";
import { request } from "../store";
import { resolveCategorySections } from "../menuSections";

export default function MenuOrderModal({ data, initialCategoryId, initialSubFilter, onClose, onSaved }) {
  const categories = useMemo(() => {
    const list = [...(data?.categories || [])];
    list.sort((a, b) => {
      if (Boolean(b.visible) !== Boolean(a.visible)) return b.visible ? 1 : -1;
      return (a.order ?? 0) - (b.order ?? 0);
    });
    return list;
  }, [data]);

  const catNameById = useMemo(() => {
    const m = {};
    for (const c of categories) m[c.id] = c.name;
    return m;
  }, [categories]);

  const [selectedCatId, setSelectedCatId] = useState(() => {
    if (initialCategoryId && categories.some(c => c.id === initialCategoryId)) {
      return initialCategoryId;
    }
    return categories[0]?.id || "";
  });

  const selectedCat = useMemo(
    () => categories.find(c => c.id === selectedCatId) || null,
    [categories, selectedCatId]
  );

  const { sectionsConfig, getSectionId } = useMemo(
    () => resolveCategorySections(selectedCat),
    [selectedCat]
  );

  const [onlyInMenu, setOnlyInMenu] = useState(true);
  const [selectedSectionId, setSelectedSectionId] = useState("");
  const [orderedItems, setOrderedItems] = useState([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [justMovedId, setJustMovedId] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedToast, setSavedToast] = useState("");

  // Productos que pertenecen a la categoría elegida (igual que DigitalMenu.jsx)
  const categoryProducts = useMemo(() => {
    if (!selectedCat || !data?.products) return [];
    return data.products
      .filter(p => {
        if (p.archived) return false;
        if (onlyInMenu && !p.inMenu) return false;
        return p.categoryId === selectedCat.id || (p.publicCategories || []).includes(selectedCat.id);
      })
      .map(p => ({
        ...p,
        category: catNameById[p.categoryId] || "",
      }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.name || "").localeCompare(b.name || ""));
  }, [selectedCat, data, onlyInMenu, catNameById]);

  // Secciones disponibles con cantidad de productos en esta categoría
  const activeSections = useMemo(() => {
    if (!sectionsConfig || !getSectionId) return [];
    return sectionsConfig
      .map(sec => ({
        ...sec,
        count: categoryProducts.filter(p => getSectionId(p) === sec.id).length,
      }))
      .filter(sec => sec.count > 0);
  }, [sectionsConfig, getSectionId, categoryProducts]);

  // Ajustar sección activa al cambiar de categoría
  useEffect(() => {
    if (!activeSections.length) {
      setSelectedSectionId("");
      return;
    }
    if (initialSubFilter) {
      const match = activeSections.find(
        s =>
          s.shortLabel.toLowerCase() === initialSubFilter.toLowerCase() ||
          s.id === initialSubFilter.toLowerCase()
      );
      if (match) {
        setSelectedSectionId(match.id);
        return;
      }
    }
    if (!activeSections.some(s => s.id === selectedSectionId)) {
      setSelectedSectionId(activeSections[0].id);
    }
  }, [selectedCatId, activeSections.map(s => s.id).join(",")]);

  // Sincronizar lista editable cada vez que cambia categoría/sección/datos
  useEffect(() => {
    const filtered =
      activeSections.length > 0 && selectedSectionId && getSectionId
        ? categoryProducts.filter(p => getSectionId(p) === selectedSectionId)
        : categoryProducts;
    setOrderedItems(filtered);
    setHasChanges(false);
    setSavedToast("");
    setError("");
  }, [categoryProducts, selectedSectionId, activeSections.length]);

  function flashMoved(id) {
    setJustMovedId(id);
    setTimeout(() => {
      setJustMovedId(prev => (prev === id ? null : prev));
    }, 700);
  }

  function moveItem(fromIndex, toIndex) {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= orderedItems.length) return;
    const next = [...orderedItems];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    setOrderedItems(next);
    setHasChanges(true);
    setSavedToast("");
    flashMoved(moved.id);
  }

  async function handleSaveOrder() {
    if (busy || orderedItems.length === 0) return;
    setBusy(true);
    setError("");
    setSavedToast("");
    try {
      const productIds = orderedItems.map(p => p.id);
      await request("/menu-management/products-reorder", {
        method: "PUT",
        body: { productIds },
      });
      setHasChanges(false);
      setSavedToast("¡Orden guardado! La carta digital ya se actualizó.");
      await onSaved();
    } catch (e) {
      setError(e.message || "No se pudo guardar el orden.");
    } finally {
      setBusy(false);
    }
  }

  function handleSwitchCategory(nextCatId) {
    if (hasChanges && !window.confirm("Tenés cambios sin guardar en esta sección. ¿Querés cambiar igual sin guardar?")) {
      return;
    }
    setSelectedCatId(nextCatId);
  }

  function handleSwitchSection(nextSecId) {
    if (hasChanges && !window.confirm("Tenés cambios sin guardar en esta sección. ¿Querés cambiar igual sin guardar?")) {
      return;
    }
    setSelectedSectionId(nextSecId);
  }

  return (
    <Modal
      title="↕️ Ordenar productos en la carta"
      onClose={() => {
        if (busy) return;
        if (hasChanges && !window.confirm("Tenés cambios sin guardar en el orden. ¿Cerrar sin guardar?")) return;
        onClose();
      }}
      className="product-modal-wide"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <p style={{ margin: 0, fontSize: "13.5px", color: "#5c4938", lineHeight: 1.45 }}>
          Elegí la categoría (y subsección si tiene) para ver los productos <strong>en el orden exacto que ven los clientes</strong>. Arrastrá las filas o usá las flechas y al final tocá <strong>Guardar orden</strong>.
        </p>

        {/* Selectores de Categoría y Sección */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: activeSections.length > 0 ? "1fr 1fr" : "1fr",
            gap: "10px",
            background: "#faf6f0",
            border: "1px solid #e6dac8",
            padding: "12px",
            borderRadius: "12px",
          }}
        >
          <label style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#3b2417" }}>
            1. Categoría de la carta
            <select
              value={selectedCatId}
              disabled={busy}
              onChange={e => handleSwitchCategory(e.target.value)}
              style={{ marginTop: "4px", width: "100%" }}
            >
              {categories.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} {!c.visible ? "(Oculta al público)" : ""}
                </option>
              ))}
            </select>
          </label>

          {activeSections.length > 0 && (
            <label style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#3b2417" }}>
              2. Subcategoría / Sección
              <select
                value={selectedSectionId}
                disabled={busy}
                onChange={e => handleSwitchSection(e.target.value)}
                style={{ marginTop: "4px", width: "100%" }}
              >
                {activeSections.map(sec => (
                  <option key={sec.id} value={sec.id}>
                    {sec.icon} {sec.shortLabel} ({sec.count})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "12.5px",
            color: "#64748b",
            cursor: "pointer",
            margin: 0,
          }}
        >
          <input
            type="checkbox"
            checked={onlyInMenu}
            disabled={busy}
            onChange={e => setOnlyInMenu(e.target.checked)}
          />
          Mostrar solo productos visibles en la carta digital pública (recomendado)
        </label>

        {error && (
          <p className="alert" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        {savedToast && (
          <div
            role="status"
            style={{
              background: "#ecfdf5",
              border: "1px solid #34d399",
              color: "#065f46",
              padding: "10px 14px",
              borderRadius: "10px",
              fontSize: "13.5px",
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <CheckCircle2 size={18} />
            <span>{savedToast}</span>
          </div>
        )}

        {/* Lista ordenable */}
        {orderedItems.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "28px 16px",
              background: "#f8fafc",
              borderRadius: "12px",
              border: "1px dashed #cbd5e1",
              color: "#64748b",
            }}
          >
            No hay productos visibles en esta sección.
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              maxHeight: "420px",
              overflowY: "auto",
              paddingRight: "4px",
            }}
          >
            {orderedItems.map((p, idx) => {
              const isMoved = justMovedId === p.id;
              const isDragTarget = dragOverIndex === idx && dragIndex !== idx;
              return (
                <div
                  key={p.id}
                  draggable={!busy}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={e => {
                    e.preventDefault();
                    if (dragOverIndex !== idx) setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={e => {
                    e.preventDefault();
                    if (dragIndex != null && dragIndex !== idx) {
                      moveItem(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "8px 10px",
                    borderRadius: "10px",
                    background: isMoved ? "#fef3c7" : "#ffffff",
                    border: isDragTarget
                      ? "2px dashed #ea580c"
                      : isMoved
                      ? "1.5px solid #f59e0b"
                      : "1px solid #e2d8cc",
                    boxShadow: isMoved ? "0 2px 10px rgba(245, 158, 11, 0.25)" : "0 1px 3px rgba(0,0,0,0.03)",
                    transition: "background 0.25s ease, border-color 0.2s ease",
                    cursor: busy ? "wait" : "grab",
                  }}
                >
                  <span style={{ color: "#94a3b8", display: "inline-flex", flexShrink: 0 }} title="Arrastrar para mover">
                    <GripVertical size={18} />
                  </span>

                  <span
                    style={{
                      minWidth: "30px",
                      height: "28px",
                      borderRadius: "8px",
                      background: idx === 0 ? "#fef3c7" : "#f1f5f9",
                      color: idx === 0 ? "#92400e" : "#334155",
                      fontWeight: 800,
                      fontSize: "13px",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      border: idx === 0 ? "1px solid #f59e0b" : "1px solid #e2e8f0",
                    }}
                  >
                    {idx + 1}º
                  </span>

                  <div
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "8px",
                      overflow: "hidden",
                      background: "#faf6f0",
                      border: "1px solid #ece3d7",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {p.image ? (
                      <img
                        src={p.image}
                        alt={p.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <Camera size={15} color="#a89886" />
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "14px",
                        color: "#2b1b10",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {p.name}
                    </div>
                    <div style={{ fontSize: "12px", color: "#78583e" }}>
                      {p.price == null ? "Consultar" : money(p.price)}
                      {p.categoryId !== selectedCatId && (
                        <span style={{ marginLeft: "6px", color: "#4f46e5", fontWeight: 600 }}>
                          · desde {p.category}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "inline-flex", gap: "4px", flexShrink: 0 }}>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || idx === 0}
                      onClick={() => moveItem(idx, 0)}
                      title="Mandar primero (1º)"
                      style={{ padding: "5px 7px", minHeight: "32px" }}
                    >
                      <ArrowUpToLine size={15} />
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      title="Subir 1 lugar"
                      style={{ padding: "5px 8px", minHeight: "32px" }}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || idx === orderedItems.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      title="Bajar 1 lugar"
                      style={{ padding: "5px 8px", minHeight: "32px" }}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || idx === orderedItems.length - 1}
                      onClick={() => moveItem(idx, orderedItems.length - 1)}
                      title="Mandar al final"
                      style={{ padding: "5px 7px", minHeight: "32px" }}
                    >
                      <ArrowDownToLine size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer de guardado */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            paddingTop: "10px",
            borderTop: "1px solid #e6dac8",
          }}
        >
          <span style={{ fontSize: "12.5px", fontWeight: 600, color: hasChanges ? "#b45309" : "#64748b" }}>
            {hasChanges
              ? "⚠️ Tenés cambios sin guardar en el orden"
              : `${orderedItems.length} producto${orderedItems.length === 1 ? "" : "s"} en esta sección`}
          </span>
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" className="secondary" disabled={busy} onClick={onClose}>
              Cerrar
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy || orderedItems.length === 0 || !hasChanges}
              onClick={handleSaveOrder}
              style={{
                background: hasChanges ? "#16a34a" : undefined,
                borderColor: hasChanges ? "#15803d" : undefined,
                fontWeight: 700,
              }}
            >
              {busy ? "Guardando orden…" : "✓ Guardar orden en la carta"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
