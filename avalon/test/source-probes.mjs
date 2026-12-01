import assert from 'node:assert/strict';
import {createRoom, join, act, ROLES} from '../src/engine.js';

function fixture(roles) {
  const state = createRoom('TEST', 'Player 0', 'p0');
  for (let index = 1; index < roles.length; index++) join(state, `Player ${index}`, `p${index}`);
  act(state, 'p0', {type: 'start'});
  state.players.forEach((player, index) => Object.assign(player, {role: roles[index], team: ROLES[roles[index]].team, assassin: roles[index] === 'assassin', messages: 0, information: []}));
  state.phase = 'quest';
  state.cards = {};
  state.submittedCards = {};
  state.history = [];
  state.leader = 0;
  return state;
}

const messengers = ['merlin', 'seniorMessenger', 'juniorMessenger', 'assassin', 'evilMessenger'];
for (const [member, card, success] of [['p1', 'goodMessage', true], ['p4', 'evilMessage', false]]) {
  const state = fixture(messengers);
  state.team = ['p0', member];
  act(state, 'p0', {type: 'quest', card: 'success'});
  act(state, member, {type: 'quest', card});
  assert.equal(state.history[0].success, success, `Printed page 15: ${card} polarity`);
}

const combined = ['merlin', 'seniorMessenger', 'juniorMessenger', 'goodSorcerer', 'assassin', 'evilMessenger', 'evilSorcerer'];
for (const [member, card, success] of [['p1', 'goodMessage', false], ['p5', 'evilMessage', true]]) {
  const state = fixture(combined);
  state.team = [member, 'p3'];
  act(state, member, {type: 'quest', card});
  act(state, 'p3', {type: 'quest', card: 'magic'});
  assert.equal(state.history[0].success, success, `Printed pages 14-15: ${card} then odd Magic`);
}

for (const [priorEvil, success] of [[0, false], [1, true]]) {
  const state = fixture(combined);
  state.quest = 4;
  state.history = [true, false, true, false].map((result, index) => ({quest: index + 1, success: result, rogues: []}));
  state.goodMessages = 3;
  state.evilMessages = priorEvil;
  state.team = ['p0', 'p2', 'p3', 'p5'];
  for (const [member, card] of [['p0', 'success'], ['p2', 'success'], ['p3', 'magic'], ['p5', 'evilMessage']]) act(state, member, {type: 'quest', card});
  assert.equal(state.history.at(-1).success, success, `Printed pages 14-15: final Message, backup cancellation, then odd Magic; prior Evil=${priorEvil}`);
}

{
  const state = fixture(['merlin', 'untrustworthy', 'servant', 'assassin', 'minion']);
  state.phase = 'recruitment';
  act(state, 'p3', {type: 'recruit', target: 'p1'});
  assert.throws(() => act(state, 'p3', {type: 'assassinate', merlin: 'p0'}));
  act(state, 'p1', {type: 'assassinate', merlin: 'p0'});
  assert.equal(state.winner, 'evil', 'Printed page 16: the recruited Servant performs assassination');
}

console.log('Passed 7 independent source probes: Message polarity, Magic and final backup interactions, and recruited assassination.');
