// Ticket to Ride (Europe + Nordic Countries): map data and the read-only rule checks.
// Shared by the Worker (src/engine.js) and the browser, so both compute payment options the same way.
// Every function here reads a plain game state and never changes it.
export const COLORS = ['purple', 'white', 'blue', 'yellow', 'orange', 'black', 'red', 'green'];
export const CARD_TYPES = [...COLORS, 'loco'];
export const PLAYER_COLORS = ['red', 'blue', 'green', 'yellow', 'black'];

const EU_CITIES = {
  Amsterdam: [52.37, 4.9], Angora: [39.93, 32.86], Athina: [37.98, 23.73], Barcelona: [41.39, 2.17],
  Berlin: [52.52, 13.4], Brest: [48.39, -4.49], Brindisi: [40.63, 17.94], Bruxelles: [50.85, 4.35],
  Bucuresti: [44.43, 26.1], Budapest: [47.5, 19.04], Cadiz: [36.53, -6.29], Constantinople: [41.01, 28.98],
  Danzig: [54.35, 18.65], Dieppe: [49.92, 1.08], Edinburgh: [56.2, -2.2], Erzurum: [39.9, 41.27],
  Essen: [51.46, 7.01], Frankfurt: [50.11, 8.68], Kharkov: [49.99, 36.23], 'København': [55.68, 11.0],
  Kyiv: [50.45, 30.52], Lisboa: [38.72, -9.14], London: [51.51, -0.13], Madrid: [40.42, -3.7],
  Marseille: [43.3, 5.37], Moskva: [55.76, 37.62], 'München': [48.14, 11.58], Palermo: [38.12, 13.36],
  Pamplona: [42.81, -1.64], Paris: [48.86, 2.35], Petrograd: [59.93, 30.34], Riga: [56.95, 24.11],
  Roma: [41.9, 12.5], Rostov: [47.24, 39.7], Sarajevo: [43.86, 18.41], Sevastopol: [44.6, 33.52],
  Smolensk: [54.78, 32.05], Smyrna: [38.42, 27.14], Sochi: [43.6, 39.73], Sofia: [42.7, 23.32],
  Stockholm: [59.33, 18.07], Venezia: [45.44, 12.32], Warszawa: [52.23, 21.01], Wien: [48.21, 16.37],
  Wilno: [54.69, 25.28], Zagrab: [45.81, 15.98], 'Zürich': [47.38, 8.54],
};
// [a, b, length, colour, { t: tunnel, f: locomotive spaces on a ferry, any4: Murmansk–Lieksa }]
const EU_ROUTES = [
  ['Amsterdam', 'Bruxelles', 1, 'black'], ['Amsterdam', 'Essen', 3, 'yellow'], ['Amsterdam', 'Frankfurt', 2, 'white'],
  ['Amsterdam', 'London', 2, 'gray', { f: 2 }], ['Angora', 'Constantinople', 2, 'gray', { t: 1 }],
  ['Angora', 'Erzurum', 3, 'black'], ['Angora', 'Smyrna', 3, 'orange', { t: 1 }], ['Athina', 'Brindisi', 4, 'gray', { f: 1 }],
  ['Athina', 'Sarajevo', 4, 'green'], ['Athina', 'Smyrna', 2, 'gray', { f: 1 }], ['Athina', 'Sofia', 3, 'purple'],
  ['Barcelona', 'Madrid', 2, 'yellow'], ['Barcelona', 'Marseille', 4, 'gray'], ['Barcelona', 'Pamplona', 2, 'gray', { t: 1 }],
  ['Berlin', 'Danzig', 4, 'gray'], ['Berlin', 'Essen', 2, 'blue'], ['Berlin', 'Frankfurt', 3, 'black'], ['Berlin', 'Frankfurt', 3, 'red'],
  ['Berlin', 'Warszawa', 4, 'purple'], ['Berlin', 'Warszawa', 4, 'yellow'], ['Berlin', 'Wien', 3, 'green'],
  ['Brest', 'Dieppe', 2, 'orange'], ['Brest', 'Pamplona', 4, 'purple'], ['Brest', 'Paris', 3, 'black'],
  ['Brindisi', 'Palermo', 3, 'gray', { f: 1 }], ['Brindisi', 'Roma', 2, 'white'], ['Bruxelles', 'Dieppe', 2, 'green'],
  ['Bruxelles', 'Frankfurt', 2, 'blue'], ['Bruxelles', 'Paris', 2, 'yellow'], ['Bruxelles', 'Paris', 2, 'red'],
  ['Bucuresti', 'Budapest', 4, 'gray', { t: 1 }], ['Bucuresti', 'Constantinople', 3, 'yellow'], ['Bucuresti', 'Kyiv', 4, 'gray'],
  ['Bucuresti', 'Sevastopol', 4, 'white'], ['Bucuresti', 'Sofia', 2, 'gray', { t: 1 }], ['Budapest', 'Kyiv', 6, 'gray', { t: 1 }],
  ['Budapest', 'Sarajevo', 3, 'purple'], ['Budapest', 'Wien', 1, 'red'], ['Budapest', 'Wien', 1, 'white'],
  ['Budapest', 'Zagrab', 2, 'orange'], ['Cadiz', 'Lisboa', 2, 'blue'], ['Cadiz', 'Madrid', 3, 'orange'],
  ['Constantinople', 'Sevastopol', 4, 'gray', { f: 2 }], ['Constantinople', 'Smyrna', 2, 'gray', { t: 1 }],
  ['Constantinople', 'Sofia', 3, 'blue'], ['Danzig', 'Riga', 3, 'black'], ['Danzig', 'Warszawa', 2, 'gray'],
  ['Dieppe', 'London', 2, 'gray', { f: 1 }], ['Dieppe', 'London', 2, 'gray', { f: 1 }], ['Dieppe', 'Paris', 1, 'purple'],
  ['Edinburgh', 'London', 4, 'black'], ['Edinburgh', 'London', 4, 'orange'], ['Erzurum', 'Sevastopol', 4, 'gray', { f: 2 }],
  ['Erzurum', 'Sochi', 3, 'red', { t: 1 }], ['Essen', 'Frankfurt', 2, 'green'], ['Essen', 'København', 3, 'gray', { f: 1 }],
  ['Essen', 'København', 3, 'gray', { f: 1 }], ['Frankfurt', 'München', 2, 'purple'], ['Frankfurt', 'Paris', 3, 'white'],
  ['Frankfurt', 'Paris', 3, 'orange'], ['Kharkov', 'Kyiv', 4, 'gray'], ['Kharkov', 'Moskva', 4, 'gray'],
  ['Kharkov', 'Rostov', 2, 'green'], ['København', 'Stockholm', 3, 'yellow'], ['København', 'Stockholm', 3, 'white'],
  ['Kyiv', 'Smolensk', 3, 'red'], ['Kyiv', 'Warszawa', 4, 'gray'], ['Kyiv', 'Wilno', 2, 'gray'], ['Lisboa', 'Madrid', 3, 'purple'],
  ['Madrid', 'Pamplona', 3, 'black', { t: 1 }], ['Madrid', 'Pamplona', 3, 'white', { t: 1 }], ['Marseille', 'Pamplona', 4, 'red'],
  ['Marseille', 'Paris', 4, 'gray'], ['Marseille', 'Roma', 4, 'gray', { t: 1 }], ['Marseille', 'Zürich', 2, 'purple', { t: 1 }],
  ['Moskva', 'Petrograd', 4, 'white'], ['Moskva', 'Smolensk', 2, 'orange'], ['München', 'Venezia', 2, 'blue', { t: 1 }],
  ['München', 'Wien', 3, 'orange'], ['München', 'Zürich', 2, 'yellow', { t: 1 }], ['Palermo', 'Roma', 4, 'gray', { f: 1 }],
  ['Palermo', 'Smyrna', 6, 'gray', { f: 2 }], ['Pamplona', 'Paris', 4, 'blue'], ['Pamplona', 'Paris', 4, 'green'],
  ['Paris', 'Zürich', 3, 'gray', { t: 1 }], ['Petrograd', 'Riga', 4, 'gray'], ['Petrograd', 'Stockholm', 8, 'gray', { t: 1 }],
  ['Petrograd', 'Wilno', 4, 'blue'], ['Riga', 'Wilno', 4, 'green'], ['Roma', 'Venezia', 2, 'black'], ['Rostov', 'Sevastopol', 4, 'gray'],
  ['Rostov', 'Sochi', 2, 'gray'], ['Sarajevo', 'Sofia', 2, 'gray', { t: 1 }], ['Sarajevo', 'Zagrab', 3, 'red'],
  ['Sevastopol', 'Sochi', 2, 'gray', { f: 1 }], ['Smolensk', 'Wilno', 3, 'yellow'], ['Venezia', 'Zagrab', 2, 'gray'],
  ['Venezia', 'Zürich', 2, 'green', { t: 1 }], ['Warszawa', 'Wien', 4, 'blue'], ['Warszawa', 'Wilno', 3, 'red'],
  ['Wien', 'Zagrab', 2, 'gray'],
];
const EU_LONG = [
  ['Brest', 'Petrograd', 20], ['Cadiz', 'Stockholm', 21], ['Edinburgh', 'Athina', 21],
  ['København', 'Erzurum', 21], ['Lisboa', 'Danzig', 20], ['Palermo', 'Moskva', 20],
];
const EU_TICKETS = [
  ['Amsterdam', 'Pamplona', 7], ['Amsterdam', 'Wilno', 12], ['Angora', 'Kharkov', 10], ['Athina', 'Angora', 5],
  ['Athina', 'Wilno', 11], ['Barcelona', 'Bruxelles', 8], ['Barcelona', 'München', 8], ['Berlin', 'Bucuresti', 8],
  ['Berlin', 'Moskva', 12], ['Berlin', 'Roma', 9], ['Brest', 'Marseille', 7], ['Brest', 'Venezia', 8],
  ['Bruxelles', 'Danzig', 9], ['Budapest', 'Sofia', 5], ['Edinburgh', 'Paris', 7], ['Essen', 'Kyiv', 10],
  ['Frankfurt', 'København', 5], ['Frankfurt', 'Smolensk', 13], ['Kyiv', 'Petrograd', 6], ['Kyiv', 'Sochi', 8],
  ['London', 'Berlin', 7], ['London', 'Wien', 10], ['Madrid', 'Dieppe', 8],
  ['Madrid', 'Zürich', 8], ['Marseille', 'Essen', 8], ['Palermo', 'Constantinople', 8], ['Paris', 'Wien', 8],
  ['Paris', 'Zagrab', 7], ['Riga', 'Bucuresti', 10], ['Roma', 'Smyrna', 8], ['Rostov', 'Erzurum', 5],
  ['Sarajevo', 'Sevastopol', 8], ['Smolensk', 'Rostov', 8], ['Sofia', 'Smyrna', 5], ['Stockholm', 'Wien', 11],
  ['Venezia', 'Constantinople', 10], ['Warszawa', 'Smolensk', 6], ['Zagrab', 'Brindisi', 6], ['Zürich', 'Brindisi', 6],
  ['Zürich', 'Budapest', 6],
];

