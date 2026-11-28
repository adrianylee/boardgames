export const AUCTION_SYMBOLS = {
  open: {name:'Open auction',short:'Open',meaning:'Anyone may raise the bid',paths:'<path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/>'},
  once: {name:'One offer auction',short:'One offer',meaning:'One clockwise offer from each player',paths:'<path d="M4 12h16m-6-6 6 6-6 6"/><path d="M5 4v4"/>'},
  hidden: {name:'Hidden auction',short:'Hidden',meaning:'Everyone locks a secret bid',paths:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>'},
  fixed: {name:'Fixed price auction',short:'Fixed',meaning:'First buyer accepts the stated price',paths:'<path d="M3 4h9l9 9-8 8-10-10Z"/><circle cx="8" cy="9" r="1.5"/>'},
  double: {name:'Double auction',short:'2×',meaning:'Pair with a non-Double work by the same artist',paths:'<rect x="3" y="3" width="13" height="16" rx="1"/><path d="M18 6h3v15H8v-2"/><path d="M6 9c0-4 7-4 7 0 0 2-7 3-7 6h7"/>'},
};
const escape = text => text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
export function auctionSymbol(type, compact=false) {
  const symbol=AUCTION_SYMBOLS[type];
  if(!symbol) throw Error(`Unknown auction symbol: ${type}`);
  return `<span class="auction-badge" data-auction-symbol="${type}" role="img" aria-label="${symbol.name}" title="${escape(symbol.name+'. '+symbol.meaning)}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${symbol.paths}</svg>${compact?'':`<span>${symbol.short}</span>`}</span>`;
}
