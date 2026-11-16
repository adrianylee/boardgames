import { costOf } from '../game/data.ts';
import type { GameView } from '../game/view.ts';
import { Token } from './art/tokens.tsx';
import { tokenKinds } from './tokenCatalogue.ts';

/** The always-on legend: every token in this game, the values it comes in, what it costs and what it does. */
export function TokenKey({ game, id }: { game: GameView; id?: string }) {
  const kinds = tokenKinds(game);
  const owned = new Map<string, number>(game.me && game.phase !== 'brew' ? game.me.owned.map(entry => [`${entry.color}:${entry.value}`, entry.count]) : []);
  const showOwned = owned.size > 0;
  return <section className="panel token-key" id={id} aria-label="Token key">
    <div className="row token-key-head"><h2 className="grow">Token key</h2><span className="muted small">Hover any token for details</span></div>
    <ul>
      {kinds.map(kind => {
        const total = kind.values.reduce((sum, value) => sum + (owned.get(`${kind.color}:${value}`) ?? 0), 0);
        return <li key={kind.color}>
          <div className="key-chips">
            {kind.values.map(value => {
              const price = game.me?.shop.find(item => item.color === kind.color && item.value === value)?.cost ?? costOf(game.settings.books, kind.color, value);
              return <span className="key-chip" key={value}>
                <Token color={kind.color} value={value} size={34} />
                <span className="key-price">{price === null ? '' : price}</span>
              </span>;
            })}
          </div>
          <div className="key-text">
            <h3>{kind.name}{showOwned && <span className="badge key-owned" title="Tokens of this colour that you own">×{total}</span>}</h3>
            <p className="key-source">{kind.source}</p>
            <p>{kind.rule}</p>
          </div>
        </li>;
      })}
    </ul>
    <p className="key-foot muted small"><span className="coin" aria-hidden="true" /> Numbers under a token are its shop price. A token's value is how far it moves.</p>
  </section>;
}