const NO_CITIES = {
  'Ålborg': [57.05, 9.92], 'Århus': [56.16, 10.2], 'København': [55.68, 12.57], 'Göteborg': [57.71, 11.97],
  Karlskrona: [56.16, 15.59], 'Norrköping': [58.59, 16.19], 'Örebro': [59.27, 15.21], Stockholm: [59.33, 18.07],
  Oslo: [59.91, 10.75], Kristiansand: [58.15, 8.0], Stavanger: [58.97, 5.73], Bergen: [60.39, 5.32],
  Lillehammer: [61.12, 10.47], 'Åndalsnes': [62.57, 7.69], Trondheim: [63.43, 10.4], 'Östersund': [63.18, 14.64],
  Sundsvall: [62.39, 17.31], 'Umeå': [63.83, 20.26], 'Mo i Rana': [66.31, 14.14], 'Bodø': [67.28, 14.4],
  Narvik: [68.44, 17.43], 'Tromsø': [69.65, 18.96], Kiruna: [67.86, 20.23], 'Luleå': [65.58, 22.15],
  'Honningsvåg': [70.98, 25.97], Murmansk: [68.97, 33.08], Rovaniemi: [66.5, 25.73], Tornio: [65.85, 24.15],
  Oulu: [65.01, 25.47], Kajaani: [64.23, 27.73], Lieksa: [63.32, 30.02], Kuopio: [62.89, 27.68],
  Vaasa: [63.1, 21.62], Tampere: [61.5, 23.79], Lahti: [60.98, 25.66], Turku: [60.45, 22.27],
  Helsinki: [60.17, 24.94], Imatra: [61.17, 28.77], Tallinn: [59.44, 24.75],
};
const NO_ROUTES = [
  ['Ålborg', 'Århus', 1, 'gray'], ['Århus', 'København', 1, 'green'], ['Århus', 'København', 1, 'purple'],
  ['Ålborg', 'Göteborg', 2, 'gray', { f: 1 }], ['Ålborg', 'Kristiansand', 3, 'gray', { f: 1 }], ['Ålborg', 'Kristiansand', 3, 'gray', { f: 1 }],
  ['København', 'Göteborg', 2, 'black'], ['København', 'Göteborg', 2, 'red'], ['København', 'Karlskrona', 4, 'yellow'],
  ['Göteborg', 'Oslo', 2, 'green'], ['Göteborg', 'Oslo', 2, 'white'], ['Göteborg', 'Örebro', 2, 'purple'],
  ['Göteborg', 'Norrköping', 3, 'blue'], ['Karlskrona', 'Norrköping', 3, 'red'], ['Norrköping', 'Stockholm', 1, 'purple'],
  ['Norrköping', 'Stockholm', 1, 'white'], ['Örebro', 'Stockholm', 2, 'blue'], ['Örebro', 'Norrköping', 2, 'yellow'],
  ['Oslo', 'Örebro', 4, 'orange'], ['Oslo', 'Kristiansand', 2, 'orange'], ['Kristiansand', 'Stavanger', 3, 'orange', { f: 1 }],
  ['Stavanger', 'Bergen', 2, 'gray', { f: 1 }], ['Stavanger', 'Bergen', 2, 'gray', { f: 1 }], ['Bergen', 'Oslo', 4, 'red', { t: 1 }],
  ['Bergen', 'Oslo', 4, 'blue', { t: 1 }], ['Bergen', 'Åndalsnes', 5, 'gray', { f: 1 }], ['Oslo', 'Lillehammer', 2, 'purple'],
  ['Lillehammer', 'Åndalsnes', 3, 'green', { t: 1 }], ['Lillehammer', 'Trondheim', 3, 'yellow'], ['Åndalsnes', 'Trondheim', 2, 'white'],
  ['Trondheim', 'Östersund', 3, 'orange', { t: 1 }], ['Östersund', 'Sundsvall', 2, 'black'], ['Örebro', 'Östersund', 6, 'black'],
  ['Stockholm', 'Sundsvall', 4, 'yellow'], ['Stockholm', 'Sundsvall', 4, 'green'], ['Sundsvall', 'Umeå', 3, 'purple'],
  ['Umeå', 'Luleå', 3, 'red'], ['Luleå', 'Tornio', 1, 'gray'], ['Luleå', 'Kiruna', 3, 'orange'], ['Kiruna', 'Narvik', 2, 'gray', { t: 1 }],
  ['Bodø', 'Narvik', 3, 'green', { f: 1 }], ['Narvik', 'Tromsø', 3, 'gray', { f: 1 }], ['Tromsø', 'Honningsvåg', 4, 'gray', { f: 2 }],
  ['Honningsvåg', 'Murmansk', 6, 'gray', { f: 2 }], ['Mo i Rana', 'Bodø', 2, 'yellow', { t: 1 }], ['Trondheim', 'Mo i Rana', 6, 'gray', { t: 1 }],
  ['Mo i Rana', 'Umeå', 4, 'blue', { t: 1 }], ['Tornio', 'Rovaniemi', 1, 'red'], ['Tornio', 'Oulu', 1, 'blue'],
  ['Kiruna', 'Rovaniemi', 5, 'gray'], ['Oulu', 'Kajaani', 2, 'green'], ['Oulu', 'Vaasa', 3, 'yellow'], ['Kajaani', 'Lieksa', 2, 'orange'],
  ['Kajaani', 'Kuopio', 2, 'white'], ['Lieksa', 'Kuopio', 1, 'gray'], ['Murmansk', 'Lieksa', 9, 'gray', { any4: 1 }],
  ['Rovaniemi', 'Honningsvåg', 6, 'orange', { t: 1 }], ['Vaasa', 'Umeå', 1, 'gray', { f: 1 }], ['Vaasa', 'Tampere', 2, 'blue'],
  ['Vaasa', 'Sundsvall', 3, 'gray', { f: 1 }], ['Kuopio', 'Imatra', 3, 'orange'], ['Kuopio', 'Tampere', 4, 'yellow'],
  ['Tampere', 'Lahti', 1, 'gray'], ['Tampere', 'Turku', 1, 'white'], ['Tampere', 'Helsinki', 2, 'orange'], ['Turku', 'Helsinki', 1, 'yellow'],
  ['Helsinki', 'Lahti', 1, 'purple'], ['Helsinki', 'Imatra', 3, 'white'], ['Lahti', 'Imatra', 2, 'blue'],
  ['Turku', 'Stockholm', 3, 'gray', { f: 1 }], ['Turku', 'Stockholm', 3, 'gray', { f: 1 }], ['Helsinki', 'Tallinn', 2, 'gray', { f: 1 }],
  ['Helsinki', 'Tallinn', 2, 'gray', { f: 1 }], ['Stockholm', 'Tallinn', 4, 'gray', { f: 2 }], ['Oulu', 'Rovaniemi', 2, 'black'],
];

