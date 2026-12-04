import { RoomStore } from "./room-store.js";

// The game owns moves and game-specific timers. RoomStore owns access to retired matches and result retries.
export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.rooms = new RoomStore(ctx.storage, env);
    ctx.blockConcurrencyWhile(async () => {
      await this.rooms.restore();
      this.afterRestore?.();
    });
  }

  get record() { return this.rooms.record; }
  set record(record) { this.rooms.record = record; }

  fetch(request) {
    return this.rooms.run(async () => {
      if (this.rooms.retireIfEmpty(Array.from(this.online()))) await this.rooms.save([]);
      return this.handleFetch(request);
    });
  }

  webSocketMessage(socket, message) {
    return this.rooms.run(() => this.handleMessage(socket, message));
  }

  webSocketClose(socket) {
    return this.rooms.run(() => this.handleClose(socket));
  }

  webSocketError(socket) { return this.webSocketClose(socket); }

  alarm() {
    return this.rooms.run(async () => {
      if (this.rooms.retireIfEmpty(Array.from(this.online())) || !this.record) {
        await this.rooms.save([]);
        return;
      }
      await this.handleAlarm();
    });
  }
}
