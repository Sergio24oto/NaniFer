export const BEVERAGE_SECTIONS = [
  {
    id: "gaseosas",
    icon: "🥤",
    shortLabel: "Gaseosas y Aguas",
    eyebrow: "REFRESCOS Y AGUAS",
    title: "GASEOSAS, AGUAS Y SABORIZADAS",
    subtitle: "Línea de gaseosas, aguas minerales, Paso de los Toros, Aquarius y Levité.",
  },
  {
    id: "jugos",
    icon: "🍊",
    shortLabel: "Jugos y Licuados",
    eyebrow: "FRUTALES Y NATURALES",
    title: "JUGOS, LICUADOS Y BATIDOS",
    subtitle: "Exprimidos naturales, licuados, batidos, smoothies, Citric, Cepita y Baggio.",
  },
  {
    id: "cervezas",
    icon: "🍺",
    shortLabel: "Cervezas y Aperitivos",
    eyebrow: "PORRONES, LATAS Y APERITIVOS",
    title: "CERVEZAS Y BEBIDAS CON ALCOHOL",
    subtitle: "Latas 473ml, latones 710ml, porrones individuales, sin alcohol y aperitivos.",
  },
  {
    id: "cervezas-litro",
    icon: "🍻",
    shortLabel: "Cervezas 1 Litro",
    eyebrow: "PARA COMPARTIR",
    title: "CERVEZAS DE LITRO",
    subtitle: "Botellas de 1 litro bien heladas para compartir en la mesa.",
  },
];

export function getBeverageSectionId(p) {
  const pSub = (p.subcategory || "").toLowerCase();
  if (pSub.includes("litro")) return "cervezas-litro";
  if (pSub.includes("cerveza") || pSub.includes("aperitivo") || pSub.includes("alcohol")) return "cervezas";
  if (pSub.includes("jugo") || pSub.includes("licuado") || pSub.includes("batido") || pSub.includes("frutal")) return "jugos";
  if (pSub.includes("gaseosa") || pSub.includes("agua") || pSub.includes("saborizada") || pSub.includes("refresco")) return "gaseosas";

  const id = (p.id || "").toLowerCase();
  const text = `${p.name || ""} ${p.description || ""}`.toLowerCase();

  if (id.startsWith("beb-litro-") || (text.includes("litro") && /brahma|miller|heineken|warsteiner|quilmes|stella|corona|imperial|santa fe|cerveza|andes|patagonia/.test(text))) {
    return "cervezas-litro";
  }
  if (/brahma|corona|stella|quilmes|miller|heineken|imperial|santa fe|warsteiner|patagonia|andes|cerveza|porrón|porron|latón|laton|473|710|stout|golden|lager|ipa|fernet|granadina|aperitivo|vino|sidra|gin|campari/.test(text)) {
    return "cervezas";
  }
  if (/jugo|licuado|batido|smoothie|limonada|citric|cepita|baggio|chocolatada|ilolay|exprimido/.test(text)) {
    return "jugos";
  }
  return "gaseosas";
}

export const DESAYUNO_SECTIONS = [
  {
    id: "combos",
    icon: "🥐",
    shortLabel: "Combos & Promos",
    eyebrow: "DESAYUNOS Y MERIENDAS COMPLETAS",
    title: "COMBOS DE LA CASA",
    subtitle: "Armá tu combo favorito a tu gusto: elegí tu infusión, panadería, untables y bebida.",
  },
  {
    id: "infusiones",
    icon: "☕",
    shortLabel: "Infusiones",
    eyebrow: "CALIENTES Y RECONFORTANTES",
    title: "INFUSIONES",
    subtitle: "Cafés de especialidad, espressos, cortados, submarinos y bebidas para acompañar tu momento.",
  },
  {
    id: "acompanar",
    icon: "🥖",
    shortLabel: "Para acompañar",
    eyebrow: "PANADERÍA Y SALADOS",
    title: "PARA ACOMPAÑAR",
    subtitle: "Medialunas, criollos recién horneados, tostados y tostadas con palta.",
  },
  {
    id: "dulce",
    icon: "🍰",
    shortLabel: "Algo dulce",
    eyebrow: "PASTELERÍA ARTESANAL",
    title: "ALGO DULCE",
    subtitle: "Cheesecake de frutos rojos, brownies, porciones de tortas y delicias dulces.",
  },
];