function project(cities, cosLat, nudge = {}) {
  const pts = Object.entries(cities).map(([name, [lat, lon]]) => ({ name, x: lon * cosLat, y: -lat }));
  const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
  const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
  const w = maxX - minX, h = maxY - minY, pad = 0.06, out = {};
  for (const p of pts) {
    const [dx, dy] = nudge[p.name] || [0, 0];
    out[p.name] = {
      id: p.name, name: p.name, lat: cities[p.name][0], lon: cities[p.name][1],
      x: pad + (1 - 2 * pad) * (p.x - minX) / w + dx, y: pad + (1 - 2 * pad) * (p.y - minY) / h + dy,
    };
  }
  return { cities: out, aspect: w / h };
}

function buildRoutes(raw) {
  const routes = raw.map(([a, b, len, color, o = {}], i) => ({
    id: 'r' + i, a, b, len, color, tunnel: !!o.t, ferry: o.f || 0, any4: !!o.any4, twin: null, lane: 0,
  }));
  const byPair = {};
  for (const r of routes) (byPair[[r.a, r.b].sort().join('|')] ||= []).push(r);
  for (const g of Object.values(byPair)) if (g.length === 2) { g[0].twin = g[1].id; g[1].twin = g[0].id; g[0].lane = -1; g[1].lane = 1; }
  return routes;
}

