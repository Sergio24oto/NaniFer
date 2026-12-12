import { resolveCategorySections } from "./menuSections.js";

export function normalizeSearchText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function getResolvedSectionText(product, categoriesById, categoriesByName) {
  const cat =
    categoriesByName.get(normalizeSearchText(product.category)) ||
    (product.publicCategories || [])
      .map((cid) => categoriesById.get(cid))
      .find(Boolean);

  if (!cat) return "";
  const { sectionsConfig, getSectionId } = resolveCategorySections(cat);
  if (!sectionsConfig || !getSectionId) return "";
  const secId = getSectionId(product);
  const sec = sectionsConfig.find((s) => s.id === secId);
  if (!sec) return "";
  return `${sec.shortLabel || ""} ${sec.title || ""}`;
}

export function searchMenuProducts(
  products = [],
  categories = [],
  rawQuery = "",
  { activeCategory = null } = {}
) {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) return [];

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (!tokens.length) return [];

  const categoriesById = new Map();
  const categoriesByName = new Map();
  for (const c of categories || []) {
    if (c?.id) categoriesById.set(c.id, c);
    if (c?.name) categoriesByName.set(normalizeSearchText(c.name), c);
  }

  const activeCatId = activeCategory?.id || null;
  const activeCatNorm = activeCategory?.name
    ? normalizeSearchText(activeCategory.name)
    : "";

  const ranked = [];

  for (const p of products || []) {
    const nameNorm = normalizeSearchText(p.name);
    const descNorm = normalizeSearchText(p.description);
    const subNorm = normalizeSearchText(p.subcategory);
    const extraCatsNorm = (p.publicCategories || [])
      .map((cid) => categoriesById.get(cid)?.name || "")
      .join(" ");
    const catNorm = normalizeSearchText(`${p.category || ""} ${extraCatsNorm}`);
    const sectionNorm = normalizeSearchText(
      getResolvedSectionText(p, categoriesById, categoriesByName)
    );
    const flavorsNorm = normalizeSearchText((p.flavorOptions || []).join(" "));
    const sizesNorm = normalizeSearchText(
      (p.sizes || []).map((z) => z?.name || "").join(" ")
    );
    const prepNorm = normalizeSearchText((p.preparationOptions || []).join(" "));
    const comboTagNorm = p.comboConfig?.is_combo ? "combo promo" : "";

    const haystack = [
      nameNorm,
      subNorm,
      sectionNorm,
      catNorm,
      descNorm,
      flavorsNorm,
      sizesNorm,
      prepNorm,
      comboTagNorm,
    ]
      .filter(Boolean)
      .join(" ");

    const allTokensMatch = tokens.every((tok) => haystack.includes(tok));
    if (!allTokensMatch) continue;

    // Scoring: name prefix > word prefix in name > name substring > subcategory/section > category/desc
    let score = 0;
    if (nameNorm.startsWith(normalizedQuery)) {
      score += 120;
    } else if (tokens.every((tok) => nameNorm.split(" ").some((w) => w.startsWith(tok)))) {
      score += 95;
    } else if (tokens.every((tok) => nameNorm.includes(tok))) {
      score += 75;
    } else if (tokens.some((tok) => nameNorm.includes(tok))) {
      score += 45;
    }

    if (tokens.every((tok) => subNorm.includes(tok) || sectionNorm.includes(tok))) {
      score += 35;
    } else if (tokens.every((tok) => catNorm.includes(tok))) {
      score += 25;
    } else if (tokens.every((tok) => flavorsNorm.includes(tok) || descNorm.includes(tok))) {
      score += 15;
    }

    // Small boost for items belonging to the currently open category (still showing all matches)
    if (
      activeCatId &&
      (normalizeSearchText(p.category) === activeCatNorm ||
        (p.publicCategories || []).includes(activeCatId))
    ) {
      score += 12;
    }

    // Available products appear ahead of out-of-stock ones
    if (p.available !== false) {
      score += 10;
    }

    ranked.push({ product: p, score });
  }

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.product.order ?? 0) - (b.product.order ?? 0);
  });

  return ranked.map((r) => r.product);
}
