// Rio Grande Games Bohnanza, Version 5.0 (2017), pp. 2 and 7.
// thresholds are [beans required, coins earned]; missing coin levels are intentional.
export const BEANS = {
  blue: {name:'Blue Bean', count:20, thresholds:[[4,1],[6,2],[8,3],[10,4]], art:0, color:'#568eb6'},
  chili: {name:'Chili Bean', count:18, thresholds:[[3,1],[6,2],[8,3],[9,4]], art:1, color:'#dc7854'},
  stink: {name:'Stink Bean', count:16, thresholds:[[3,1],[5,2],[7,3],[8,4]], art:2, color:'#94a16b'},
  green: {name:'Green Bean', count:14, thresholds:[[3,1],[5,2],[6,3],[7,4]], art:3, color:'#549776'},
  soy: {name:'Soy Bean', count:12, thresholds:[[2,1],[4,2],[6,3],[7,4]], art:4, color:'#c7a555'},
  blackeyed: {name:'Black-eyed Bean', count:10, thresholds:[[2,1],[4,2],[5,3],[6,4]], art:5, color:'#9b887a'},
  red: {name:'Red Bean', count:8, thresholds:[[2,1],[3,2],[4,3],[5,4]], art:6, color:'#b96669'},
  garden: {name:'Garden Bean', count:6, thresholds:[[2,2],[3,3]], art:7, color:'#75a37b'},
  cocoa: {name:'Cocoa Bean', count:4, thresholds:[[2,2],[3,3],[4,4]], art:8, color:'#9e745a'},
  wax: {name:'Wax Bean', count:22, thresholds:[[4,1],[8,2],[11,3],[13,4]], art:9, color:'#c7aa44'},
  coffee: {name:'Coffee Bean', count:24, thresholds:[[4,1],[7,2],[10,3],[12,4]], art:10, color:'#785d50'}
};
export function payout(type, count) {
  return (BEANS[type]?.thresholds ?? []).reduce((value,[minimum,coins])=>count>=minimum?coins:value,0);
}
export function beanTypes(mode,n) {
  if(mode==='base') return Object.keys(BEANS).slice(0,8);
  return Object.keys(BEANS).filter(t=>n===3?t!=='cocoa':n<=5?t!=='coffee':!['cocoa','garden'].includes(t));
}
