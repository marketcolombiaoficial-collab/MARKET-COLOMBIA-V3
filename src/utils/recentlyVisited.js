const RECENT_PRODUCTS_KEY = 'mc_recently_visited_v1';
const MAX_RECENT_ITEMS = 20;

export function getRecentlyVisitedProducts() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(RECENT_PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item) => item && (item.id || item.slug))
      .map((item) => ({
        id: item.id || item.slug,
        slug: item.slug || String(item.id),
        title: item.title || 'Producto',
        price: Number(item.price) || 0,
        image:
          item.image ||
          'https://placehold.co/300x300/e2e8f0/123B5D?text=Market+Colombia',
        seller_name: item.seller_name || 'Market Colombia Oficial',
        shipping_type: item.shipping_type || 'Envío Col',
        visited_at: item.visited_at || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function recordVisitedProduct(product) {
  if (!product || (!product.id && !product.slug)) {
    return getRecentlyVisitedProducts();
  }

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }

    const itemId = product.id || product.slug;
    const itemSlug = product.slug || String(product.id);
    const firstImage =
      (Array.isArray(product.images) && product.images[0]) ||
      product.image_url ||
      product.image ||
      'https://placehold.co/300x300/e2e8f0/123B5D?text=Market+Colombia';

    const newEntry = {
      id: itemId,
      slug: itemSlug,
      title: product.title || 'Producto',
      price: Number(product.price) || 0,
      image: firstImage,
      seller_name: product.seller_name || 'Market Colombia Oficial',
      shipping_type: product.shipping_type || 'Envío Col',
      visited_at: new Date().toISOString(),
    };

    const existing = getRecentlyVisitedProducts();
    const withoutDuplicates = existing.filter(
      (entry) =>
        String(entry.id) !== String(newEntry.id) &&
        String(entry.slug) !== String(newEntry.slug)
    );

    const updated = [newEntry, ...withoutDuplicates].slice(0, MAX_RECENT_ITEMS);
    window.localStorage.setItem(RECENT_PRODUCTS_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return getRecentlyVisitedProducts();
  }
}

export function removeVisitedProduct(idOrSlug) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const current = getRecentlyVisitedProducts();
    const filtered = current.filter(
      (item) =>
        String(item.id) !== String(idOrSlug) &&
        String(item.slug) !== String(idOrSlug)
    );
    window.localStorage.setItem(RECENT_PRODUCTS_KEY, JSON.stringify(filtered));
    return filtered;
  } catch {
    return [];
  }
}

export function clearRecentlyVisitedProducts() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(RECENT_PRODUCTS_KEY);
  } catch {
    // Ignorar errores de almacenamiento
  }
}
