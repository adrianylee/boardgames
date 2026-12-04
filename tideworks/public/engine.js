export const SIZE = 9;
export const ROUNDS = 6;
export const BUOYS = [10, 16, 22, 29, 33, 40, 47, 51, 58, 64, 70];
export const SHAPES = [
  { name: "Pier", cells: [[0, 0], [1, 0]] },
  { name: "Jetty", cells: [[0, 0], [1, 0], [2, 0]] },
  { name: "Elbow", cells: [[0, 0], [0, 1], [1, 1]] },
  { name: "Platform", cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { name: "Wharf", cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { name: "Breakwater", cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { name: "Quay", cells: [[0, 0], [0, 1], [0, 2], [1, 2]] },
];

const MARKET_SIZE = 3;
const MAX_SEATS = 4;
const BUOY_SET = new Set(BUOYS);

export function orient(shape, rotation = 0, mirror = false) {
  const rotated = shape.cells.map(([baseX, baseY]) => {
    let x = mirror ? -baseX : baseX;
    let y = baseY;
    for (let step = 0; step < rotation; step++) [x, y] = [-y, x];
    return [x, y];
  });
  const minX = Math.min(...rotated.map(([x]) => x));
  const minY = Math.min(...rotated.map(([, y]) => y));
  return rotated.map(([x, y]) => [x - minX, y - minY]);
}

const orientations = SHAPES.map((shape) => {
  const variants = [];
  const seen = new Set();
  for (const mirror of [false, true]) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const offsets = orient(shape, rotation, mirror);
      const key = offsets.map(([x, y]) => y * SIZE + x).sort().join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      variants.push({
        rotation,
        mirror,
        offsets,
        width: 1 + Math.max(...offsets.map(([x]) => x)),
        height: 1 + Math.max(...offsets.map(([, y]) => y)),
      });
    }
  }
  return variants;
});

function inspectPlacement(board, seat, offsets, anchorX, anchorY) {
  const cells = [];
  let points = 0;
  for (const [dx, dy] of offsets) {
    const x = anchorX + dx;
    const y = anchorY + dy;
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return "The piece must fit inside the harbor.";
    const cell = y * SIZE + x;
    if (board[cell] !== -1) return "That piece overlaps an existing dock.";

    cells.push(cell);
    if (BUOY_SET.has(cell)) points += 3;
    if (x > 0 && board[cell - 1] === seat) points++;
    if (x + 1 < SIZE && board[cell + 1] === seat) points++;
    if (y > 0 && board[cell - SIZE] === seat) points++;
    if (y + 1 < SIZE && board[cell + SIZE] === seat) points++;
  }
  return { cells, points };
}

export function evaluate(state, seat, { slot, x, y, rotation = 0, mirror = false }) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.market.length) {
    throw Error("Choose a piece from the market.");
  }
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= SIZE || y >= SIZE) {
    throw Error("Choose a square inside the harbor.");
  }
  if (!Number.isInteger(rotation) || rotation < 0 || rotation > 3 || typeof mirror !== "boolean") {
    throw Error("That piece orientation is invalid.");
  }
  const offsets = orient(SHAPES[state.market[slot]], rotation, mirror);
  const result = inspectPlacement(state.board, seat, offsets, x, y);
  if (typeof result === "string") throw Error(result);
  return result;
}

function* legalMoves(state, seat) {
  for (const [slot, shape] of state.market.entries()) {
    for (const { rotation, mirror, offsets, width, height } of orientations[shape]) {
      for (let y = 0; y <= SIZE - height; y++) {
        for (let x = 0; x <= SIZE - width; x++) {
          const result = inspectPlacement(state.board, seat, offsets, x, y);
          if (typeof result !== "string") {
            yield { action: { type: "place", slot, x, y, rotation, mirror }, points: result.points };
          }
        }
      }
    }
  }
}

export function hasMove(state, seat) {
  return !legalMoves(state, seat).next().done;
}

export function botMove(state) {
  let best = { action: { type: "pass" }, points: -1 };
  for (const move of legalMoves(state, state.turn)) {
    const points = state.players[state.turn].level === "normal" ? Math.min(3, move.points) : move.points;
    if (points > best.points) best = { action: move.action, points };
  }
  return best.action;
}

