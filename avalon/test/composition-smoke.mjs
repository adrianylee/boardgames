import assert from 'node:assert/strict';
import {createRoom, join, act, view, waitingOn, roleList, ROLE_OPTIONS, QUEST_SIZES, PLOT_DECK_SMALL, PLOT_DECK_LARGE} from '../src/engine.js';

let seed = 8675309;
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const originalRandom = Math.random;
Math.random = random;
const moduleNames = ['lady', 'excalibur', 'trapper', 'plots'];
const combinations = Array.from({length: 16}, (_, mask) => moduleNames.filter((_, bit) => mask & (1 << bit)));
let games = 0, commands = 0, invalidConfigurations = 0;
const phases = new Set();

function run(count, selectedRoles, modules) {
  const roles = [...selectedRoles];
  if (roles.includes('morgana') && !roles.includes('percival')) roles.push('percival');
  const config = {roles, modules, assassinRole: 'assassin', plotDeck: count <= 6 ? PLOT_DECK_SMALL : PLOT_DECK_LARGE};
  try { roleList(config, count); } catch (error) {
    if (!/Too many|included twice|Percival requires/.test(error.message)) throw error;
    invalidConfigurations++;
    return;
  }
  const state = createRoom('TEST', 'Player 0', 'p0');
  for (let index = 1; index < count; index++) join(state, `Player ${index}`, `p${index}`);
  act(state, 'p0', {type: 'configure', ...config});
  act(state, 'p0', {type: 'start'});
  const context = JSON.stringify({count, roles, modules});
  let steps = 0;
  while (state.phase !== 'over' && steps++ < 800) {
    phases.add(state.phase);
    const id = waitingOn(state);
    assert(id, `No actor in ${state.phase}: ${context}`);
    const projection = view(state, id);
    const available = projection.forms;
    assert(available.length, `No command in ${state.phase}: ${context}`);
    let form = available[0];
    if (state.phase === 'quest') form = available[Math.floor(random() * available.length)];
    if (state.phase === 'excalibur' && available[0].fields[0].options.length > 1) {
      form = {...form, fields: form.fields.map(field => ({...field, options: [...field.options.slice(1), field.options[0]]}))};
    }
    const action = Object.fromEntries(Object.entries(form).filter(([key]) => !['label', 'fields'].includes(key)));
    for (const field of form.fields) {
      const size = QUEST_SIZES[count][state.quest] + (modules.includes('trapper') ? 1 : 0);
      action[field.name] = field.multiple ? field.options.slice(0, size).map(option => option.value) : field.options[0]?.value;
    }
    if (action.type === 'propose' && modules.includes('excalibur')) action.excalibur = action.team.find(member => member !== id);
    if (action.type === 'assassinate' && !action.merlin) {
      action.senior = state.players[0].id;
      action.junior = state.players[1].id;
    }
    try { act(state, id, action); } catch (error) {
      throw Error(`${error.message}; phase=${state.phase}; actor=${id}; action=${JSON.stringify(action)}; config=${context}`);
    }
    commands++;
    for (const player of state.players) {
      const projected = view(state, player.id);
      assert.equal(projected.cards, undefined);
      assert.equal(projected.plotDeck, undefined);
      assert.equal(projected.loyaltyChecks, undefined);
      if (state.phase !== 'over') assert(projected.players.every(other => other.team === null));
    }
  }
  assert.equal(state.phase, 'over', `Did not finish: ${context}`);
  assert(state.history.length <= 5);
  assert(state.winners.length > 0);
  games++;
  if (games % 250 === 0) console.error(`Verified ${games} games, ${commands} commands`);
}

try {
  for (const modules of combinations) {
    run(10, [], modules);
    for (let first = 0; first < ROLE_OPTIONS.length; first++) {
      run(10, [ROLE_OPTIONS[first].id], modules);
      for (let second = first + 1; second < ROLE_OPTIONS.length; second++) run(10, [ROLE_OPTIONS[first].id, ROLE_OPTIONS[second].id], modules);
    }
  }
  for (let count = 5; count <= 9; count++) {
    for (const modules of combinations) run(count, [], modules);
    for (const option of ROLE_OPTIONS) run(count, [option.id], moduleNames);
  }
  console.log(JSON.stringify({games, commands, invalidConfigurations, phases: [...phases].sort(), result: 'passed'}, null, 2));
} finally {
  Math.random = originalRandom;
}
