let itemDetailsCache = null;

const loadItemDetails = async () => {
  if (itemDetailsCache) return itemDetailsCache;
  if (typeof fetch !== 'function') return {};
  try {
    const response = await fetch('/data/itemDetails.json', {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return {};
    const parsed = await response.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      itemDetailsCache = parsed;
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
};

export const loadItemCatalog = async () => {
  const [module, detailsByKey] = await Promise.all([
    import('../data/itemCatalog.js'),
    loadItemDetails(),
  ]);
  if (!Array.isArray(module.itemCatalog)) throw new Error('Invalid item catalog');
  return module.itemCatalog.map((item) => ({
    ...item,
    details: detailsByKey[item.key] ?? null,
  }));
};