function shuffledDeck() {
  const cards = Array.from({ length: SHAPES.length * 4 }, (_, index) => index % SHAPES.length);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function clearBoard(state) {
  state.phase = "lobby";
  state.turn = 0;
  state.round = 1;
  state.board = Array(SIZE * SIZE).fill(-1);
  state.market = [];
  state.deck = [];
  state.log = [];
  for (const player of state.players) player.score = 0;
}

export function createRoom(code, name, id) {
  const state = { code, host: id, players: [], revision: 0 };
  clearBoard(state);
  join(state, name, id);
  return state;
}

export function join(state, name, id) {
  if (state.phase !== "lobby") throw Error("This game has already started.");
  if (state.players.length >= MAX_SEATS) throw Error("This table is full.");
  state.players.push({ id, name, bot: false, score: 0 });
  state.revision++;
}

function lobbyAction(state, action) {
  if (action.type === "start") {
    if (state.players.length < 2) throw Error("Add another player or a bot to start.");
    state.deck = shuffledDeck();
    state.market = state.deck.splice(0, MARKET_SIZE);
    state.phase = "play";
    return;
  }
  if (action.type === "addBot") {
    if (state.players.length >= MAX_SEATS) throw Error("This table is full.");
    const botNumber = state.players.filter((player) => player.bot).length + 1;
    state.players.push({ id: "bot-" + state.revision, name: "Dockhand " + botNumber, bot: true, level: action.level === "normal" ? "normal" : "hard", score: 0 });
    return;
  }
  if (action.type === "removeBot") {
    const seat = state.players.findLastIndex((player) => player.bot);
    if (seat === -1) throw Error("There is no bot to remove.");
    state.players.splice(seat, 1);
    return;
  }
  throw Error("That action is unavailable in the lobby.");
}

function playAction(state, seat, action) {
  const player = state.players[seat];
  if (action.type === "place") {
    const { cells, points } = evaluate(state, seat, action);
    const shape = SHAPES[state.market[action.slot]];
    for (const cell of cells) state.board[cell] = seat;
    player.score += points;
    state.market[action.slot] = state.deck.pop();
    state.log.push(player.name + " placed a " + shape.name.toLowerCase() + " for " + points + (points === 1 ? " point." : " points."));
  } else if (action.type === "pass") {
    if (hasMove(state, seat)) throw Error("There is still a piece you can place.");
    state.log.push(player.name + " passed. No piece fit.");
  } else {
    throw Error("Choose a piece to place or pass if none fit.");
  }

  if (seat + 1 < state.players.length) {
    state.turn++;
  } else if (state.round < ROUNDS) {
    state.turn = 0;
    state.round++;
  } else {
    state.phase = "done";
  }
}

export function act(state, id, action) {
  const seat = state.players.findIndex((player) => player.id === id);
  if (seat < 0) throw Error("This seat is no longer at the table.");
  if (!action || typeof action !== "object") throw Error("Invalid action.");

  if (state.phase === "play") {
    if (state.turn !== seat) throw Error("It is not your turn.");
    playAction(state, seat, action);
  } else {
    if (id !== state.host) throw Error("Only the host can do that.");
    if (state.phase === "lobby") {
      lobbyAction(state, action);
    } else if (action.type === "reset") {
      clearBoard(state);
    } else {
      throw Error("The game is over.");
    }
  }
  state.revision++;
}

export function waitingOn(state) {
  return state?.phase === "play" ? state.players[state.turn].id : null;
}

export function view(state, id, online = []) {
  const topScore = Math.max(...state.players.map((player) => player.score));
  return {
    code: state.code,
    phase: state.phase,
    players: state.players.map((player) => ({
      name: player.name,
      bot: player.bot,
      score: player.score,
      online: player.bot || online.includes(player.id),
    })),
    turn: state.turn,
    round: state.round,
    board: [...state.board],
    market: [...state.market],
    revision: state.revision,
    log: [...state.log],
    you: state.players.findIndex((player) => player.id === id),
    isHost: id === state.host,
    winners: state.phase === "done" ? state.players.flatMap((player, seat) => player.score === topScore ? [seat] : []) : [],
  };
}
