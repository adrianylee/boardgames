// Wires server-side bots (shared/party/bots.js) into workers on the house room template: lobby bots from the hub
// ticket join through the game's own join, and the room's alarm plays one bot move at a time while someone watches.
// The module the worker imports `act` from must export botMoves(s, id, level, rng). Safe to rerun.
//   node shared/party/wire-bots.mjs <worker file> [...]
import fs from "node:fs";

const PLAN = `    // A bot owes a move: book it, unless nobody is watching (bots wait for people, never the other way round).
    this.record.botAt = this.online().length && nextBotMove(this.s, act, botMoves) ? (this.record.botAt ?? Date.now() + BOT_DELAY) : null;
    await this.ctx.storage.setAlarm(Math.min(this.record.botAt ?? Infinity, Date.now() + 60000));`;
const STEP = `    if (this.record.botAt && now >= this.record.botAt - 20) {
      this.record.botAt = null;
      const move = nextBotMove(this.s, act, botMoves);
      if (move) this.record.state = move.next;
      await this.persist();
      return this.broadcast();
    }
    await this.persist();
  }`;

for (const file of process.argv.slice(2)) {
  const raw = fs.readFileSync(file, "utf8"), crlf = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  if (s.includes("nextBotMove")) { console.log(`${file}: already wired`); continue; }
  const step = (label, re, to) => { if (!re.test(s)) throw Error(`${file}: could not find ${label}`); s = s.replace(re, to); };
  step("the import of act", /import \{([^}]*\bact\b[^}]*)\} from (['"][^'"]+['"]);/, (_, names, from) => `import { ${names.trim()}, botMoves } from ${from};`);
  step("the shared/party/server.js import", /(import \{[^}]*\} from (['"])((?:\.\.\/)+)shared\/party\/server\.js\2;)/, (line, _, q, up) => `${line}\nimport { addBot, nextBotMove, BOT_DELAY } from ${q}${up}shared/party/bots.js${q};`);
  step("seatRoom(t, { createRoom, join })", /seatRoom\(t, \{ createRoom, join \}\)/, "seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl) })");
  step("the persist alarm", /    await this\.ctx\.storage\.setAlarm\(Date\.now\(\) \+ 60000\);/, PLAN);
  const at = s.indexOf("async alarm()"), tail = s.lastIndexOf("    await this.persist();\n  }");
  if (at < 0 || tail < at) throw Error(`${file}: could not find the end of alarm()`);
  s = s.slice(0, tail) + STEP + s.slice(tail + "    await this.persist();\n  }".length);
  fs.writeFileSync(file, crlf ? s.replace(/\n/g, "\r\n") : s);
  console.log(`${file}: bots wired`);
}
