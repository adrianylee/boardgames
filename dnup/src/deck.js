// Synthetic inventory authorized by the user. These pairs and removal groups
// are not a transcription of the physical DNUP deck.
export const PROVISIONAL_DECK = [];
for (let first = 1; first <= 10; first++) {
  for (let second = first + 1; second <= 10; second++) {
    if (second - first === 5) continue;
    const index = PROVISIONAL_DECK.length;
    PROVISIONAL_DECK.push({id: `sample-${index + 1}`, values: [first, second], minPlayers: index < 24 ? 2 : index < 30 ? 3 : index < 36 ? 4 : 5, start: first === 1 && second === 5});
  }
}
export const DECK_NOTICE = 'Provisional deck: paired values and player-count removal groups are synthetic. Import an official 40-card inventory in the lobby for physical-edition play.';
