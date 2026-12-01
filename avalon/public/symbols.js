const drawings = {
  success: '<path d="M5 12l4 4L19 6"/>',
  fail: '<path d="M6 6l12 12M18 6L6 18"/>',
  rogueSuccess: '<path d="M5 12l4 4L19 6"/><path d="M17 14l1 2 3 .5-2 2 .5 3-2.5-1.5L14.5 22l.5-3-2-2 3-.5z"/>',
  rogueFail: '<path d="M5 5l11 11M16 5L5 16"/><path d="M17 14l1 2 3 .5-2 2 .5 3-2.5-1.5L14.5 22l.5-3-2-2 3-.5z"/>',
  magic: '<path d="M12 4c-7 0-10 9-4 13s13-1 10-6-10-4-9 0 6 3 5 0"/><path d="M12 1v3M20 4l-2 2M4 4l2 2"/>',
  goodMessage: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M3 6l9 7 9-7M8 15l3 3 5-5"/>',
  evilMessage: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M3 6l9 7 9-7M9 14l6 5M15 14l-6 5"/>',
  good: '<path d="M12 2l8 3v7c0 5-8 10-8 10S4 17 4 12V5z"/><path d="M8 11l3 3 5-6"/>',
  evil: '<path d="M12 2c-1 5 6 6 3 11 3-1 4-4 4-4 5 8-1 13-7 13S1 15 7 8c-1 4 1 5 2 5-2-5 1-8 3-11z"/>',
  immediate: '<path d="M3 7l4 4 5-8 5 8 4-4-2 12H5zM5 22h14"/>',
  retained: '<path d="M12 2c-5 4-3 8 0 10 3-2 5-6 0-10zM9 14c-8-9-12 1-5 3l5-3zM15 14c8-9 12 1 5 3l-5-3zM8 18h8M12 12v10M9 22h6"/>',
  permanent: '<path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18"/><circle cx="12" cy="12" r="4"/>',
};
const labels = {
  success:'Quest Success', fail:'Quest Fail', rogueSuccess:'Rogue Success', rogueFail:'Rogue Fail',
  magic:'Magic', goodMessage:'Good Message, counts as Success', evilMessage:'Evil Message, counts as Fail',
  good:'Good allegiance', evil:'Evil allegiance', immediate:'Resolve immediately', retained:'Held until used', permanent:'Remains in play',
};
const plotTiming = {areYou:'immediate',strength:'immediate',nature:'immediate',honor:'immediate',charge:'permanent',king:'retained',ambush:'retained',lead:'retained',found:'retained'};

export function cardSymbol(kind) {
  if (!drawings[kind]) throw Error(`Unknown card symbol: ${kind}`);
  return `<svg class="card-symbol symbol-${kind}" viewBox="0 0 24 24" role="img" aria-label="${labels[kind]}"><title>${labels[kind]}</title><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${drawings[kind]}</g></svg>`;
}
export const plotSymbol = kind => cardSymbol(plotTiming[kind]);
