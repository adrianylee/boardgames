// The optional modules, as data: Garage upgrade cards, Weather tokens and Road Conditions tokens. rules.js reads
// these tables. The upgrade cards are our own design built from the published symbols, not the printed deck.
//
// An upgrade card is {cat, level, name, speed} plus at most one way of setting its speed:
//   speed: n          a fixed value
//   choices: [a, b]   the driver picks one when the card is revealed (Brakes)
//   flip: true        flips for a random Speed card like Stress (4 Wheel Drive)
// and `sym`, its symbols:
//   mandatory, applied when revealed: heat n (pay n Heat), scrap n (flip n cards from deck to discard),
//     adjust ±n (your corner limits this turn), oneTime (removed from the game instead of discarded)
//   optional, used in the React step: cooldown n, slip n (extra Slipstream spaces), reduceStress n,
//     refresh (back on top of the deck), salvage n (shuffle up to n discards back into the deck),
//     direct (may be played straight from hand), accelerate (+1 Speed per card flipped or played this turn)

export const SYMBOLS = {
  heat: {label: 'Heat', mandatory: true, text: n => `Pay ${n} Heat when revealed. If you cannot, the card is discarded and you flip for a Speed card instead.`},
  scrap: {label: 'Scrap', mandatory: true, text: n => `Flip the top ${n} cards of your deck into your discard pile.`},
  adjust: {label: 'Adjust Speed Limit', mandatory: true, text: n => `Corners you cross this turn are ${n > 0 ? '+' : ''}${n} for you.`},
  oneTime: {label: 'One-time use', mandatory: true, text: () => 'Removed from the game at the Discard step.'},
  cooldown: {label: 'Cooldown', text: n => `Return up to ${n} Heat from your hand to your Engine.`},
  slip: {label: 'Slipstream boost', text: n => `If you Slipstream this turn, move ${n} extra.`},
  reduceStress: {label: 'Reduce Stress', text: n => `Discard up to ${n} Stress cards from your hand.`},
  refresh: {label: 'Refresh', text: () => 'Put this card back on top of your deck at the end of the React step.'},
  salvage: {label: 'Salvage', text: n => `Shuffle up to ${n} cards from your discard pile back into your deck.`},
  direct: {label: 'Direct Play', text: () => 'May be played from your hand during the React step, as if played normally.'},
  accelerate: {label: 'Accelerate', text: () => '+1 Speed for every card played or flipped this turn.'},
};

export const CATEGORIES = {
  '4wd': '4 Wheel Drive', brakes: 'Brakes', cooling: 'Cooling System', body: 'Body', rpm: 'R.P.M.', tires: 'Tires',
  wings: 'Wings', turbo: 'Turbocharger', fuel: 'Fuel', pedal: 'Gas Pedal', suspension: 'Suspension',
};

