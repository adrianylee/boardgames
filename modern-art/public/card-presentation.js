import {ARTISTS} from './engine.js';
import {CARD_ART} from './card-art.js';
import {auctionSymbol} from './auction-symbols.js';

export const ARTIST_COLORS=['#eca6b1','#91c8c7','#c5ce9b','#efba77','#9ab1d0'];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function artworkFor(card){
  const artwork=CARD_ART[card.id];
  if(!artwork||artwork.artist!==card.artist)throw Error(`Card artwork is not registered: ${card.id}`);
  return artwork;
}
export function picture(card){
  const artwork=artworkFor(card);
  return `<img class="art-image" src="${escape(artwork.src)}" alt="${escape(artwork.title)}" data-artwork="${escape(artwork.artworkId)}">`;
}
export function cardContents(card,{compact=false}={}){
  const artwork=artworkFor(card);
  return `<div class="picture">${picture(card)}</div><span class="card-artist">${escape(ARTISTS[card.artist])}</span>${compact?'':`<strong class="artwork-title">${escape(artwork.title)}</strong>`}${auctionSymbol(card.type,compact)}`;
}
export function cardFace(card,className='lot'){
  return `<article class="${className}" data-card-face="${escape(card.id)}" style="--c:${ARTIST_COLORS[card.artist]}">${cardContents(card)}</article>`;
}