export function getDesayunoSectionId(p) {
  const pSub = (p.subcategory || "").toLowerCase();
  if (pSub.includes("combo") || pSub.includes("promo")) return "combos";
  if (pSub.includes("acompan") || pSub.includes("acompañ") || pSub.includes("panad") || pSub.includes("salad") || pSub.includes("tostad") || pSub.includes("minuta")) return "acompanar";
  if (pSub.includes("dulce") || pSub.includes("torta") || pSub.includes("postre") || pSub.includes("pastel")) return "dulce";
  if (pSub.includes("infus") || pSub.includes("caf")) return "infusiones";

  const cat = (p.category || "").toLowerCase();
  const nameText = (p.name || "").toLowerCase();
  const text = `${p.name || ""} ${p.description || ""} ${p.id || ""}`.toLowerCase();

  if (p.comboConfig?.is_combo || /\bcombo\b/i.test(text)) {
    return "combos";
  }

  if (/tostad|medialuna|criollo|canela|palta|sandwich|sándwich|chipá|chipa|pan de campo|arabe|árabe/.test(nameText)) {
    return "acompanar";
  }

  if (
    cat.includes("torta") ||
    cat.includes("postre") ||
    cat.includes("chocolat") ||
    /torta|cheesecake|brownie|budin|budín|tarta|lemon pie|chocotorta|mousse|panqueque|alfajor|dulce|cookie|pepa/.test(text)
  ) {
    return "dulce";
  }

  if (
    cat.includes("caf") ||
    cat.includes("bebid") ||
    /\b(café|cafe|cortado|lagrima|lágrima|espresso|latte|submarino|capuchino|cappuccino|infusion|infusión|té|te|chocolatada|mate cocido|jugo|licuado|batido)\b/.test(text)
  ) {
    return "infusiones";
  }

  return "acompanar";
}

export const COMIDA_SECTIONS = [
  {
    id: "pizzas",
    icon: "🍕",
    shortLabel: "Pizzas",
    eyebrow: "A LA PIEDRA Y CASERAS",
    title: "PIZZAS",
    subtitle: "Pizzas enteras e individuales, especiales, roquefort y con huevo.",
  },
  {
    id: "empanadas",
    icon: "🥟",
    shortLabel: "Empanadas",
    eyebrow: "AL HORNO",
    title: "EMPANADAS",
    subtitle: "Empanadas por unidad y por docena: árabes, jamón y queso, criollas y dulces.",
  },
  {
    id: "cazuelas",
    icon: "🍲",
    shortLabel: "Cazuelas",
    eyebrow: "VARIEDADES PARA COMPARTIR",
    title: "CAZUELAS",
    subtitle: "Cazuelas calientes y para picar, ideales para acompañar tu bebida favorita.",
  },
  {
    id: "picadas",
    icon: "🧀",
    shortLabel: "Picadas y Papas",
    eyebrow: "TABLAS Y GUARNICIONES",
    title: "PICADAS Y PAPAS FRITAS",
    subtitle: "Picadas completas, porciones de papas fritas doradas y papas con cheddar.",
  },
  {
    id: "sin-tacc",
    icon: "🌾",
    shortLabel: "Sin TACC",
    eyebrow: "OPCIONES SIN GLUTEN",
    title: "OPCIONES SIN TACC",
    subtitle: "Opciones saladas y aptas para celíacos.",
  },
  {
    id: "otros",
    icon: "🥪",
    shortLabel: "Tostados y Minutas",
    eyebrow: "MINUTAS Y SALADOS",
    title: "TOSTADOS Y MINUTAS",
    subtitle: "Tostados, sándwiches y minutas para disfrutar en el salón.",
  },
];