function shortest(routes, a, b) {
  const dist = { [a]: 0 }, done = new Set();
  for (;;) {
    let cur = null;
    for (const c in dist) if (!done.has(c) && (cur === null || dist[c] < dist[cur])) cur = c;
    if (cur === null) return Infinity;
    if (cur === b) return dist[b];
    done.add(cur);
    for (const r of routes) {
      const o = r.a === cur ? r.b : r.b === cur ? r.a : null;
      if (o && !done.has(o) && (dist[o] === undefined || dist[cur] + r.len < dist[o])) dist[o] = dist[cur] + r.len;
    }
  }
}

export function seededRng(seed) {
  let s = seed >>> 0;
  return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const ticket = (long) => ([a, b, pts]) => ({ id: a + '-' + b, a, b, pts, long });

export const MAPS = {
  europe: {
    id: 'europe', name: 'Europe', publisherNote: 'Ticket to Ride Europe',
    ...project(EU_CITIES, Math.cos(48 * Math.PI / 180), { Edinburgh: [0.01, 0.02], London: [0.02, 0.0], Dieppe: [0.005, 0.0] }),
    routes: buildRoutes(EU_ROUTES), tickets: EU_TICKETS.map(ticket(false)), longTickets: EU_LONG.map(ticket(true)),
    rules: {
      players: [2, 5], trains: 45, stations: 3, startHand: 4, deal: { long: 1, short: 3 }, keep: 2,
      locoMode: 'wild', faceUpLocoLimit: true, threeLocoReset: true, ferryAny3: false, returnTickets: true,
      doublesNeed: 4, scoring: { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 8: 21 }, longestBonus: 10, globetrotter: 0,
    },
  },
  nordic: {
    id: 'nordic', name: 'Nordic Countries', publisherNote: 'Ticket to Ride Nordic Countries',
    ...project(NO_CITIES, Math.cos(63 * Math.PI / 180)),
    routes: buildRoutes(NO_ROUTES), longTickets: [],
    rules: {
      players: [2, 3], trains: 40, stations: 0, startHand: 4, deal: { long: 0, short: 5 }, keep: 2,
      locoMode: 'tunnelFerry', faceUpLocoLimit: false, threeLocoReset: false, ferryAny3: true, returnTickets: false,
      doublesNeed: 3, scoring: { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 9: 27 }, longestBonus: 0, globetrotter: 10,
    },
  },
};
// The Nordic ticket list is generated deterministically: city pairs valued by their shortest train distance.
{
  const m = MAPS.nordic, r = seededRng(1903), names = Object.keys(m.cities), seen = new Set();
  m.tickets = [];
  while (m.tickets.length < 46) {
    const a = names[Math.floor(r() * names.length)], b = names[Math.floor(r() * names.length)];
    const key = [a, b].sort().join('|');
    if (a === b || seen.has(key)) continue;
    const d = shortest(m.routes, a, b);
    if (d < 4 || d > 22) continue;
    seen.add(key); m.tickets.push({ id: a + '-' + b, a, b, pts: d, long: false });
  }
}
for (const m of Object.values(MAPS)) {
  m.routeById = Object.fromEntries(m.routes.map(r => [r.id, r]));
  m.summary = `${Object.keys(m.cities).length} cities, ${m.routes.length} routes, ${m.routes.filter(r => r.tunnel).length} tunnels, ${m.routes.filter(r => r.ferry).length} ferries`;
}

export const emptyHand = () => Object.fromEntries(CARD_TYPES.map(c => [c, 0]));
export const handCount = h => CARD_TYPES.reduce((s, c) => s + (h[c] || 0), 0);
export const describeCost = cost => CARD_TYPES.filter(c => cost[c]).map(c => `${cost[c]}× ${c}`).join(' + ');
const rulesOf = s => MAPS[s.map].rules;

// 'open' | 'claimed' | 'ownTwin' (you hold the parallel route) | 'closed' (parallel taken, too few players for doubles)
export function routeState(s, route, pIdx) {
  if (s.claims[route.id] !== undefined) return 'claimed';
  if (route.twin) {
    const owner = s.claims[route.twin];
    if (owner !== undefined) {
      if (owner === pIdx) return 'ownTwin';
      if (s.players.length < rulesOf(s).doublesNeed) return 'closed';
    }
  }
  return 'open';
}

export function canTakeFace(s, slot) {
  if (s.phase !== 'idle') return false;
  const c = s.faceUp[slot];
  if (!c) return false;
  return !(c === 'loco' && rulesOf(s).faceUpLocoLimit && s.drawn === 1);
}

// Takes n cards from `left` into `cost` as stand-ins, sparing `avoid` and locomotives while other cards remain.
function takeAny(left, cost, n, avoid) {
  let got = 0;
  while (got < n) {
    const c = CARD_TYPES.filter(k => left[k] > 0).sort((x, y) => (x === avoid) - (y === avoid) || (x === 'loco') - (y === 'loco') || left[y] - left[x])[0];
    if (!c) break;
    left[c]--; cost[c]++; got++;
  }
  return got;
}

// One greedy way to pay per usable colour, plus all-locomotive where legal. `any` counts stand-in cards.
export function paymentOptions(s, route, pIdx) {
  const R = rulesOf(s), p = s.players[pIdx], h = p.hand;
  if (routeState(s, route, pIdx) !== 'open' || p.trains < route.len) return [];
  const locoOk = R.locoMode === 'wild' || route.tunnel || route.ferry > 0;
  const opts = [];
  for (const c of route.color === 'gray' ? COLORS : [route.color]) {
    const cost = emptyHand(), left = { ...h }, colourSpaces = route.len - route.ferry;
    let any = 0;
    const useC = Math.min(left[c], colourSpaces); cost[c] += useC; left[c] -= useC;
    let needLoco = route.ferry + (colourSpaces - useC);
    if (!locoOk && colourSpaces - useC > 0) {
      if (!route.any4) continue;
      const missing = colourSpaces - useC;
      if (handCount(left) < missing * 4) continue;
      any = takeAny(left, cost, missing * 4, c);
    } else {
      const useL = Math.min(left.loco, needLoco); cost.loco += useL; left.loco -= useL; needLoco -= useL;
      if (needLoco > 0) {
        if (!R.ferryAny3 || !route.ferry || needLoco > route.ferry || handCount(left) < needLoco * 3) continue;
        any = takeAny(left, cost, needLoco * 3, c);
      }
    }
    if (useC === 0 && route.color === 'gray' && cost.loco + any < route.len) continue;
    opts.push({ color: useC ? c : 'loco', cost, any, label: describeCost(cost) });
  }
  if (locoOk && h.loco >= route.len) {
    const cost = emptyHand(); cost.loco = route.len;
    opts.push({ color: 'loco', cost, any: 0, label: describeCost(cost) });
  }
  const seen = new Set();
  return opts.filter(o => !seen.has(o.label) && seen.add(o.label))
    .sort((x, y) => (x.cost.loco + x.any) - (y.cost.loco + y.any));
}

export function stationOptions(s, pIdx) {
  const R = rulesOf(s), p = s.players[pIdx];
  if (!R.stations || !p.stationsLeft) return [];
  const n = R.stations - p.stationsLeft + 1, out = [];
  for (const c of COLORS) {
    if (!p.hand[c]) continue;
    const cost = emptyHand(); cost[c] = Math.min(p.hand[c], n); cost.loco = n - cost[c];
    if (cost.loco <= p.hand.loco) out.push({ color: c, cost, label: describeCost(cost) });
  }
  if (p.hand.loco >= n) { const cost = emptyHand(); cost.loco = n; out.push({ color: 'loco', cost, label: describeCost(cost) }); }
  return out;
}

function connected(routes, a, b) {
  const seen = new Set([a]), q = [a];
  while (q.length) {
    const c = q.shift(); if (c === b) return true;
    for (const r of routes) { const o = r.a === c ? r.b : r.b === c ? r.a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o); } }
  }
  return false;
}
// Own routes, plus each own station may borrow one opponent route touching its city.
export function ticketDone(s, pIdx, t) {
  const routes = MAPS[s.map].routes;
  const own = routes.filter(r => s.claims[r.id] === pIdx);
  const choices = Object.keys(s.stations).filter(c => s.stations[c] === pIdx)
    .map(c => [null, ...routes.filter(r => s.claims[r.id] !== undefined && s.claims[r.id] !== pIdx && (r.a === c || r.b === c))]);
  const combos = choices.reduce((acc, ch) => acc.flatMap(a => ch.map(x => [...a, x])), [[]]);
  return combos.some(extra => connected([...own, ...extra.filter(Boolean)], t.a, t.b));
}

