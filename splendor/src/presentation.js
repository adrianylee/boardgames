// Presentation data never enters game state or the rules reducer.
export function createPresentation(overlay = {}) {
  for (const key of Object.keys(overlay)) {
    if (!['labels', 'assets'].includes(key)) throw new Error(`Unknown overlay field: ${key}`);
  }
  const data = structuredClone(overlay);
  for (const group of Object.values(data)) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) throw new Error('Overlay groups must be objects');
    for (const entries of Object.values(group)) {
      if (!entries || typeof entries !== 'object' || Array.isArray(entries) || !Object.values(entries).every(v => typeof v === 'string')) {
        throw new Error('Overlay entries must map stable IDs to strings');
      }
    }
  }
  return Object.freeze({
    label(category, id, fallback = id) {
      return Object.hasOwn(data.labels ?? {}, category) && Object.hasOwn(data.labels[category], id) ? data.labels[category][id] : fallback;
    },
    asset(category, id) {
      return Object.hasOwn(data.assets ?? {}, category) && Object.hasOwn(data.assets[category], id) ? data.assets[category][id] : null;
    },
  });
}