export function slugifySubcategory(text) {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getIconForSubcategory(text) {
  const n = (text || "").toLowerCase();
  if (n.includes("pizza")) return "🍕";
  if (n.includes("empanad")) return "🥟";
  if (n.includes("cazuela")) return "🍲";
  if (n.includes("picada") || n.includes("queso") || n.includes("fiambre")) return "🧀";
  if (n.includes("papa") || n.includes("frit")) return "🍟";
  if (n.includes("tacc") || n.includes("celiac") || n.includes("gluten")) return "🌾";
  if (n.includes("hamburgues") || n.includes("burger")) return "🍔";
  if (n.includes("sandwich") || n.includes("tostad") || n.includes("lomit")) return "🥪";
  if (n.includes("dulce") || n.includes("torta") || n.includes("postre") || n.includes("alfajor")) return "🍰";
  if (n.includes("combo") || n.includes("promo")) return "🥐";
  if (n.includes("caf") || n.includes("infusion") || n.includes("te")) return "☕";
  if (n.includes("cerveza")) return "🍺";
  if (n.includes("litro")) return "🍻";
  if (n.includes("jugo") || n.includes("licuado") || n.includes("batido")) return "🍊";
  if (n.includes("gaseosa") || n.includes("agua") || n.includes("refresco")) return "🥤";
  if (n.includes("helad")) return "🍨";
  if (n.includes("salad")) return "🥗";
  return "✨";
}

export function getComidaSectionId(p) {
  const pSub = (p.subcategory || "").toLowerCase();
  if (pSub.includes("pizza")) return "pizzas";
  if (pSub.includes("empanad")) return "empanadas";
  if (pSub.includes("cazuela")) return "cazuelas";
  if (pSub.includes("picada") || pSub.includes("papa")) return "picadas";
  if (pSub.includes("tacc") || pSub.includes("gluten") || pSub.includes("celiac")) return "sin-tacc";
  if (pSub.includes("tostad") || pSub.includes("sandwich") || pSub.includes("minuta")) return "otros";

  const text = `${p.name || ""} ${p.description || ""} ${p.id || ""}`.toLowerCase();
  const cat = (p.category || "").toLowerCase();

  if (cat.includes("tacc") || /sin tacc|sintacc|gluten|celiac/.test(text)) {
    return "sin-tacc";
  }
  if (/empanad/.test(text)) {
    return "empanadas";
  }
  if (/pizza|fugazz|muzza|napolitan/.test(text)) {
    return "pizzas";
  }
  if (/cazuela/.test(text)) {
    return "cazuelas";
  }
  if (/picada|tabla|papa|cheddar|bastones|rabas|nugget/.test(text)) {
    return "picadas";
  }
  return "otros";
}

export function resolveCategorySections(cat) {
  if (!cat) return { sectionsConfig: null, getSectionId: null };
  const nameLower = (cat.name || "").toLowerCase();
  const isBebidas = nameLower.includes("bebid");
  const isMeriendas = /merienda|desayun/.test(nameLower);
  const isComidas = /comida|cena|salado|pizz/.test(nameLower);

  if (Array.isArray(cat.subcategories) && cat.subcategories.length > 0) {
    const sectionsConfig = cat.subcategories.map((sub) => {
      const label = typeof sub === "string" ? sub : (sub.name || sub.title || "");
      const slug = typeof sub === "string" ? slugifySubcategory(sub) : (sub.id || slugifySubcategory(label));
      const icon = (typeof sub === "object" && sub.icon) ? sub.icon : getIconForSubcategory(label);
      return {
        id: slug,
        rawName: label,
        icon,
        shortLabel: label,
        eyebrow: "SECCIÓN",
        title: label.toUpperCase(),
        subtitle: `Variedades y opciones de ${label.toLowerCase()}.`,
      };
    });

    const getSectionId = (p) => {
      if (p.subcategory) {
        const match = sectionsConfig.find(
          (sec) =>
            sec.id === slugifySubcategory(p.subcategory) ||
            sec.rawName.toLowerCase() === p.subcategory.toLowerCase() ||
            p.subcategory.toLowerCase().includes(sec.id) ||
            sec.rawName.toLowerCase().includes(p.subcategory.toLowerCase())
        );
        if (match) return match.id;
      }

      let fallbackId = null;
      if (isComidas) fallbackId = getComidaSectionId(p);
      else if (isBebidas) fallbackId = getBeverageSectionId(p);
      else if (isMeriendas) fallbackId = getDesayunoSectionId(p);

      if (fallbackId) {
        const direct = sectionsConfig.find((sec) => sec.id === fallbackId);
        if (direct) return direct.id;
        const ALIASES = {
          picadas: ["picada", "papa"],
          otros: ["tostad", "minuta", "otro", "sandwich"],
          combos: ["combo", "promo"],
          acompanar: ["acompan", "panad", "salad"],
          dulce: ["dulce", "torta", "postre"],
          infusiones: ["infus", "caf"],
          gaseosas: ["gaseosa", "agua"],
          jugos: ["jugo", "licuado"],
          cervezas: ["cerveza"],
          "cervezas-litro": ["litro"],
        };
        const hints = ALIASES[fallbackId] || [fallbackId];
        const aliased = sectionsConfig.find((sec) =>
          hints.some((h) => sec.id.includes(h) || sec.rawName.toLowerCase().includes(h))
        );
        if (aliased) return aliased.id;
      }

      const text = `${p.name || ""} ${p.description || ""} ${p.category || ""}`.toLowerCase();
      for (const sec of sectionsConfig) {
        const sName = sec.rawName.toLowerCase();
        const rootWord = sName.replace(/s\b/, "");
        if (text.includes(sName) || (rootWord.length >= 4 && text.includes(rootWord))) {
          return sec.id;
        }
      }
      return sectionsConfig[sectionsConfig.length - 1]?.id || sectionsConfig[0]?.id || "otros";
    };

    return { sectionsConfig, getSectionId };
  }

  if (isBebidas) return { sectionsConfig: BEVERAGE_SECTIONS, getSectionId: getBeverageSectionId };
  if (isMeriendas) return { sectionsConfig: DESAYUNO_SECTIONS, getSectionId: getDesayunoSectionId };
  if (isComidas) return { sectionsConfig: COMIDA_SECTIONS, getSectionId: getComidaSectionId };

  return { sectionsConfig: null, getSectionId: null };
}
