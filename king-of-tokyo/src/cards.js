export const CARDS = [
  {id:'pulse',name:'Midnight pulse',cost:3,kind:'discard',effect:'stars',n:2,text:'Gain 2 victory points.'},
  {id:'feast',name:'Moonlight feast',cost:3,kind:'discard',effect:'heal',n:3,text:'Recover 3 health, even in Tokyo.'},
  {id:'reactor',name:'Stolen reactor',cost:2,kind:'discard',effect:'energy',n:4,text:'Gain 4 energy.'},
  {id:'siren',name:'Citywide siren',cost:4,kind:'discard',effect:'blast',n:2,text:'Every other monster loses 2 health. This is not a Smash.'},
  {id:'rumor',name:'Dreadful rumor',cost:3,kind:'discard',effect:'wicked',n:2,text:'Gain 2 wickedness.'},
  {id:'crown',name:'Crown of static',cost:5,kind:'discard',effect:'stars',n:4,text:'Gain 4 victory points.'},
  {id:'armor',name:'Iron overcoat',cost:4,kind:'keep',effect:'armor',n:1,text:'Reduce each Smash against you by 1, to a minimum of 0.'},
  {id:'claws',name:'Razor skyline',cost:5,kind:'keep',effect:'claws',n:1,text:'Your Smash deals 1 extra damage when you roll at least one claw.'},
  {id:'battery',name:'Neon battery',cost:4,kind:'keep',effect:'battery',n:1,text:'Gain 1 extra energy when you resolve at least one energy die.'},
  {id:'giant',name:'Bigger than midnight',cost:4,kind:'keep',effect:'maxhealth',n:2,text:'Your maximum health increases by 2. Recover 2 health now.'},
  {id:'cable',name:'Live-wire appetite',cost:4,kind:'keep',effect:'income',n:1,text:'Gain 1 energy at the start of your turns.'},
  {id:'fame',name:'Front-page monster',cost:5,kind:'keep',effect:'fame',n:1,text:'Gain 1 extra point when scoring a group of three or more 3s.'},
  {id:'lair',name:'Underpass lair',cost:4,kind:'keep',effect:'regen',n:1,text:'Recover 1 health at the start of your turns, even in Tokyo.'},
  {id:'discount',name:'Black-market contact',cost:4,kind:'keep',effect:'discount',n:1,text:'Power cards cost you 1 less energy, to a minimum of 0.'},
  {id:'static',name:'Static storm',cost:3,kind:'discard',effect:'blast',n:1,text:'Every other monster loses 1 health. Gain 1 point.'},
  {id:'billboard',name:'Billboard takeover',cost:4,kind:'discard',effect:'stars',n:3,text:'Gain 3 victory points.'},
  {id:'vault',name:'Vault raid',cost:3,kind:'discard',effect:'energy',n:5,text:'Gain 5 energy.'},
  {id:'hospital',name:'After-hours clinic',cost:2,kind:'discard',effect:'heal',n:2,text:'Recover 2 health, even in Tokyo.'}
];
export const CARD = Object.fromEntries(CARDS.map(c=>[c.id,c]));
export const TILES = [
  {id:'w3a',level:3,name:'Night train',effect:'income',n:1,text:'Gain 1 energy at the start of your turns.'},
  {id:'w3b',level:3,name:'Back-alley bargain',effect:'discount',n:1,text:'Power cards cost 1 less energy.'},
  {id:'w3c',level:3,name:'Rooftop refuge',effect:'regen',n:1,text:'Recover 1 health at the start of your turns.'},
  {id:'w3d',level:3,name:'Neon veins',effect:'battery',n:1,text:'Gain 1 extra energy when resolving energy dice.'},
  {id:'w6a',level:6,name:'Radioactive rain',effect:'claws',n:1,text:'Your Smash deals 1 extra damage if you roll a claw.'},
  {id:'w6b',level:6,name:'Concrete hide',effect:'armor',n:1,text:'Reduce each incoming Smash by 1.'},
  {id:'w6c',level:6,name:'Towering terror',effect:'maxhealth',n:2,text:'Increase maximum health by 2. Recover 2 health now.'},
  {id:'w6d',level:6,name:'Tabloid sensation',effect:'fame',n:1,text:'Gain 1 extra point for a scoring group of 3s.'},
  {id:'w10a',level:10,name:'The city is mine',effect:'stars',n:4,text:'Immediately gain 4 victory points.'},
  {id:'w10b',level:10,name:'Midnight ascendant',effect:'heal',n:5,text:'Immediately recover 5 health, even in Tokyo.'}
];
export const TILE = Object.fromEntries(TILES.map(c=>[c.id,c]));
