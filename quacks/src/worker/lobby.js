import { displayName, InputError } from './protocol.js';

export const SEAT_LIMIT = 8;
const CHAT_LIMIT = 100;
export const COLOR_COUNT = 8;

export function joinRoom(room, tokenHash, name) {
  const existing = room.players.find(player => player.tokenHash === tokenHash);
  if (existing) return { player: existing, joined: false };
  if (room.game) throw new InputError('This game has already started.');
  if (room.players.length >= SEAT_LIMIT) throw new InputError('This room is full.');
  if (room.removedTokens?.includes(tokenHash)) throw new InputError('The host removed your seat.');
  const used = new Set(room.players.map(player => player.color));
  const color = Array.from({ length: COLOR_COUNT }, (_, index) => index).find(index => !used.has(index));
  const player = { id: crypto.randomUUID(), name: displayName(name), tokenHash, color };
  room.players.push(player);
  return { player, joined: true };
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
  [room.players[index], room.players[next]] = [room.players[next], room.players[index]];
}

export function publicLobby(room, online) {
  return {
    hostId: room.players[0]?.id,
    players: room.players.map(({ id, name, color }) => ({ id, name, color, online: online.has(id) })),
    chat: room.chat,
    settings: room.settings,
  };
}
