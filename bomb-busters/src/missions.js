// Mission setups. PROVISIONAL: the rulebook does not print the mission cards, so missions 1–8 below
// are a reconstruction. Edit this file from the real cards; nothing else needs to change.
//
//   blue:      [lowest, highest] value used (four copies of each)
//   red:       { play, of } — `of` red wires are revealed as possible values, `play` of them are
//              shuffled in; when play < of the rest are set aside unseen ("1 out of 2" etc.)
//   yellow:    same as red
//   equipment: whether equipment cards are dealt (one per expert)
export const MISSIONS = [
  { n: 1, name: "Training, Day 1", level: "Novice", blue: [1, 6], red: { play: 0, of: 0 }, yellow: { play: 0, of: 0 }, equipment: false,
    brief: "Only blue wires 1 to 6. Learn the dual cut." },
  { n: 2, name: "Training, Day 2", level: "Novice", blue: [1, 8], red: { play: 0, of: 0 }, yellow: { play: 2, of: 2 }, equipment: false,
    brief: "Yellow wires join: all yellows count as the same value, \"yellow\"." },
  { n: 3, name: "Training, Day 3", level: "Novice", blue: [1, 10], red: { play: 1, of: 1 }, yellow: { play: 0, of: 0 }, equipment: false,
    brief: "One red wire. Point at it and the bomb explodes." },
  { n: 4, name: "Second Day in the Field", level: "Intermediate", blue: [1, 12], red: { play: 1, of: 1 }, yellow: { play: 2, of: 2 }, equipment: true,
    brief: "All 48 blue wires and your first equipment." },
  { n: 5, name: "Partial Intel", level: "Intermediate", blue: [1, 12], red: { play: 1, of: 1 }, yellow: { play: 2, of: 3 }, equipment: true,
    brief: "2 out of 3 yellow wires: three values are marked, only two are real." },
  { n: 6, name: "Red Herring", level: "Intermediate", blue: [1, 12], red: { play: 1, of: 2 }, yellow: { play: 2, of: 2 }, equipment: true,
    brief: "1 out of 2 red wires: two values are marked, only one is real." },
  { n: 7, name: "Fog of War", level: "Intermediate", blue: [1, 12], red: { play: 1, of: 2 }, yellow: { play: 2, of: 3 }, equipment: true,
    brief: "Uncertain reds and uncertain yellows." },
  { n: 8, name: "Final Exam", level: "Expert", blue: [1, 12], red: { play: 2, of: 3 }, yellow: { play: 2, of: 3 }, equipment: true,
    brief: "Everything you have learned. Pass to open the next box of missions." },
];

// Equipment cards (number = the blue value that unlocks it after two of them are cut).
// PROVISIONAL: names and effects are from memory of the published cards.
export const EQUIPMENT = {
  1: { name: "Label ≠", text: "Put a ≠ between two adjacent wires in your stand that have different values." },
  2: { name: "Walkie-talkies", text: "Swap one of your wires with a wire in a teammate's stand; both stands are re-sorted." },
  3: { name: "Triple detector", text: "Dual cut pointing at 3 of a teammate's wires: it succeeds if any of them matches." },
  4: { name: "Post-it", text: "Put an info token on one of your own blue wires." },
  5: { name: "Super detector", text: "Dual cut pointing at a teammate's whole stand: it succeeds if any wire matches." },
  6: { name: "Rewinder", text: "Turn the detonator dial back one space." },
  7: { name: "Emergency batteries", text: "Recharge up to two used Double Detectors." },
  8: { name: "General radar", text: "Name a value: everyone shows whether they still have a wire of that value." },
  9: { name: "Stabilizer", text: "This turn, a failed dual cut does not move the dial and a red wire does not explode." },
  10: { name: "X or Y ray", text: "Dual cut naming two of your values for one wire: it succeeds if it is either." },
  11: { name: "Coffee mug", text: "Skip your turn and choose who plays next." },
  12: { name: "Label =", text: "Put an = between two adjacent wires in your stand that have the same value." },
};