const B = 'basic', A = 'advanced';
export const UPGRADES = [
  {key: '4wd-1', cat: '4wd', level: B, name: 'Traction Box', flip: true, sym: {cooldown: 1}},
  {key: '4wd-2', cat: '4wd', level: B, name: 'Mud Plugger', flip: true, sym: {reduceStress: 1}},
  {key: '4wd-3', cat: '4wd', level: A, name: 'All-Grip', flip: true, sym: {accelerate: true}},
  {key: 'brakes-1', cat: 'brakes', level: B, name: 'Drum Brakes', choices: [1, 3]},
  {key: 'brakes-2', cat: 'brakes', level: B, name: 'Disc Brakes', choices: [2, 4]},
  {key: 'brakes-3', cat: 'brakes', level: A, name: 'Carbon Brakes', choices: [1, 3, 5], sym: {adjust: 1}},
  {key: 'cooling-1', cat: 'cooling', level: B, name: 'Big Radiator', speed: 1, sym: {cooldown: 2}},
  {key: 'cooling-2', cat: 'cooling', level: B, name: 'Oil Cooler', speed: 2, sym: {cooldown: 1}},
  {key: 'cooling-3', cat: 'cooling', level: A, name: 'Water Spray', speed: 3, sym: {cooldown: 2, oneTime: true}},
  {key: 'body-1', cat: 'body', level: B, name: 'Roll Cage', speed: 2, sym: {reduceStress: 1}},
  {key: 'body-2', cat: 'body', level: B, name: 'Bucket Seat', speed: 1, sym: {reduceStress: 2}},
  {key: 'body-3', cat: 'body', level: A, name: 'Monocoque', speed: 3, sym: {reduceStress: 1, salvage: 2}},
  {key: 'rpm-1', cat: 'rpm', level: B, name: 'Rev Limiter', speed: 2, sym: {slip: 1}},
  {key: 'rpm-2', cat: 'rpm', level: B, name: 'Short Shift', speed: 3, sym: {slip: 1, heat: 1}},
  {key: 'rpm-3', cat: 'rpm', level: A, name: 'Redline', speed: 2, sym: {slip: 2, direct: true}},
  {key: 'tires-1', cat: 'tires', level: B, name: 'Wide Slicks', speed: 2, sym: {adjust: 1}},
  {key: 'tires-2', cat: 'tires', level: B, name: 'Hard Compound', speed: 2, sym: {cooldown: 3, adjust: -1}},
  {key: 'tires-3', cat: 'tires', level: A, name: 'Soft Compound', speed: 3, sym: {adjust: 2, heat: 1}},
  {key: 'wings-1', cat: 'wings', level: B, name: 'Rear Wing', speed: 3, sym: {adjust: 1, heat: 1}},
  {key: 'wings-2', cat: 'wings', level: B, name: 'Nose Fins', speed: 1, sym: {adjust: 2}},
  {key: 'wings-3', cat: 'wings', level: A, name: 'High Wing', speed: 4, sym: {adjust: 2, heat: 1, scrap: 1}},
  {key: 'turbo-1', cat: 'turbo', level: B, name: 'Supercharger', speed: 6, sym: {heat: 1}},
  {key: 'turbo-2', cat: 'turbo', level: B, name: 'Twin Turbo', speed: 7, sym: {heat: 2}},
  {key: 'turbo-3', cat: 'turbo', level: A, name: 'Big Turbo', speed: 9, sym: {heat: 2, scrap: 2}},
  {key: 'fuel-1', cat: 'fuel', level: B, name: 'Nitro', speed: 5, sym: {oneTime: true}},
  {key: 'fuel-2', cat: 'fuel', level: B, name: 'Methanol', speed: 4, sym: {oneTime: true, cooldown: 2}},
  {key: 'fuel-3', cat: 'fuel', level: A, name: 'Rocket Fuel', speed: 6, sym: {oneTime: true, accelerate: true}},
  {key: 'pedal-1', cat: 'pedal', level: B, name: 'Light Pedal', speed: 1, sym: {accelerate: true}},
  {key: 'pedal-2', cat: 'pedal', level: B, name: 'Heel-and-Toe', speed: 2, sym: {accelerate: true, heat: 1}},
  {key: 'pedal-3', cat: 'pedal', level: A, name: 'Hair Trigger', speed: 2, sym: {accelerate: true, direct: true}},
  {key: 'suspension-1', cat: 'suspension', level: B, name: 'Coil Springs', speed: 2, sym: {refresh: true}},
  {key: 'suspension-2', cat: 'suspension', level: B, name: 'Dampers', speed: 1, sym: {refresh: true, cooldown: 1}},
  {key: 'suspension-3', cat: 'suspension', level: A, name: 'Active Ride', speed: 3, sym: {refresh: true, salvage: 2}},
];

// Two copies of each design make the draft pool.
export const COPIES = 2;

export const WEATHER = [
  {id: 'freezing', name: 'Freezing Cold', setup: {stress: -1}, effect: 'cooling', text: '-1 Stress in every deck. Weather sectors give +1 Cooldown.'},
  {id: 'heavyRain', name: 'Heavy Rain', setup: {stress: 1}, effect: 'slip2', text: '+1 Stress in every deck. Weather sectors give +2 Slipstream.'},
  {id: 'rain', name: 'Rain', setup: {heatToDeck: 3}, effect: 'cooling', text: '3 Heat from each Engine shuffled into the deck. Weather sectors give +1 Cooldown.'},
  {id: 'fog', name: 'Fog', setup: {heat: 1}, effect: 'noSlip', text: '+1 Heat in every Engine. No Slipstream starts in weather sectors.'},
  {id: 'cloudy', name: 'Cloudy', setup: {stress: -1}, effect: 'noCooling', text: '-1 Stress in every deck. No Cooldown in weather sectors.'},
  {id: 'sunny', name: 'Sunny', setup: {heatToDiscard: 3}, effect: 'slip2', text: '3 Heat from each Engine start in the discard. Weather sectors give +2 Slipstream.'},
];

// kind 'corner' changes the corner itself, kind 'sector' the stretch after it, up to the next corner line.
export const ROAD = [
  {id: 'limitUp', kind: 'corner', name: '+1 Speed Limit', text: 'This corner\'s limit is 1 higher.'},
  {id: 'limitDown', kind: 'corner', name: '-1 Speed Limit', text: 'This corner\'s limit is 1 lower.'},
  {id: 'overheat', kind: 'corner', name: 'Overheat', text: 'Crossing over the limit costs 1 extra Heat.'},
  {id: 'slipBoost', kind: 'sector', name: 'Slipstream Boost', text: 'Slipstreaming from this sector moves 1 extra space.'},
  {id: 'heatControl', kind: 'sector', name: 'Heat Control', text: 'Boosting in this sector costs no Heat.'},
  {id: 'weather', kind: 'sector', name: 'Weather', text: 'The race weather\'s effect applies in this sector.'},
];
export const ROAD_BAG = ROAD.flatMap(r => [r.id, r.id]);
export const ROAD_BY_ID = Object.fromEntries(ROAD.map(r => [r.id, r]));
export const WEATHER_BY_ID = Object.fromEntries(WEATHER.map(w => [w.id, w]));
export const UPGRADE_BY_KEY = Object.fromEntries(UPGRADES.map(u => [u.key, u]));
