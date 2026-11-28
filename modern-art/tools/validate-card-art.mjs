import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

export async function validateCardArt(cards, artworks, publicRoot) {
  const require = (condition,message) => { if(!condition) throw Error(message); };
  require(artworks.length===cards.length,'Every card needs exactly one artwork record.');
  require(new Set(artworks.map(art=>art.id)).size===cards.length,'Card artwork records repeat a card id.');
  require(new Set(artworks.map(art=>art.artworkId)).size===cards.length,'Artwork identities must be unique.');
  require(new Set(artworks.map(art=>art.src)).size===cards.length,'Artwork paths must be unique.');
  const hashes = new Set();
  for(const card of cards){
    const art=artworks.find(entry=>entry.id===card.id);
    require(art&&art.artist===card.artist&&art.type===card.type,`Missing or mismatched artwork for ${card.id}.`);
    require(art.title&&art.subject&&art.provenance,`Artwork ${card.id} needs a subject, title and source.`);
    require(art.src.startsWith('/art/')&&!art.src.includes('..'),`Artwork ${card.id} must be a project asset.`);
    const bytes=await readFile(resolve(publicRoot,'.'+art.src));
    const digest=createHash('sha256').update(bytes).digest('hex');
    require(digest===art.contentHash,`Artwork bytes changed without rebuilding the catalog: ${card.id}.`);
    require(!hashes.has(digest),`Cards reuse identical artwork bytes: ${card.id}.`);
    hashes.add(digest);
    if(art.src.endsWith('.svg'))require(bytes.toString().includes('<svg')&&bytes.toString().includes('xmlns='),`Invalid SVG artwork: ${card.id}.`);
    else require(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),`Expected a captured PNG artwork: ${card.id}.`);
  }
  return {cards:cards.length,artworks:hashes.size,counts:[0,1,2,3,4].map(artist=>artworks.filter(art=>art.artist===artist).length)};
}
