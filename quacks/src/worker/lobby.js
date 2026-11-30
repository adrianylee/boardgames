import { displayName, InputError } from './protocol.js';

export const SEAT_LIMIT = 8;
const CHAT_LIMIT = 100;
const COLOR_COUNT = 8;
const BOT_NAMES = ['Sage', 'Thistle', 'Clover', 'Fennel', 'Nettle', 'Juniper', 'Mallow', 'Tansy'];

function freeColor(room) {
  const used = new Set(room.players.map(player => player.color));
  return Array.from({ length: COLOR_COUNT }, (_, index) => index).find(index => !used.has(index));
}

export function joinRoom(room, tokenHash, name) {
  const existing = room.players.find(player => player.tokenHash === tokenHash);
  if (existing) return { player: existing, joined: false };
  if (room.game) throw new InputError('This game has already started.');
  if (room.players.length >= SEAT_LIMIT) throw new InputError('This room is full.');
  if (room.removedTokens?.includes(tokenHash)) throw new InputError('The host removed your seat.');
  const player = { id: crypto.randomUUID(), name: displayName(name), tokenHash, color: freeColor(room) };
  room.players.push(player);
  return { player, joined: true };
}

export function addBot(room, hostId, level) {
  if (room.players[0]?.id !== hostId) throw new InputError('Only the host can add bots.');
  if (room.game) throw new InputError('Bots join before the game starts.');
  if (level !== 'normal' && level !== 'hard') throw new InputError('Choose a Normal or Hard bot.');
  if (room.players.length >= SEAT_LIMIT) throw new InputError('This room is full.');
  const taken = new Set(room.players.map(player => player.name.toLowerCase()));
  const name = BOT_NAMES.find(entry => !taken.has(entry.toLowerCase())) ?? `Bot ${room.players.length + 1}`;
  room.players.push({ id: `bot-${crypto.randomUUID()}`, name, color: freeColor(room), bot: true, level });
}

export function chooseColor(room, playerId, color) {
  if (room.game) throw new InputError('Colors are chosen before the game starts.');
  if (!Number.isInteger(color) || color < 0 || color >= COLOR_COUNT) throw new InputError('Choose a board color.');
  if (room.players.some(player => player.id !== playerId && player.color === color)) throw new InputError('Another brewer already has that color.');
  room.players.find(player => player.id === playerId).color = color;
}

export function addChat(room, playerId, text, timestamp) {
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 400) {
    throw new InputError('Enter a message of 1 to 400 characters.');
  }
  const last = room.chat.findLast(message => message.playerId === playerId);
  if (last && timestamp - last.timestamp < 600) throw new InputError('Wait a moment before sending another message.');
  room.chat.push({ id: crypto.randomUUID(), playerId, name: room.players.find(player => player.id === playerId)?.name, text: text.trim(), timestamp });
  if (room.chat.length > CHAT_LIMIT) room.chat.shift();
}

export function removeSeat(room, hostId, targetId) {
  if (room.players[0].id !== hostId) throw new InputError('Only the host can remove a player.');
  if (room.game) throw new InputError('Players can only be removed before the game starts.');
  const index = room.players.findIndex(player => player.id === targetId);
  if (index < 1) throw new InputError('Choose another player to remove.');
  const [removed] = room.players.splice(index, 1);
  if (removed.bot) return;
  room.removedTokens ??= [];
  room.removedTokens.push(removed.tokenHash);
  if (room.removedTokens.length > 32) room.removedTokens.shift();
}

export function moveSeat(room, hostId, targetId, direction) {
  if (room.players[0].id !== hostId) throw new InputError('Only the host can change seating.');
  if (room.game) throw new InputError('Seating is set before the game starts.');
  const index = room.players.findIndex(player => player.id === targetId);
  const next = index + (direction === 'up' ? -1 : 1);
  if (index < 0 || next < 0 || next >= room.players.length) throw new InputError('That seat cannot move further.');
  if (Math.min(index, next) === 0 && room.players[Math.max(index, next)].bot) throw new InputError('The host seat stays with a person.');
  [room.players[index], room.players[next]] = [room.players[next], room.players[index]];
}

export function publicLobby(room, online) {
  return {
    hostId: room.players[0]?.id,
    players: room.players.map(({ id, name, color, bot, level }) =>
      bot ? { id, name, color, online: true, bot, level } : { id, name, color, online: online.has(id) }),
    chat: room.chat,
    settings: room.settings,
  };
}
