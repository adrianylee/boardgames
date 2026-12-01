// One colour per spirit, used for tokens, icons, cost pips, card accents and art backdrops.
export const SPIRITS = {
  black: { key: 'black', name: 'Dark Rum', short: 'Rum', letter: 'K', color: '#2a1f27', rim: '#8d7a86', bg: '#46323f', ink: '#f6ead6', bottle: 'Round pot-belly bottle' },
  white: { key: 'white', name: 'Vodka', short: 'Vodka', letter: 'W', color: '#dfeaf3', rim: '#9fb4c5', bg: '#5b7d96', ink: '#2a4560', bottle: 'Tall slim bottle' },
  red: { key: 'red', name: 'Whisky', short: 'Whisky', letter: 'R', color: '#c8381a', rim: '#f0866b', bg: '#8f2e17', ink: '#fff0dc', bottle: 'Square decanter with stopper' },
  blue: { key: 'blue', name: 'Tequila', short: 'Tequila', letter: 'B', color: '#1f78d1', rim: '#7fb8f0', bg: '#1b4f8f', ink: '#f4f9ff', bottle: 'Agave-bulb bottle' },
  green: { key: 'green', name: 'Gin', short: 'Gin', letter: 'G', color: '#2a9b4f', rim: '#7fd49a', bg: '#1f6a3a', ink: '#f2fff4', bottle: 'Angular shouldered bottle' },
  gold: { key: 'gold', name: 'Bitters', short: 'Bitters', letter: '*', color: '#e3a91f', rim: '#ffd876', bg: '#8a6414', ink: '#4a2f08', bottle: 'Dasher bottle' },
};
export const LETTER_TO_COLOR = { K: 'black', W: 'white', R: 'red', B: 'blue', G: 'green' };

// Patrons keyed by the engine noble id. Names are invented.
export const PATRONS = {
  'noble-black-red-white': { name: 'Captain Mabel Quill', title: 'Spirit collector', p: { skin: '#e7b88f', hair: '#6b4a2f', hs: 'bun', hat: 'captain', fh: 'none', gl: 'none', coat: '#2f3f63', acc: 'sash', bg: '#c9a35a' } },
  'noble-black-white': { name: 'Baron Lucien Dufour', title: 'Master distiller', p: { skin: '#f0c9a4', hair: '#cfcfcf', hs: 'bald', hat: 'none', fh: 'mustache', gl: 'monocle', coat: '#5a2a3a', acc: 'cravat', bg: '#7d9bb5' } },
  'noble-black-red-green': { name: 'Dame Perpetua Thorn', title: 'Vintner and collector', p: { skin: '#d9a47c', hair: '#2a2a2a', hs: 'long', hat: 'none', fh: 'none', gl: 'round', coat: '#2c5a3f', acc: 'grapes', bg: '#b57a5a' } },
  'noble-white-blue-green': { name: 'Don Aurelio Vega', title: 'Agave distiller', p: { skin: '#b9825a', hair: '#1f1a17', hs: 'short', hat: 'sombrero', fh: 'mustache', gl: 'none', coat: '#a43d2a', acc: 'bowtie', bg: '#5aa3c9' } },
  'noble-blue-green-red': { name: 'Priya Anand', title: 'Botanical gin maker', p: { skin: '#a8714a', hair: '#1a1214', hs: 'long', hat: 'none', fh: 'none', gl: 'round', coat: '#d0a23a', acc: 'sprig', bg: '#6fb58a' } },
  'noble-black-blue-white': { name: 'Ignatius Boone', title: 'Rum runner turned collector', p: { skin: '#e2b08a', hair: '#8a3b22', hs: 'curly', hat: 'bowler', fh: 'beard', gl: 'none', coat: '#3b2f2a', acc: 'cravat', bg: '#4d7aa8' } },
  'noble-blue-white': { name: 'Marguerite Delacroix', title: 'Cognac vintner', p: { skin: '#f3d2b3', hair: '#c9a24a', hs: 'bun', hat: 'beret', fh: 'none', gl: 'none', coat: '#7a2f4d', acc: 'grapes', bg: '#8fb3d6' } },
  'noble-green-red': { name: 'Hendrik Vos', title: 'Genever distiller', p: { skin: '#efc29b', hair: '#d8c9a0', hs: 'short', hat: 'flat', fh: 'goatee', gl: 'round', coat: '#33503a', acc: 'apron', bg: '#c58a6a' } },
  'noble-green-blue': { name: 'Lady Cordelia Ashgrove', title: 'Fine spirits collector', p: { skin: '#f6d9c2', hair: '#9a9a9a', hs: 'bun', hat: 'tophat', fh: 'none', gl: 'monocle', coat: '#2a6b6b', acc: 'magnifier', bg: '#7fc0a8' } },
  'noble-black-red': { name: 'Kenji Watanabe', title: 'Whisky blender', p: { skin: '#e9c19b', hair: '#161616', hs: 'short', hat: 'none', fh: 'none', gl: 'round', coat: '#5b2420', acc: 'apron', bg: '#b3563c' } },
};
