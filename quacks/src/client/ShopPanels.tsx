import { useState } from 'react';
import { END_SPACE, TRACK } from '../game/data.ts';
import type { GameView, PublicPlayer } from '../game/view.ts';
import { Token } from './art/tokens.tsx';
import { OwnedTokens, PriceMods, PriceTag } from './Decision.tsx';
import { tokenName } from './tokenCatalogue.ts';
import { Coin, Icon, Star } from './ui.tsx';

/** Where this brewer's droplet would score if they stopped now (the same space the cauldron halo marks). */
function stopSpace(me: PublicPlayer) {
  if (me.overflow.length) return END_SPACE;
  return me.cauldron.length ? Math.min(Math.max(...me.cauldron.map(entry => entry.pos)) + 1, END_SPACE) : Math.min(me.start, END_SPACE);
}

function readOpen() {
  try { return localStorage.getItem('quacks-shop-preview') !== 'closed'; } catch { return true; }
}

/** While brewing: the shop this brewer will face, with this round's prices, so they can weigh one more draw. */
export function ShopPreview({ game, me }: { game: GameView; me: PublicPlayer }) {
  const [open, setOpen] = useState(readOpen);
  const items = game.me?.shop ?? [];
  const space = stopSpace(me);
  const [money, vp] = TRACK[space];
  const final = game.round === 9;
  const toggle = () => {
    setOpen(!open);
    try { localStorage.setItem('quacks-shop-preview', open ? 'closed' : 'open'); } catch { /* storage is optional */ }
  };
  return <section className={`panel shop-preview fold ${open ? 'open' : ''}`} aria-label="Next shop">
    <div className="row wrap fold-head">
      <h3 className="grow"><button className="fold-toggle" aria-expanded={open} aria-controls="shop-preview-body" onClick={toggle}>
        <Icon name="chevron" size={18} className="fold-chevron" />{final ? 'Final market preview' : 'Next shop'}</button></h3>
      <span className="pill-light" title="What you would take away if you stopped on your next space">
        If you stop now: <Coin n={money} /> <Star n={vp} />
      </span>
    </div>
    {open && <div id="shop-preview-body">
      <PriceMods game={game} />
      {final
        ? <p className="muted small">Final round: nothing is bought. Every 5 money buys 1 victory point, so <b>{money}</b> money is worth <Star n={Math.floor(money / 5)} />.</p>
        : <div className="shop-grid compact" role="list">
          {items.map(item => {
            const out = !item.available || item.stock <= 0;
            const reach = item.cost <= money;
            return <div key={`${item.color}${item.value}`} role="listitem" className={`shop-item preview ${out ? 'out' : reach ? 'reach' : ''}`}
              aria-label={`${tokenName(item.color, item.value)}, ${item.cost} money${reach ? ', within reach' : ''}`}>
              <Token color={item.color} value={item.value} size={40} />
              <span className="small name">{tokenName(item.color, item.value)}</span>
              <PriceTag game={game} color={item.color} value={item.value} cost={item.cost} />
              <span className="stock">{!item.available ? (item.color === 'yellow' ? 'From round 2' : 'From round 3') : item.stock <= 0 ? 'Sold out' : reach ? 'Within reach' : `${item.stock} left`}</span>
            </div>;
          })}
        </div>}
      <p className="muted small" style={{ marginTop: 8 }}>You may buy up to two tokens of different colours. Leftover money is lost, and a token marked within reach is affordable at your current space.</p>
    </div>}
  </section>;
}

/** The whole shopping phase, for every brewer, whoever's turn it is: what you own and what changes the prices. */
export function ShopAside({ game }: { game: GameView }) {
  if (!game.me) return null;
  return <section className="panel shop-aside" aria-label="Your tokens">
    <OwnedTokens game={game} title="Your tokens" />
    <PriceMods game={game} />
  </section>;
}
