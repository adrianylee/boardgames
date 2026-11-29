const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let credentials, socket, state, selected = new Set();
const showError = error => { $('error').textContent = error.message || String(error); };
async function post(path, data) {
  const response = await fetch(path, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Request failed.');
  return result;
}
function send(action) {
  if (socket?.readyState !== WebSocket.OPEN) return showError('Reconnect before playing.');
  $('error').textContent = '';
  socket.send(JSON.stringify(action));
}
function attach(seat) {
  $('error').textContent = '';
  credentials = seat;
  sessionStorage.setItem('dnup-seat', JSON.stringify(seat));
  if (socket) socket.close();
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.type === 'error') return showError(message.message);
    if (message.type === 'state') { state = message.state; selected.clear(); render(); }
  };
  socket.onclose = () => { $('connection').textContent = 'Disconnected. Refresh to resume your seat.'; };
  socket.onerror = () => showError('Connection failed. Refresh to reconnect.');
}
$('create').onclick = async () => { try { attach(await post('/api/create', {name:$('name').value})); } catch (error) { showError(error); } };
$('join').onclick = async () => { try { attach(await post(`/api/${$('code').value.trim().toUpperCase()}/join`, {name:$('name').value})); } catch (error) { showError(error); } };
const half = (value, lit) => `<span class="half ${lit ? 'lit' : 'dim'} v${value}" aria-hidden="true"><b class="n">${value}</b><b class="n flip">${value}</b></span>`;
const card = (item, selectable = false) => {
  const active = item.values[item.flipped ? 1 : 0], other = item.values[item.flipped ? 0 : 1];
  const tag = selectable ? 'button' : 'span';
  return `<${tag} class="card ${selected.has(item.id) ? 'selected' : ''}" aria-label="Plays as ${active}, rotates to ${other}${item.start ? ', starting card' : ''}" ${selectable ? `data-card="${escape(item.id)}" aria-pressed="${selected.has(item.id)}"` : 'role="img"'}>${half(active, true)}${half(other, false)}${item.start ? '<i class="star" aria-hidden="true">★</i>' : ''}</${tag}>`;
};
$('sample').innerHTML = card({id: 'sample', values: [7, 3], flipped: false});
function render() {
  const me = state.players.find(player => player.id === credentials.id);
  const mine = state.turn && state.players[state.turn.seat].id === credentials.id && state.phase === 'turn';
  const host = state.host === credentials.id;
  $('connect').hidden = true;
  $('connection').textContent = `Room ${state.code} · ${me.name}`;
  $('notice').textContent = state.deckNotice;
  let html = `<section><h2>${state.phase === 'turn' ? `${escape(state.players[state.turn.seat].name)}’s turn${state.players.length === 2 ? ` · Area ${state.turn.zone + 1}` : ''}` : escape(state.phase.replaceAll('-', ' '))} · Round ${state.round}</h2><div class="players">${state.players.map((player, index) => `<div class="player ${state.turn?.seat === index ? 'current' : ''}">${escape(player.name)}${player.id === credentials.id ? ' · you' : ''}<br>${player.score} tokens · ${player.count} cards${state.out.includes(index) ? ' · finished' : ''}</div>`).join('')}</div>`;
  if (state.phase === 'lobby' && host) html += '<button id="start">Start game</button><details><summary>Import official card inventory</summary><p>Paste a JSON array of 40 objects with unique id, values [top, bottom], minPlayers from 2 to 5, and start true only on the starred 1/5 card. minPlayers represents each card’s removal mark. Importing replaces the provisional deck.</p><textarea id="manifest" aria-label="Official card inventory JSON"></textarea><button id="import">Import inventory</button></details>';
  if (state.phase === 'round-over' && host) html += '<button id="next">Deal next round</button>';
  if (state.phase === 'over') html += `<p>${escape(state.players.find(player => player.id === state.winner)?.name)} wins.</p>${host ? '<button id="restart">Play again</button>' : ''}`;
  html += '</section><section><h2>Public sets</h2>';
  html += state.table.map(set => `<div class="set"><p>${escape(state.players[set.seat].name)} · Area ${set.zone + 1}</p><div class="cards">${set.cards.map(item => card(item)).join('')}</div>${mine && state.players[set.seat].id !== credentials.id ? `<button data-take="${set.seat}:${set.zone}">Take this set</button><button data-add="${set.seat}:${set.zone}">Add selected card</button>` : ''}</div>`).join('') || '<p>No sets in play.</p>';
  html += `</section><section><h2>Your hand</h2><p class="hint">Lit halves count. Rotating your hand swaps the lit half of every card.</p><div class="cards">${(me.hand || []).map(item => card(item, mine)).join('')}</div></section>`;
  if (mine) html += '<div class="actions"><button id="play">Play selected set</button><button id="rotate">Rotate entire hand</button><span id="selection-count">0 selected</span></div>';
  html += `<details><summary>Game log</summary><ol>${state.log.map(line => `<li>${escape(line)}</li>`).join('')}</ol></details>`;
  $('game').innerHTML = html;
  for (const [id, type] of [['start','start'],['next','next-round'],['restart','restart'],['rotate','rotate']]) if ($(id)) $(id).onclick = () => send({type});
  if ($('play')) $('play').onclick = () => send({type:'play',cards:[...selected]});
  if ($('import')) $('import').onclick = () => { try { send({type:'configure',deck:JSON.parse($('manifest').value)}); } catch (error) { showError(error); } };
  document.querySelectorAll('[data-card]').forEach(button => { button.onclick = () => {
    const id = button.dataset.card;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    button.classList.toggle('selected', selected.has(id));
    button.setAttribute('aria-pressed', String(selected.has(id)));
    $('selection-count').textContent = `${selected.size} selected`;
  }; });
  for (const type of ['take','add']) document.querySelectorAll(`[data-${type}]`).forEach(button => { button.onclick = () => {
    const [seat, zone] = button.dataset[type].split(':').map(Number);
    send({type,seat,zone,...(type === 'add' ? {cards:[...selected]} : {})});
  }; });
}
try {
  const saved = JSON.parse(sessionStorage.getItem('dnup-seat') || 'null');
  if (saved) attach(await post(`/api/${saved.code}/resume`, {token:saved.token}));
} catch (error) { sessionStorage.removeItem('dnup-seat'); showError(error); }