export function longestPath(s, pIdx) {
  const own = MAPS[s.map].routes.filter(r => s.claims[r.id] === pIdx);
  let best = 0;
  const walk = (city, used, len) => {
    best = Math.max(best, len);
    for (const r of own) if (!used.has(r.id) && (r.a === city || r.b === city)) { used.add(r.id); walk(r.a === city ? r.b : r.a, used, len + r.len); used.delete(r.id); }
  };
  for (const c of new Set(own.flatMap(r => [r.a, r.b]))) walk(c, new Set(), 0);
  return best;
}

// Cheapest path for a ticket through routes the player owns (free) or could still claim; null if cut off.
export function ticketPath(s, pIdx, t) {
  const routes = MAPS[s.map].routes.filter(r => s.claims[r.id] === pIdx || routeState(s, r, pIdx) === 'open');
  const cost = r => (s.claims[r.id] === pIdx ? 0 : r.len);
  const dist = { [t.a]: 0 }, via = {}, done = new Set();
  for (;;) {
    let cur = null;
    for (const c in dist) if (!done.has(c) && (cur === null || dist[c] < dist[cur])) cur = c;
    if (cur === null) return null;
    if (cur === t.b) break;
    done.add(cur);
    for (const r of routes) {
      const o = r.a === cur ? r.b : r.b === cur ? r.a : null;
      if (o && !done.has(o) && (dist[o] === undefined || dist[cur] + cost(r) < dist[o])) { dist[o] = dist[cur] + cost(r); via[o] = r.id; }
    }
  }
  const ids = [];
  for (let c = t.b; c !== t.a;) { const r = MAPS[s.map].routeById[via[c]]; ids.push(r.id); c = r.a === c ? r.b : r.a; }
  return ids.reverse();
}
