// Ticket to Ride prototype core: map data + rules engine shared by all three prototype renderers.
// Map data is hand-entered from the rulebooks and memory of the boards; positions come from real
// lat/lon. Nordic routes are approximate. Throwaway: the real build will re-derive this.
(function () {
  const COLORS = ['purple', 'white', 'blue', 'yellow', 'orange', 'black', 'red', 'green'];
  const CARD_TYPES = [...COLORS, 'loco'];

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
  // [a, b, len, color, opts] opts: t = tunnel, f = ferry locomotive count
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
    ['Wien', 'Zagrab', 2, 'gray'], ['Edinburgh', 'Amsterdam', 0, 'skip'],
  ].filter(r => r[3] !== 'skip');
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
    ['Lisboa', 'Danzig', 20], ['London', 'Berlin', 7], ['London', 'Wien', 10], ['Madrid', 'Dieppe', 8],
    ['Madrid', 'Zürich', 8], ['Marseille', 'Essen', 8], ['Palermo', 'Constantinople', 8], ['Paris', 'Wien', 8],
    ['Paris', 'Zagrab', 7], ['Riga', 'Bucuresti', 10], ['Roma', 'Smyrna', 8], ['Rostov', 'Erzurum', 5],
    ['Sarajevo', 'Sevastopol', 8], ['Smolensk', 'Rostov', 8], ['Sofia', 'Smyrna', 5], ['Stockholm', 'Wien', 11],
    ['Venezia', 'Constantinople', 10], ['Warszawa', 'Smolensk', 6], ['Zagrab', 'Brindisi', 6], ['Zürich', 'Brindisi', 6],
    ['Zürich', 'Budapest', 6],
  ].filter(t => !(t[0] === 'Lisboa' && t[1] === 'Danzig'));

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

  const SCORE_EU = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 8: 21 };
  const SCORE_NO = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 9: 27 };

  function project(cities, cosLat, nudge = {}) {
    const pts = Object.entries(cities).map(([name, [lat, lon]]) => ({ name, x: lon * cosLat, y: -lat }));
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
    const w = maxX - minX, h = maxY - minY, pad = 0.06;
    const out = {};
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
      id: 'r' + i, a, b, len, color, tunnel: !!o.t, ferry: o.f || 0, any4: !!o.any4, twin: null,
    }));
    const byPair = {};
    for (const r of routes) (byPair[[r.a, r.b].sort().join('|')] ||= []).push(r);
    for (const g of Object.values(byPair)) if (g.length === 2) { g[0].twin = g[1].id; g[1].twin = g[0].id; g[0].lane = -1; g[1].lane = 1; }
    for (const r of routes) r.lane ||= 0;
    return routes;
  }

  function shortest(map, a, b) {
    const dist = { [a]: 0 }, done = new Set();
    while (true) {
      let cur = null;
      for (const c in dist) if (!done.has(c) && (cur === null || dist[c] < dist[cur])) cur = c;
      if (cur === null) return Infinity;
      if (cur === b) return dist[b];
      done.add(cur);
      for (const r of map.routes) {
        const o = r.a === cur ? r.b : r.b === cur ? r.a : null;
        if (o && !done.has(o) && (dist[o] === undefined || dist[cur] + r.len < dist[o])) dist[o] = dist[cur] + r.len;
      }
    }
  }

  function rng(seed) {
    let s = seed >>> 0;
    return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  const eu = project(EU_CITIES, Math.cos(48 * Math.PI / 180), { Edinburgh: [0.01, 0.02], London: [0.02, 0.0], Dieppe: [0.005, 0.0] });
  const no = project(NO_CITIES, Math.cos(63 * Math.PI / 180));

  const MAPS = {
    europe: {
      id: 'europe', name: 'Europe', ...eu, routes: buildRoutes(EU_ROUTES),
      tickets: EU_TICKETS.map(([a, b, pts]) => ({ a, b, pts, long: false })),
      longTickets: EU_LONG.map(([a, b, pts]) => ({ a, b, pts, long: true })),
      rules: {
        players: [2, 5], trains: 45, stations: 3, startHand: 4, deal: { long: 1, short: 3 }, keep: 2,
        locoMode: 'wild', faceUpLocoLimit: true, threeLocoReset: true, ferryAny3: false,
        doublesNeed: 4, scoring: SCORE_EU, longestBonus: 10, globetrotter: 0,
      },
    },
    nordic: {
      id: 'nordic', name: 'Nordic Countries', ...no, routes: buildRoutes(NO_ROUTES), longTickets: [],
      rules: {
        players: [2, 3], trains: 40, stations: 0, startHand: 4, deal: { long: 0, short: 5 }, keep: 2,
        locoMode: 'tunnelFerry', faceUpLocoLimit: false, threeLocoReset: false, ferryAny3: true,
        doublesNeed: 3, scoring: SCORE_NO, longestBonus: 0, globetrotter: 10,
      },
    },
  };
  // Nordic ticket list is generated: city pairs valued by their shortest train distance.
  {
    const m = MAPS.nordic, r = rng(1903), names = Object.keys(m.cities), seen = new Set();
    m.tickets = [];
    while (m.tickets.length < 46) {
      const a = names[Math.floor(r() * names.length)], b = names[Math.floor(r() * names.length)];
      const key = [a, b].sort().join('|');
      if (a === b || seen.has(key)) continue;
      const d = shortest(m, a, b);
      if (d < 4 || d > 22) continue;
      seen.add(key); m.tickets.push({ a, b, pts: d, long: false });
    }
  }
  for (const m of Object.values(MAPS)) {
    const tunnels = m.routes.filter(r => r.tunnel).length, ferries = m.routes.filter(r => r.ferry).length;
    m.summary = `${Object.keys(m.cities).length} cities, ${m.routes.length} routes, ${tunnels} tunnels, ${ferries} ferries`;
  }

  const emptyHand = () => Object.fromEntries(CARD_TYPES.map(c => [c, 0]));
  const handCount = h => CARD_TYPES.reduce((s, c) => s + h[c], 0);

  function createGame(mapId, opts = {}) {
    const map = MAPS[mapId], R = map.rules;
    const rand = rng(opts.seed ?? (Date.now() & 0xffffffff));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const listeners = [];
    const names = opts.names || ['You', 'Ada', 'Bo', 'Cy', 'Dee'];
    const pcolors = opts.playerColors || ['red', 'blue', 'green', 'yellow', 'black'];
    const nPlayers = Math.min(Math.max(opts.players || 3, R.players[0]), R.players[1]);

    const G = {
      map, rules: R, turn: 0, phase: 'setup', drawn: 0, pending: null, log: [], lastRoundBy: null, finalTurnsLeft: null,
      claims: {}, stations: {}, deck: [], discard: [], faceUp: [], ticketDeck: [], scores: null,
      players: Array.from({ length: nPlayers }, (_, i) => ({
        idx: i, name: names[i], color: pcolors[i], bot: i !== 0, hand: emptyHand(), tickets: [], trains: R.trains,
        stationsLeft: R.stations, score: 0, offer: null,
      })),
    };
    const emit = ev => { G.log.push(ev); for (const l of listeners) l(ev, G); };
    G.on = fn => { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); };
    G.me = () => G.players[0];
    G.current = () => G.players[G.turn];

    for (const c of COLORS) for (let i = 0; i < 12; i++) G.deck.push(c);
    for (let i = 0; i < 14; i++) G.deck.push('loco');
    shuffle(G.deck);
    G.ticketDeck = shuffle(map.tickets.map(t => ({ ...t, id: t.a + '-' + t.b })));
    const longs = shuffle(map.longTickets.map(t => ({ ...t, id: t.a + '-' + t.b })));

    function pop() {
      if (!G.deck.length) {
        if (!G.discard.length) return null;
        G.deck = shuffle(G.discard); G.discard = []; emit({ type: 'shuffle' });
      }
      return G.deck.pop();
    }
    function refillFace(slot) {
      G.faceUp[slot] = pop();
      emit({ type: 'refill', slot, card: G.faceUp[slot] });
      checkThreeLoco();
    }
    function checkThreeLoco() {
      let guard = 0;
      while (R.threeLocoReset && G.faceUp.filter(c => c === 'loco').length >= 3 && guard++ < 5) {
        G.discard.push(...G.faceUp.filter(Boolean));
        G.faceUp = [0, 1, 2, 3, 4].map(() => pop());
        emit({ type: 'faceReset', cards: [...G.faceUp] });
      }
    }
    for (const p of G.players) for (let i = 0; i < R.startHand; i++) p.hand[pop()]++;
    G.faceUp = [0, 1, 2, 3, 4].map(() => pop());
    checkThreeLoco();
    for (const p of G.players) {
      p.offer = [...longs.splice(0, R.deal.long), ...G.ticketDeck.splice(0, R.deal.short)];
    }

    const err = msg => ({ ok: false, error: msg });
    const ok = (extra = {}) => ({ ok: true, ...extra });

    function endTurn() {
      const p = G.current();
      G.drawn = 0; G.pending = null; G.phase = 'idle';
      if (G.finalTurnsLeft !== null) {
        G.finalTurnsLeft--;
        if (G.finalTurnsLeft <= 0) return finish();
      } else if (p.trains <= 2) {
        G.lastRoundBy = p.idx; G.finalTurnsLeft = G.players.length;
        emit({ type: 'lastRound', player: p.idx });
      }
      G.turn = (G.turn + 1) % G.players.length;
      emit({ type: 'turn', player: G.turn });
    }

    G.setupKeep = function (pIdx, keepIds) {
      const p = G.players[pIdx];
      if (G.phase !== 'setup' || !p.offer) return err('Not choosing tickets');
      if (keepIds.length < R.keep) return err(`Keep at least ${R.keep}`);
      p.tickets.push(...p.offer.filter(t => keepIds.includes(t.id)));
      p.offer = null;
      emit({ type: 'ticketsKept', player: pIdx, count: keepIds.length });
      if (G.players.every(q => !q.offer)) { G.phase = 'idle'; emit({ type: 'turn', player: G.turn }); }
      return ok();
    };

    G.canTakeFace = function (slot) {
      if (G.phase !== 'idle') return false;
      const c = G.faceUp[slot];
      if (!c) return false;
      if (c === 'loco' && R.faceUpLocoLimit && G.drawn === 1) return false;
      return true;
    };
    G.takeFace = function (slot) {
      if (!G.canTakeFace(slot)) return err(G.faceUp[slot] === 'loco' ? 'A face-up locomotive must be your only card this turn' : 'Cannot draw now');
      const p = G.current(), card = G.faceUp[slot];
      p.hand[card]++;
      emit({ type: 'draw', player: p.idx, source: 'face', slot, card });
      G.drawn++;
      refillFace(slot);
      if ((card === 'loco' && R.faceUpLocoLimit) || G.drawn >= 2) endTurn();
      return ok({ card });
    };
    G.takeDeck = function () {
      if (G.phase !== 'idle') return err('Cannot draw now');
      const p = G.current(), card = pop();
      if (!card) return err('The deck is empty');
      p.hand[card]++;
      emit({ type: 'draw', player: p.idx, source: 'deck', card });
      G.drawn++;
      if (G.drawn >= 2 || (!G.deck.length && !G.discard.length)) endTurn();
      return ok({ card });
    };

    G.routeState = function (route, pIdx = G.turn) {
      if (G.claims[route.id] !== undefined) return 'claimed';
      if (route.twin) {
        const owner = G.claims[route.twin];
        if (owner !== undefined) {
          if (owner === pIdx) return 'ownTwin';
          if (G.players.length < R.doublesNeed) return 'closed';
        }
      }
      return 'open';
    };

    // Payment options: one greedy option per usable colour, plus all-locomotive where legal.
    G.paymentOptions = function (route, pIdx = G.turn) {
      const p = G.players[pIdx], h = p.hand;
      if (G.routeState(route, pIdx) !== 'open') return [];
      if (p.trains < route.len) return [];
      const locoOk = R.locoMode === 'wild' || route.tunnel || route.ferry > 0;
      const colors = route.color === 'gray' ? COLORS : [route.color];
      const opts = [];
      for (const c of colors) {
        const cost = emptyHand(), left = { ...h };
        let any = 0;
        const colourSpaces = route.len - route.ferry;
        const useC = Math.min(left[c], colourSpaces); cost[c] += useC; left[c] -= useC;
        let needLoco = route.ferry + (colourSpaces - useC);
        if (!locoOk && colourSpaces - useC > 0) {
          if (!route.any4) continue;
          const missing = colourSpaces - useC, pool = handCount(left);
          if (pool < missing * 4) continue;
          any = take(left, cost, missing * 4, c); needLoco = 0;
        } else {
          const useL = Math.min(left.loco, needLoco); cost.loco += useL; left.loco -= useL; needLoco -= useL;
          if (needLoco > 0) {
            if (!R.ferryAny3 || !route.ferry) continue;
            if (needLoco > route.ferry) continue;
            if (handCount(left) < needLoco * 3) continue;
            any = take(left, cost, needLoco * 3, c);
          }
        }
        if (useC === 0 && route.color === 'gray' && cost.loco < route.len) continue;
        opts.push({ color: c, cost, any, label: describe(cost) });
      }
      if (locoOk && h.loco >= route.len) {
        const cost = emptyHand(); cost.loco = route.len;
        opts.push({ color: 'loco', cost, any: 0, label: describe(cost) });
      }
      const seen = new Set();
      return opts.filter(o => { const k = o.label; if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((x, y) => (x.cost.loco + x.any) - (y.cost.loco + y.any));
    };
    function take(left, cost, n, avoid) {
      let got = 0;
      while (got < n) {
        const c = CARD_TYPES.filter(k => left[k] > 0).sort((x, y) => (x === avoid) - (y === avoid) || (x === 'loco') - (y === 'loco') || left[y] - left[x])[0];
        if (!c) break;
        left[c]--; cost[c]++; got++;
      }
      return got;
    }
    const describe = cost => CARD_TYPES.filter(c => cost[c]).map(c => `${cost[c]}× ${c}`).join(' + ');

    function pay(p, cost) {
      for (const c of CARD_TYPES) { p.hand[c] -= cost[c]; for (let i = 0; i < cost[c]; i++) G.discard.push(c); }
    }
    function place(p, route, cost) {
      G.claims[route.id] = p.idx;
      p.trains -= route.len;
      const pts = R.scoring[route.len] || 0;
      p.score += pts;
      emit({ type: 'claim', player: p.idx, route: route.id, cost, pts });
      for (const t of p.tickets) if (!t.done && G.ticketDone(p.idx, t)) { t.done = true; emit({ type: 'ticketDone', player: p.idx, ticket: t }); }
    }

    G.claim = function (routeId, optIndex = 0) {
      if (G.phase !== 'idle' || G.drawn) return err('Finish drawing first');
      const route = map.routes.find(r => r.id === routeId), p = G.current();
      const state = G.routeState(route);
      if (state === 'claimed') return err('Already claimed');
      if (state === 'ownTwin') return err('You already own the parallel route');
      if (state === 'closed') return err(`Double routes need ${R.doublesNeed}+ players`);
      if (p.trains < route.len) return err('Not enough trains left');
      const opts = G.paymentOptions(route);
      const opt = opts[optIndex];
      if (!opt) return err('You do not have the cards for this route');
      if (!route.tunnel) { pay(p, opt.cost); place(p, route, opt.cost); endTurn(); return ok(); }
      const revealed = [pop(), pop(), pop()].filter(Boolean);
      const match = c => opt.color === 'loco' ? c === 'loco' : (c === opt.color || c === 'loco');
      const extra = revealed.filter(match).length;
      const left = { ...p.hand }; for (const c of CARD_TYPES) left[c] -= opt.cost[c];
      const extraCost = emptyHand();
      let need = extra;
      if (opt.color !== 'loco') { const u = Math.min(left[opt.color], need); extraCost[opt.color] += u; need -= u; }
      const u = Math.min(left.loco, need); extraCost.loco += u; need -= u;
      G.phase = 'tunnel';
      G.pending = { route: route.id, opt, revealed, extra, extraCost, canPay: need === 0 };
      emit({ type: 'tunnelReveal', player: p.idx, route: route.id, revealed, extra, canPay: need === 0, extraCost });
      if (extra === 0) return G.resolveTunnel(true);
      return ok({ tunnel: G.pending });
    };
    G.resolveTunnel = function (accept) {
      if (G.phase !== 'tunnel') return err('No tunnel pending');
      const pd = G.pending, p = G.current(), route = map.routes.find(r => r.id === pd.route);
      G.discard.push(...pd.revealed);
      if (accept && pd.canPay) {
        const total = { ...pd.opt.cost }; for (const c of CARD_TYPES) total[c] += pd.extraCost[c];
        pay(p, total); G.phase = 'idle'; place(p, route, total);
      } else emit({ type: 'tunnelFail', player: p.idx, route: route.id });
      endTurn();
      return ok();
    };

    G.drawTickets = function () {
      if (G.phase !== 'idle' || G.drawn) return err('Cannot draw tickets now');
      if (!G.ticketDeck.length) return err('No tickets left');
      const p = G.current();
      p.offer = G.ticketDeck.splice(0, 3);
      G.phase = 'tickets';
      emit({ type: 'ticketsOffer', player: p.idx, tickets: p.offer });
      return ok({ offer: p.offer });
    };
    G.keepTickets = function (keepIds) {
      const p = G.current();
      if (G.phase !== 'tickets') return err('Not choosing tickets');
      if (!keepIds.length) return err('Keep at least one');
      const kept = p.offer.filter(t => keepIds.includes(t.id)), back = p.offer.filter(t => !keepIds.includes(t.id));
      p.tickets.push(...kept);
      if (map.id === 'europe') G.ticketDeck.push(...back);
      p.offer = null;
      for (const t of kept) if (G.ticketDone(p.idx, t)) t.done = true;
      emit({ type: 'ticketsKept', player: p.idx, count: kept.length });
      endTurn();
      return ok();
    };

    G.stationOptions = function (pIdx = G.turn) {
      const p = G.players[pIdx];
      if (!R.stations || !p.stationsLeft) return [];
      const n = R.stations - p.stationsLeft + 1, out = [];
      for (const c of COLORS) {
        if (!p.hand[c]) continue;
        const cost = emptyHand(); cost[c] = Math.min(p.hand[c], n); cost.loco = n - cost[c];
        if (cost.loco <= p.hand.loco) out.push({ color: c, cost, label: describe(cost) });
      }
      if (p.hand.loco >= n) { const cost = emptyHand(); cost.loco = n; out.push({ color: 'loco', cost, label: describe(cost) }); }
      return out;
    };
    G.buildStation = function (cityId, optIndex = 0) {
      if (G.phase !== 'idle' || G.drawn) return err('Cannot build now');
      if (!R.stations) return err('No stations on this map');
      if (G.stations[cityId] !== undefined) return err('City already has a station');
      const p = G.current(), opt = G.stationOptions()[optIndex];
      if (!opt) return err(p.stationsLeft ? 'Not enough cards for a station' : 'No stations left');
      pay(p, opt.cost); p.stationsLeft--; G.stations[cityId] = p.idx;
      emit({ type: 'station', player: p.idx, city: cityId, cost: opt.cost });
      for (const t of p.tickets) if (!t.done && G.ticketDone(p.idx, t)) { t.done = true; emit({ type: 'ticketDone', player: p.idx, ticket: t }); }
      endTurn();
      return ok();
    };

    // Connectivity: own routes, plus each own station may borrow one opponent route touching its city.
    G.ticketDone = function (pIdx, t) {
      const own = map.routes.filter(r => G.claims[r.id] === pIdx);
      const myStations = Object.keys(G.stations).filter(c => G.stations[c] === pIdx);
      const choices = myStations.map(c => [null, ...map.routes.filter(r => G.claims[r.id] !== undefined && G.claims[r.id] !== pIdx && (r.a === c || r.b === c))]);
      const combos = choices.reduce((acc, ch) => acc.flatMap(a => ch.map(x => [...a, x])), [[]]);
      return combos.some(extra => connected([...own, ...extra.filter(Boolean)], t.a, t.b));
    };
    function connected(routes, a, b) {
      const seen = new Set([a]), q = [a];
      while (q.length) {
        const c = q.shift(); if (c === b) return true;
        for (const r of routes) { const o = r.a === c ? r.b : r.b === c ? r.a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o); } }
      }
      return false;
    }
    G.longestPath = function (pIdx) {
      const own = map.routes.filter(r => G.claims[r.id] === pIdx);
      let best = 0;
      const walk = (city, used, len) => {
        best = Math.max(best, len);
        for (const r of own) if (!used.has(r.id) && (r.a === city || r.b === city)) { used.add(r.id); walk(r.a === city ? r.b : r.a, used, len + r.len); used.delete(r.id); }
      };
      for (const c of new Set(own.flatMap(r => [r.a, r.b]))) walk(c, new Set(), 0);
      return best;
    };
    function finish() {
      G.phase = 'over';
      const rows = G.players.map(p => {
        const done = p.tickets.filter(t => G.ticketDone(p.idx, t));
        const ticketPts = p.tickets.reduce((s, t) => s + (G.ticketDone(p.idx, t) ? t.pts : -t.pts), 0);
        return { player: p.idx, routes: p.score, tickets: ticketPts, completed: done.length, stations: p.stationsLeft * 4, longest: G.longestPath(p.idx), bonus: 0 };
      });
      if (R.longestBonus) { const m = Math.max(...rows.map(r => r.longest)); if (m > 0) rows.forEach(r => { if (r.longest === m) r.bonus += R.longestBonus; }); }
      if (R.globetrotter) { const m = Math.max(...rows.map(r => r.completed)); if (m > 0) rows.forEach(r => { if (r.completed === m) r.bonus += R.globetrotter; }); }
      rows.forEach(r => { r.total = r.routes + r.tickets + r.stations + r.bonus; });
      G.scores = rows;
      emit({ type: 'gameOver', scores: rows });
    }

    // Bots: claim the longest affordable route (favouring their tickets), else draw.
    G.botSetup = function () {
      for (const p of G.players) if (p.bot && p.offer) G.setupKeep(p.idx, p.offer.slice(0, R.keep).map(t => t.id));
    };
    G.botStep = function () {
      const p = G.current();
      if (!p.bot || G.phase === 'over') return;
      if (G.phase === 'tunnel') return G.resolveTunnel(G.pending.canPay);
      if (G.phase === 'tickets') return G.keepTickets([p.offer[0].id]);
      if (G.drawn === 0) {
        const wanted = new Set(p.tickets.flatMap(t => [t.a, t.b]));
        const cands = map.routes.map(r => ({ r, o: G.paymentOptions(r, p.idx) })).filter(x => x.o.length)
          .map(x => ({ ...x, v: x.r.len + (wanted.has(x.r.a) || wanted.has(x.r.b) ? 3 : 0) + rand() * 2 - x.o[0].cost.loco }));
        cands.sort((x, y) => y.v - x.v);
        if (cands.length && (cands[0].v > 3 || handCount(p.hand) > 10)) return G.claim(cands[0].r.id, 0);
      }
      const best = COLORS.slice().sort((a, b) => p.hand[b] - p.hand[a]);
      const slot = G.faceUp.findIndex(c => c && c !== 'loco' && best.slice(0, 3).includes(c));
      if (slot >= 0 && G.canTakeFace(slot)) return G.takeFace(slot);
      return G.takeDeck();
    };

    G.COLORS = COLORS; G.CARD_TYPES = CARD_TYPES; G.handCount = handCount;
    return G;
  }

  const api = { MAPS, COLORS, CARD_TYPES, createGame, handCount };
  if (typeof module !== 'undefined') module.exports = api; else window.TTR = api;
})();
