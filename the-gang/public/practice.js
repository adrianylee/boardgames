// Practice mode: one person and an AI crew from solo.js, on the same Night Shift table as the online game.
import {createSoloHeist} from './solo.js';
import {$, SETTINGS, refusal, settingRow, mountTable, setDriver, renderTable, resetTable, say} from './table.js';
import {TOOL_NOTICE} from './engine.js';
import {mountRules} from './rules.js';

const DEFAULTS = {crew: 4, ...Object.fromEntries(SETTINGS.map(s => [s.key, s.default]))};
const effective = p => ({...p, ...(p.crew > 6 ? {morePlayers: true} : {})});
function loadPrefs() {
  try { return {...DEFAULTS, ...JSON.parse(localStorage.getItem('the-gang-practice') || '{}')}; } catch { return {...DEFAULTS}; }
}
let prefs = loadPrefs();
if (refusal(prefs.crew, effective(prefs))) prefs = {...DEFAULTS};
const savePrefs = () => { try { localStorage.setItem('the-gang-practice', JSON.stringify(prefs)); } catch {} };

let driver = null, gen = 0;
function start() {
  const p = effective(prefs), g = ++gen;
  const modules = Object.fromEntries(SETTINGS.map(s => [s.key, p[s.key] ?? s.default]));
  resetTable();
  try {
    driver = createSoloHeist({players: p.crew, pace: 650, modules, onChange: (v, a) => { if (g === gen) renderTable(v, a); }});
    setDriver(driver);
  } catch (e) { say(e.message || String(e)); }
}

/* ---------- settings console ---------- */
let draft = null;
const CREW = {key: 'crew', label: 'Crew size', kind: 'choice', options: [3, 4, 5, 6, 7, 8, 9, 10], help: 'You plus 2 to 9 AI crew. Above 6, More Players switches on: 0-star chips and red exit chips in round 4.'};
function renderSettings() {
  const eff = effective(draft);
  $('set-list').innerHTML = settingRow(CREW, draft.crew, false) + SETTINGS.map(s => {
    const forced = s.key === 'morePlayers' && draft.crew > 6;
    return settingRow(s, eff[s.key], forced, forced ? 'forced on by crew size' : '');
  }).join('');
  $('set-notice').textContent = eff.tools ? TOOL_NOTICE : '';
  const refused = refusal(draft.crew, eff);
  $('set-error').innerHTML = refused ? `<b>CONSOLE REFUSED THIS SHIFT</b>${refused.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]))} The current shift keeps its settings.` : '';
  $('set-apply').disabled = !!refused;
}
function openSettings() {
  draft = {...prefs};
  renderSettings();
  $('settings').showModal();
}

mountTable($('table'), {online: false, restart: start, settings: openSettings});
mountRules($('rulesBtn'));
$('set-list').addEventListener('click', e => {
  const b = e.target.closest('[data-set]');
  if (!b || b.tagName === 'SELECT' || b.disabled) return;
  draft[b.dataset.set] = b.dataset.val !== undefined ? JSON.parse(b.dataset.val) : !draft[b.dataset.set];
  renderSettings();
});
$('set-list').addEventListener('change', e => {
  const s = e.target.closest('select[data-set]');
  if (s) { draft[s.dataset.set] = JSON.parse(s.value); renderSettings(); }
});
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'apply' || !draft || refusal(draft.crew, effective(draft))) return;
  prefs = {...draft};
  savePrefs();
  start();
});

start();
window.__ns = {get driver() { return driver; }, get view() { return driver?.view; }, get prefs() { return prefs; }, setPrefs(p) { prefs = {...prefs, ...p}; savePrefs(); start(); }};
