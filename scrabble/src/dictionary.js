import {dictionaryWords,settleDictionary} from './engine.js';
const cache=new Map(),pending=new Map();
export const OSPD_SOURCE='https://scrabble.merriam.com/finder/';
export function parseOfficialLookup(html,word){
 const text=String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');
 const match=text.match(new RegExp('\\b'+word+'\\s+is\\s+(not\\s+)?a\\s+playable\\s+word\\b','i'));
 if(!match)throw Error('OSPD lookup format is unavailable. No word was accepted.');
 return !match[1];
}
export async function lookupWord(input,fetcher=fetch){
 const word=String(input).toUpperCase();if(!/^[A-Z]{2,15}$/.test(word))throw Error('OSPD words must contain 2 to 15 letters.');
 const entry=cache.get(word);if(entry&&Date.now()-entry.at<86400000)return entry.valid;
 if(pending.has(word))return pending.get(word);
 const task=Promise.resolve().then(async()=>{
 try{const response=await fetcher(OSPD_SOURCE+word.toLowerCase(),{signal:AbortSignal.timeout(8000),redirect:'follow'});
 if(!response.ok||response.url&&new URL(response.url).hostname!=='scrabble.merriam.com')throw Error('OSPD lookup is unavailable.');
 const html=await response.text();if(html.length>500000)throw Error('OSPD response was too large.');const valid=parseOfficialLookup(html,word);
 if(cache.size>=512)cache.delete(cache.keys().next().value);cache.set(word,{valid,at:Date.now()});return valid;
 }catch(e){if(e.message.startsWith('OSPD'))throw e;throw Error('OSPD lookup is unavailable. Retry when online; no play was accepted.');}
 finally{pending.delete(word);}
 });pending.set(word,task);return task;
}
export async function validatePending(state,lookup=lookupWord){const words=[...new Set(dictionaryWords(state))];if(!words.length)return;const entries=await Promise.all(words.map(async word=>[word,await lookup(word)]));settleDictionary(state,Object.fromEntries(entries));}
