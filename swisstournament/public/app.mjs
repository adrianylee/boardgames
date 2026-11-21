import { pair } from './engine.mjs';

const startingNames = ['Richard & Kylie','Ada & Isadora','Michelle & Jamie','Christina & Andrew Y','Ethan C & Michael','Sean & Ethan H','Mason & Andrew P','Kevin & Max','Gabe & Hongyu','Amy & Isabella','Alan & Kobe','Annie & Aimee'];
const storageKey = 'match-desk.swiss.v1';
const initial = () => ({ names: [...startingNames], order: startingNames.map((_, i) => i), limit: 5, rounds: [] });
const el = id => document.getElementById(id);
const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state = initial();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && Array.isArray(saved.rounds) && Array.isArray(saved.names) && Array.isArray(saved.order)) state = saved;
} catch { el('storage').textContent = 'Device storage unavailable'; }
let screen = state.rounds.length ? 'Matches' : 'Setup';
let shown = Math.max(0, state.rounds.length - 1);
const name = id => state.names[id].trim() || 'Team ' + (id + 1);
const done = () => state.rounds.length === state.limit && state.rounds.at(-1).every(game => game.winner !== null);
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch { el('storage').textContent = 'Unable to save on this device'; }
}
function button(action, label, extra = '') {
  return '<button data-action="' + action + '" ' + extra + '>' + label + '</button>';
}
function nameInput(id) {
  return '<label class="row"><span class="seed">' + String(id + 1).padStart(2,'0') + '</span><input maxlength="80" aria-label="Team ' + (id+1) + ' name" placeholder="Team ' + (id+1) + '" value="' + safe(state.names[id]) + '" data-name="' + id + '"></label>';
}
function tableCard(i, body) {
  return '<article class="game"><span class="tableLabel">Table ' + String(i+1).padStart(2,'0') + '</span>' + body + '</article>';
}
function settings() {
  const cards = [];
  for (let i = 0; i < state.order.length; i += 2) cards.push(tableCard(i / 2, nameInput(state.order[i]) + nameInput(state.order[i+1])));
  return '<h2>Tournament setup</h2><div class="controls"><label>Teams <input id="count" type="number" min="2" max="32" step="2" value="' + state.names.length + '"></label><label>Rounds <input id="limit" type="number" min="1" max="' + (state.names.length - 1) + '" value="' + state.limit + '"></label></div><div class="heading"><h2>Opening pairings</h2>' + button('shuffle','Shuffle teams') + '</div><p>Edit team names or shuffle the first round.</p><div class="grid">' + cards.join('') + '</div><div class="actions">' + button('start','Start tournament →','class="primary"') + '</div>';
}
function matches() {
  const games = state.rounds[shown];
  const count = games.filter(g => g.winner !== null).length;
  const roundButtons = state.rounds.map((_, i) => button('round','Round ' + (i+1),'data-i="'+i+'" aria-current="'+(i === shown)+'"')).join('');
  const cards = games.map(({a,b,winner},i) => tableCard(i, [a,b].map(id => '<div class="row">' + button('win',safe(name(id)), 'class="choice '+(winner === id ? 'selected' : '')+'" aria-pressed="'+(winner === id)+'" data-game="'+i+'" data-id="'+id+'"') + '</div>').join(''))).join('');
  return '<div class="rounds" aria-label="Rounds">'+roundButtons+'</div><div class="heading"><h2>Round '+(shown+1)+'</h2><span class="label">'+count+' of '+games.length+' scored</span></div><p>Tap the winning team at each table.</p><div class="grid">'+cards+'</div>';
}
function standings() {
  const rows = state.names.map((_,id) => ({id,w:0,l:0,opp:[],sos:0}));
  for (const games of state.rounds) for (const {a,b,winner} of games) {
    if (winner === null) continue;
    rows[winner].w++;
    rows[winner === a ? b : a].l++;
    rows[a].opp.push(b);
    rows[b].opp.push(a);
  }
  for (const row of rows) row.sos = row.opp.reduce((sum,id) => sum + rows[id].w,0);
  rows.sort((a,b) => b.w-a.w || b.sos-a.sos || name(a.id).localeCompare(name(b.id)));
  let rank = 0;
  const body = rows.map(({id,w,l,sos},i) => {
    if (!i || w !== rows[i-1].w || sos !== rows[i-1].sos) rank = i + 1;
    return '<tr><td>'+rank+'</td><td>'+safe(name(id))+'</td><td>'+w+'</td><td>'+l+'</td><td>'+sos+'</td></tr>';
  }).join('');
  return '<h2>'+(done() ? 'Final standings' : 'Live standings')+'</h2><div class="sheet"><table><thead><tr><th>Rank</th><th>Team</th><th>W</th><th>L</th><th>SOS</th></tr></thead><tbody>'+body+'</tbody></table></div><p class="rankNote">Teams rank by wins, then strength of schedule (SOS), the total wins of opponents they have played. Teams tied on both share a rank.</p>';
}
function render() {
  const running = state.rounds.length > 0;
  el('nav').innerHTML = running ? '<nav class="tabs" aria-label="Tournament views">'+['Matches','Standings','Roster'].map(s => button('screen',s,'data-screen="'+s+'" aria-current="'+(s === screen)+'"')).join('')+'</nav>' : '';
  el('panel').innerHTML = !running ? settings() : screen === 'Matches' ? matches() : screen === 'Standings' ? standings() : '<h2>Team roster</h2><p>Edit names throughout the tournament.</p><div class="grid">'+state.names.map((_,id) => nameInput(id)).join('')+'</div>';
}
function updateSetting(field) {
  const count = state.names.length;
  const n = field.valueAsNumber;
  if (!Number.isInteger(n) || !field.validity.valid) {
    el('notice').textContent = field.id === 'count' ? 'Choose an even team count from 2 to 32.' : 'Choose between 1 and '+(count-1)+' rounds.';
    field.value = field.id === 'count' ? count : state.limit;
    return;
  }
  if (field.id === 'count') {
    state.names = Array.from({length:n}, (_,id) => state.names[id] ?? startingNames[id] ?? 'Team '+(id+1));
    state.order = state.order.filter(id => id < n);
    for (let id=count; id<n; id++) state.order.push(id);
    state.limit = Math.min(state.limit,n-1);
  } else state.limit = n;
  el('notice').textContent = '';
  save();
  render();
}
document.addEventListener('input', ({target}) => {
  if (target.dataset.name === undefined) return;
  state.names[Number(target.dataset.name)] = target.value;
  save();
});
document.addEventListener('change', ({target}) => {
  if (['limit','count'].includes(target.id)) updateSetting(target);
});
function recordWinner(index, id) {
  const rounds = state.rounds.slice(0, shown+1);
  const games = rounds[shown].map(g => ({...g}));
  if (games[index].winner === id) return;
  if (state.rounds.slice(shown+1).some(round => round.some(g => g.winner !== null)) &&
      !confirm('Changing this winner will clear all results after round '+(shown+1)+' and recalculate the pairings. Continue?')) return;
  games[index].winner = id;
  rounds[shown] = games;
  if (games.every(g => g.winner !== null)) {
    if (rounds.length < state.limit) {
      const next = pair(state.names.map((_,i) => i), rounds, state.limit);
      rounds.push(next.map(([a,b]) => ({a,b,winner:null})));
      shown++;
      el('notice').textContent = 'Round '+(shown+1)+' is ready.';
    } else {
      screen = 'Standings';
      el('notice').textContent = 'Tournament complete.';
    }
  }
  state.rounds = rounds;
}
document.addEventListener('click', ({target}) => {
  const btn = target.closest('button[data-action]');
  if (!btn) return;
  el('notice').textContent = '';
  const d = btn.dataset;
  switch (d.action) {
    case 'shuffle':
      for (let i=state.order.length-1; i>0; i--) {
        const j=Math.floor(Math.random()*(i+1));
        [state.order[i],state.order[j]] = [state.order[j],state.order[i]];
      }
      break;
    case 'start': {
      const first = [];
      for (let i=0; i<state.order.length; i+=2) first.push({a:state.order[i],b:state.order[i+1],winner:null});
      state.rounds = [first];
      screen = 'Matches';
      shown = 0;
      break;
    }
    case 'screen': screen = d.screen; break;
    case 'round': shown = Number(d.i); break;
    case 'win':
      try { recordWinner(Number(d.game),Number(d.id)); }
      catch { el('notice').textContent = 'Unable to generate the next round. Your earlier results are saved. Try selecting the winner again.'; return; }
      break;
  }
  save();
  render();
  if (d.action === 'start' || (d.action === 'win' && el('notice').textContent)) el('nav').scrollIntoView();
});
const resetDialog = el('resetDialog');
const confirmReset = el('confirmReset');
let resetDeadline;
let resetTimer;

function updateCountdown() {
  const remaining = Math.max(0, Math.ceil((resetDeadline - performance.now()) / 1000));
  confirmReset.disabled = remaining > 0;
  confirmReset.textContent = remaining ? 'Reset in ' + remaining + 's' : 'Reset tournament';
  if (!remaining) clearInterval(resetTimer);
}

el('openReset').addEventListener('click', () => {
  resetDeadline = performance.now() + 3000;
  updateCountdown();
  resetDialog.showModal();
  resetTimer = setInterval(updateCountdown, 100);
});
el('cancelReset').addEventListener('click', () => resetDialog.close());
resetDialog.addEventListener('close', () => clearInterval(resetTimer));
confirmReset.addEventListener('click', () => {
  if (!resetDialog.open || performance.now() < resetDeadline) return;
  state = initial();
  shown = 0;
  screen = 'Setup';
  save();
  render();
  resetDialog.close();
  el('notice').textContent = 'Tournament reset.';
  window.scrollTo(0, 0);
});
render();