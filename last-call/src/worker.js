import html from '../dist/index.html';
import { appPath, appJs, embedJs } from '../dist/scripts.js';
import brassGlb from '../assets/models/brass.glb';
import gristleGlb from '../assets/models/gristle.glb';
import noctuaGlb from '../assets/models/noctua.glb';
import playerArmGlb from '../assets/models/player_arm.glb';
import { TableRoom } from './net/table-room.js';
import { ROOM_CODE_RE, randomRoomCode } from './net/protocol.js';
import { partySeat } from './party.js';
import { localRequest } from '../../shared/party/server.js';

export { TableRoom };

// Every file the Worker serves, by path. A returning visitor revalidates against a tag and gets an empty 304 when the
// deploy hasn't changed the file. The game script's name carries its hash, so it never needs revalidating.
const JS = 'text/javascript; charset=utf-8', GLB = 'model/gltf-binary';
const FILES = {
  '/': { body: html, type: 'text/html; charset=utf-8', cache: 'public, max-age=300' },
  [appPath]: { body: appJs, type: JS, cache: 'public, max-age=31536000, immutable' },
  '/party-embed.js': { body: embedJs, type: JS, cache: 'public, max-age=300' },
  '/models/brass.glb': { body: brassGlb, type: GLB, cache: 'public, max-age=3600' },
  '/models/gristle.glb': { body: gristleGlb, type: GLB, cache: 'public, max-age=3600' },
  '/models/noctua.glb': { body: noctuaGlb, type: GLB, cache: 'public, max-age=3600' },
  '/models/player_arm.glb': { body: playerArmGlb, type: GLB, cache: 'public, max-age=3600' },
};
const tags = {};
async function serve(request, path) {
  const f = FILES[path];
  tags[path] ??= crypto.subtle.digest('SHA-256', typeof f.body === 'string' ? new TextEncoder().encode(f.body) : f.body).then((d) => `"${[...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')}"`);
  const tag = await tags[path];
  const headers = { 'cache-control': f.cache, etag: tag, 'x-content-type-options': 'nosniff' };
  if (request.headers.get('if-none-match')?.split(',').some((t) => t.trim().replace(/^W\//, '') === tag)) return new Response(null, { status: 304, headers });
  return new Response(f.body, { headers: { ...headers, 'content-type': f.type } });
}

async function newRoom(env) {
  for (let i = 0; i < 8; i++) {
    const code = randomRoomCode();
    if (await env.ROOMS.getByName(code).claim(code)) return Response.json({ code }, { headers: { 'cache-control': 'no-store' } });
  }
  return Response.json({ error: 'no free room code, try again' }, { status: 503 });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/party/seat') return request.method === 'POST' ? partySeat(request, env) : new Response('Method not allowed', { status: 405 });
    if (pathname === '/api/rooms' && !localRequest(request)) return Response.json({ error: 'Play this game from the hub lobby.' }, { status: 403 });
    if (pathname === '/api/rooms') return request.method === 'POST' ? newRoom(env) : new Response('Method not allowed', { status: 405 });
    if (pathname.startsWith('/ws/')) {
      const code = pathname.slice(4).toUpperCase();
      if (!ROOM_CODE_RE.test(code)) return new Response('Unknown room', { status: 404 });
      return env.ROOMS.getByName(code).fetch(request);
    }
    return serve(request, Object.hasOwn(FILES, pathname) ? pathname : '/');
  },
};
