export function getOfferBreakdown(price, compareAtPrice) {
  const current = Number(price) || 0;
  const original = Number(compareAtPrice) || 0;

  if (original > current && current > 0) {
    const savings = original - current;
    const discountPercent = Math.round((savings / original) * 100);
    return {
      hasOffer: true,
      original,
      current,
      savings,
      discountPercent,
    };
  }

  return {
    hasOffer: false,
    original: current,
    current,
    savings: 0,
    discountPercent: 0,
  };
}

export function filterCatalogProducts(
  products = [],
  { search = "", category = "Todas" } = {}
) {
  const term = search.trim().toLowerCase();

  return products.filter((item) => {
    const matchesCategory =
      !category ||
      category === "Todas" ||
      (item.category || item.category_id || "General") === category;
    if (!matchesCategory) return false;

    if (!term) return true;
    const haystack = [
      item.name,
      item.title,
      item.description,
      item.category,
      item.seller_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(term);
  });
}
