import { useMemo, useState } from 'react';
import { COLOR_NAMES, GOLD_COLORS_VP, PATIENTS, TRACK, WITCHES, costOf } from '../game/data.ts';
import type { Color } from '../game/data.ts';
import type { Decision } from '../game/engine.ts';
import type { GameView, PublicPlayer } from '../game/view.ts';
import { Token } from './art/tokens.tsx';
import { Coin, Ruby, Star } from './ui.tsx';
import { play } from './sound.ts';
import { priceModifiers } from './tokenCatalogue.ts';

type Send = (action: Record<string, unknown> & { type: string }) => boolean;
const tokenLabel = (color: Color, value: number) => color === 'loco' ? 'Locoweed' : `${COLOR_NAMES[color]} ${value}`;

export function DecisionPanel({ game, me, send }: { game: GameView; me: PublicPlayer; send: Send }) {
  const decision = game.me?.queue[0];
  if (!decision) return null;
  const decide = (choice: string, payload?: unknown) => send({ type: 'decide', version: game.version, decisionId: decision.id, choice, payload });
  const yesNo = (yes: string, no: string) => <div className="choice-row">
    <button className="primary" onClick={() => decide('yes')}>{yes}</button><button onClick={() => decide('no')}>{no}</button>
  </div>;
  const tokensRow = (tokens: { id: number; color: Color; value: number }[], none: string, noneChoice = 'none') => <div className="choice-row">
    {tokens.map(t => <button key={t.id} className="token-choice chip-button" onClick={() => decide(String(t.id))}>
      <Token color={t.color} value={t.value} size={52} /><small>{tokenLabel(t.color, t.value)}</small></button>)}
    <button onClick={() => decide(noneChoice)}>{none}</button>
  </div>;
  const cauldronTokens = (filter: (entry: GameView['players'][number]['cauldron'][number]) => boolean) =>
    me.cauldron.filter(filter).map(entry => entry.token);

  let title = '';
  let body: React.ReactNode = null;
  switch (decision.kind) {
    case 'skull1': title = 'Your skull peeked into the bag'; body = <><p>You may place one of these right now. The rest go back.</p>{tokensRow(decision.tokens, 'Place none')}</>; break;
    case 'mandrake1': title = 'Mandrake'; body = <><p>The token before your mandrake is a boomberry. Put it back in your bag?</p>{yesNo('Put it back', 'Keep it')}</>; break;
    case 'yellow6': title = 'Mandrake'; body = <><p>Pay 1 <Ruby /> to move this mandrake 3 extra spaces?</p>{yesNo('Pay a ruby', 'No thanks')}</>; break;
    case 'devil': title = 'Shoulder Devil'; body = <><p>You drew a boomberry {decision.token.value}. Spend essence ({me.essence})?</p><div className="choice-row">
      <button className="primary" disabled={me.essence < 2} onClick={() => decide('double')}>Double its move (2 essence)</button>
      <button disabled={me.essence < 3} onClick={() => decide('return')}>Return it (3 essence)</button>
      <button onClick={() => decide('none')}>Place normally</button></div></>; break;
    case 'goiter': title = 'Grocer\'s Goiter'; body = <><p>Spend 2 essence to place this pumpkin on the next open ruby space?</p><div className="choice-row">
      <button className="primary" onClick={() => decide('ruby')}>Jump to the ruby</button><button onClick={() => decide('normal')}>Place normally</button></div></>; break;
    case 'newt': title = 'Eye of Newt'; body = <><p>Your token landed on a ruby space. Spend 2 essence for its bonus?</p>{yesNo('Use it', 'Skip')}</>; break;
    case 'locoE': title = 'Locoweed'; body = <><p>You may return any non-white token from your cauldron to your bag.</p>{tokensRow(cauldronTokens(entry => (entry.as?.color ?? entry.token.color) !== 'white'), 'Keep everything')}</>; break;
    case 'six': title = 'Six Draw'; body = <><p>Choose the next token to place, in any order. Effects resolve as normal.</p>{tokensRow(decision.tokens, 'Return the rest')}</>; break;
    case 'red2': title = 'Set-aside toadstool'; body = <><div className="row"><Token color="red" value={decision.token.value} size={52} /><p>Place it now as your final token, save it for a later round, or return it to your bag.</p></div>
      <div className="choice-row"><button className="primary" onClick={() => decide('place')}>Place now</button><button onClick={() => decide('save')}>Save for later</button><button onClick={() => decide('bag')}>Back to bag</button></div></>; break;
    case 'exploded': title = '💥 Your cauldron exploded'; body = <><p>Call the Flask Keeper? Your full flask returns the last boomberry and you keep brewing.</p>
      <div className="choice-row"><button className="primary" onClick={() => decide('flask')}>Use Flask Keeper</button><button onClick={() => decide('accept')}>Accept the explosion</button></div></>; break;
    case 'patient': title = 'Choose your patient'; body = <div className="choice-row">{decision.options.map(id => {
      const patient = PATIENTS.find(entry => entry.id === id)!;
      return <button key={id} className="setting" style={{ textAlign: 'left', borderRadius: 18, maxWidth: 300, alignItems: 'flex-start' }} onClick={() => decide(id)}>
        <h4>{patient.name}</h4><span className="hint">{patient.text}</span></button>;
    })}</div>; break;
    case 'fortune': ({ title, body } = fortuneBody(game, me, decision, decide)); break;
    case 'essence': {
      const patient = PATIENTS.find(entry => entry.id === me.patient);
      title = 'Distill essence';
      body = <><p>You can distill up to <b>{decision.max}</b>. You may stop lower to take a different bonus.{game.round === 9 && ' Final round: 1 VP per essence.'}</p>
        <div className="choice-row">{Array.from({ length: decision.max + 1 }, (_, level) => {
          const space = patient?.ladder[level] ?? {};
          const label = game.round === 9 ? `${level} VP` : [space.vp && `${space.vp}★`, space.rat && `🐭+${space.rat}`, space.oval && `◎${space.oval}`].filter(Boolean).join(' ') || '—';
          return <button key={level} className={level === decision.max ? 'primary' : ''} onClick={() => decide(String(level))}><b>{level}</b> <span className="small">{label}</span></button>;
        })}</div></>;
      break;
    }
    case 'gas': title = 'Greater Gas'; body = <Shop game={game} me={me} mode="single" budget={decision.budget} onBuy={payload => decide(payload ? `${payload.color}:${payload.value}` : 'skip')} />; break;
    case 'blast': title = 'Blast Warden'; body = <><p>Your cauldron exploded. Call the silver witch to still score points <b>and</b> shop — and roll the bonus die if you went furthest?</p>{yesNo('Call the witch', 'Not now')}</>; break;
    case 'green2': {
      const options: [Color, number][] = decision.value === 1 ? [['orange', 1]] : decision.value === 2 ? [['blue', 1], ['red', 1]] : [['yellow', 1], ['purple', 1]];
      title = 'Spider bonus'; body = <><p>Take a bonus token into your bag.</p><div className="choice-row">
        {options.map(([color, value]) => <button key={color} className="token-choice chip-button" onClick={() => decide(`${color}:${value}`)}><Token color={color} value={value} size={52} /><small>{tokenLabel(color, value)}</small></button>)}
        <button onClick={() => decide('skip')}>Skip</button></div></>;
      break;
    }
    case 'green4': title = 'Spiders'; body = <><p>Pay 1 <Ruby /> per spider in your final two to move your droplet forward.</p><div className="choice-row">
      {Array.from({ length: Math.min(decision.count, me.rubies) + 1 }, (_, n) => <button key={n} className={n ? 'primary' : ''} onClick={() => decide(String(n))}>{n ? `Pay ${n}` : 'Pay nothing'}</button>)}</div></>; break;
    case 'green5': title = 'Spider'; body = <><p>Set aside a token of value {decision.maxValue} or less — it becomes your first token next round.</p>
      {tokensRow(cauldronTokens(entry => (entry.as?.value ?? (entry.token.color === 'loco' ? 1 : entry.token.value)) <= decision.maxValue), 'Set nothing aside')}</>; break;
    case 'purple2': {
      const rewards = ['Keep your ghosts', 'Moth 1 · 1★ · 1 ruby', 'Spider 1 + Skull 2 · 3★ · droplet', 'Mandrake 4 · 6★ · ruby · 2 droplet'];
      title = 'Ghost trade'; body = <div className="choice-row">{Array.from({ length: Math.min(decision.count, 3) + 1 }, (_, n) =>
        <button key={n} className={n ? 'primary' : ''} onClick={() => decide(String(n))}>{n ? `Return ${n}: ` : ''}{rewards[n]}</button>)}</div>;
      break;
    }
    case 'purple4': {
      const pairs = decision.count >= 3 ? [[1, 2], [2, 4], [1, 4]] : decision.count === 2 ? [[1, 2], [2, 4]] : [[1, 2]];
      const options = me.cauldron.filter(entry => ['green', 'blue', 'red', 'yellow'].includes(entry.token.color)).flatMap(entry =>
        pairs.filter(([from]) => entry.token.value === from).map(([, to]) => ({ entry, to })));
      title = 'Ghost upgrade'; body = <><p>Upgrade one token from your cauldron. The new token goes into your bag.</p><div className="choice-row">
        {options.map(({ entry, to }) => <button key={`${entry.token.id}>${to}`} className="token-choice chip-button" onClick={() => decide(`${entry.token.id}>${to}`)}>
          <span className="row" style={{ gap: 2 }}><Token color={entry.token.color} value={entry.token.value} size={36} />→<Token color={entry.token.color} value={to} size={36} /></span></button>)}
        <button onClick={() => decide('skip')}>No upgrade</button></div></>;
      break;
    }
    case 'bonus-shop': title = 'Ghost bonus shopping'; body = <Shop game={game} me={me} mode="bonus" budget={decision.budget} onBuy={payload => decide(payload ? 'buy' : 'skip', payload)} />; break;
    case 'score': ({ title, body } = scoreBody(game, me, decide)); break;
    case 'rubies': {
      const cheap = game.me?.cheapRubies;
      const price = cheap ? 1 : 2;
      title = 'Spend rubies'; body = <><p>You have <Ruby n={me.rubies} />.</p><div className="choice-row">
        {game.round === 9 ? <button className="primary" disabled={me.rubies < 2} onClick={() => { play('coins'); decide('vp'); }}>2 rubies → 1 <Star /></button> : <>
          <button className="primary" disabled={me.flask || me.rubies < price} onClick={() => { play('flask'); decide('flask'); }}>Refill flask ({price} <Ruby />)</button>
          <button className="primary" disabled={me.rubies < price} onClick={() => decide('droplet')}>Move droplet +1 ({price} <Ruby />)</button></>}
        <button onClick={() => decide('done')}>Done</button></div></>;
      break;
    }
    case 'shop': return null;
  }
  return <section className="panel decision" aria-live="polite"><h3>{title}</h3>{body}</section>;
}

function fortuneBody(game: GameView, me: PublicPlayer, decision: Extract<Decision, { kind: 'fortune' }>, decide: (choice: string) => void) {
  const pennies = (['bronze', 'silver', 'gold'] as const).filter(tier => !me.witchUsed[tier]);
  switch (decision.card) {
    case 'choices': return { title: 'Choices, choices', body: <div className="choice-row">
      <button className="token-choice chip-button" onClick={() => decide('black:1')}><Token color="black" value={1} size={48} /><small>Moth 1</small></button>
      {(['green', 'blue', 'red', 'yellow'] as const).filter(color => color !== 'yellow' || game.round >= 2).map(color =>
        <button key={color} className="token-choice chip-button" onClick={() => decide(`${color}:2`)}><Token color={color} value={2} size={48} /><small>{COLOR_NAMES[color]} 2</small></button>)}
      <button className="primary" onClick={() => decide('rubies')}>Take 3 <Ruby /></button></div> };
    case 'sweep': return { title: 'Sweep the cellar', body: <div className="choice-row"><button className="primary" onClick={() => decide('yes')}>Remove a white 1</button><button onClick={() => decide('no')}>Keep my bag</button></div> };
    case 'market': return { title: 'Midnight market', body: <div className="choice-row"><button className="primary" onClick={() => decide('vp')}>Score 2 <Star /></button><button className="primary" onClick={() => decide('ruby')}>1 <Ruby /> + refill flask</button></div> };
    case 'witch-market': return { title: 'Witch market', body: <><p>Spend a witch penny for any token from the supply.</p>
      <div className="choice-row">{(game.me?.shop ?? []).filter(item => item.available && item.stock > 0).map(item =>
        <button key={`${item.color}${item.value}`} className="token-choice chip-button" onClick={() => decide(`${pennies[0]}:${item.color}:${item.value}`)}><Token color={item.color} value={item.value} size={44} /></button>)}
        <button onClick={() => decide('skip')}>Keep my pennies</button></div><p className="muted small">Uses your {pennies[0]} penny.</p></> };
    case 'hex-tax': return { title: 'Penny pinch', body: <div className="choice-row">
      {pennies.map(tier => <button key={tier} className="primary" onClick={() => decide(tier)}>Discard {tier} for 4 <Star /></button>)}
      <button onClick={() => decide('skip')}>Keep my pennies</button></div> };
    default: return { title: 'Fortune', body: <button onClick={() => decide('skip')}>Continue</button> };
  }
}

function scoreBody(game: GameView, me: PublicPlayer, decide: (choice: string) => void) {
  const [money, vp] = TRACK[me.finalSpace];
  const witches = game.me?.witches.filter(w => w.available && ['g-colors', 'g-rubies', 'g-cheap', 'g-dump'].includes(w.id)) ?? [];
  const colors = new Set(me.cauldron.map(entry => entry.as?.color ?? entry.token.color).filter(color => color !== 'white')).size;
  const preview: Record<string, string> = {
    'g-colors': `+${GOLD_COLORS_VP(colors)} VP for ${colors} colors`,
    'g-rubies': `take ${vp} rubies (your final space's VP) instead of the bonus ruby`,
    'g-cheap': 'Flask and droplet cost 1 ruby this round',
    'g-dump': 'Score your bag\'s 2/4/6, ghosts and locoweed',
  };
  return {
    title: me.scoreChoice === 'both' ? 'Scoring' : '💥 Exploded — choose one',
    body: <>
      {me.scoreChoice !== 'both' ? <><p>Your final space is worth <Star n={vp} /> or <Coin n={money} /> to spend.</p>
        <div className="choice-row"><button className="primary big" onClick={() => decide('vp')}>Take <Star n={vp} /></button><button className="pink big" onClick={() => decide('shop')}>Shop with <Coin n={money} /></button></div></>
        : <p>You'll score <Star n={vp} /> and shop with <Coin n={money} />.</p>}
      {witches.length > 0 && <><p className="muted small" style={{ marginTop: 10 }}>Gold witch (once per game):</p><div className="choice-row">
        {witches.map(w => <button key={w.id} onClick={() => decide(w.id)}>🪙 {WITCHES.find(entry => entry.id === w.id)!.name}: {preview[w.id]}</button>)}</div></>}
      {me.scoreChoice === 'both' && <div className="choice-row"><button className="primary" onClick={() => decide('continue')}>Continue</button></div>}
    </>,
  };
}

// ---------- shop ----------

type Pick = { color: Color; value: number };
export function OwnedTokens({ game, title = 'Tokens in bag' }: { game: GameView; title?: string }) {
  const owned = game.me?.owned ?? [];
  return <>
    <div className="row"><h3 className="grow">{title}</h3><span className="muted small">{owned.reduce((sum, entry) => sum + entry.count, 0)} tokens you own</span></div>
    <div className="bag-strip" style={{ marginTop: 8 }}>
      {owned.map(entry => <span key={`${entry.color}${entry.value}`} className="bag-item" aria-label={`${entry.count} times ${tokenLabel(entry.color, entry.value)}`}>
        <Token color={entry.color} value={entry.value} size={40} /><span className="count">{entry.count}</span></span>)}
    </div>
  </>;
}

/** Everything this round that changes shop prices or spending money. */
export function PriceMods({ game }: { game: GameView }) {
  const mods = priceModifiers(game);
  if (!mods.length) return null;
  return <ul className="price-mods" aria-label="Price modifiers">
    {mods.map(mod => <li key={mod.id}><b>{mod.label}</b><span>{mod.text}</span></li>)}
  </ul>;
}

export function PriceTag({ game, color, value, cost }: { game: GameView; color: Color; value: number; cost: number }) {
  const base = costOf(game.settings.books, color, value);
  const changed = base !== null && base !== cost;
  return <span className={`price ${changed ? 'changed' : ''}`} title={changed ? `Usually ${base}` : undefined}>
    <span className="coin" aria-hidden="true" />{changed && <s className="was">{base}</s>}{cost}
  </span>;
}

export function Shop({ game, me, mode, budget, onBuy, spectating }: {
  game: GameView; me: PublicPlayer; mode: 'turn' | 'bonus' | 'single'; budget?: number;
  onBuy: (payload: { items?: Pick[]; witch?: string; copy?: number; upgrades?: { id: number; to: number }[]; color?: Color; value?: number } | null) => void;
  spectating?: string;
}) {
  const [picks, setPicks] = useState<Pick[]>([]);
  const [witch, setWitch] = useState<string | undefined>();
  const [copy, setCopy] = useState(0);
  const [upgrades, setUpgrades] = useState<{ id: number; to: number }[]>([]);
  const items = game.me?.shop ?? [];
  const finalRound = game.round === 9;
  const canShop = mode !== 'turn' || me.scoreChoice === 'both' || me.scoreChoice === 'shop';
  const bronze = mode === 'turn' ? (game.me?.witches ?? []).filter(w => w.available && w.id.startsWith('b-')) : [];
  const base = budget ?? me.money;
  const total = useMemo(() => {
    let value = base;
    if (witch === 'b-ruby') value += 2 * me.rubies;
    if (witch === 'b-double') value *= 2;
    return canShop ? value : 0;
  }, [base, witch, me.rubies, canShop]);
  const spent = picks.reduce((sum, pick) => sum + (items.find(item => item.color === pick.color && item.value === pick.value)?.cost ?? 0), 0);
  const toggle = (pick: Pick) => {
    play('click');
    setPicks(current => {
      if (current.some(entry => entry.color === pick.color && entry.value === pick.value)) return current.filter(entry => !(entry.color === pick.color && entry.value === pick.value));
      if (mode === 'single') return [pick];
      const others = current.filter(entry => entry.color !== pick.color);
      return [...others, pick].slice(-2);
    });
  };
  const finalTwo = me.cauldron.slice(-2).map(entry => entry.token.id);
  const upgradeable = me.cauldron.filter(entry => ['green', 'blue', 'red', 'yellow'].includes(entry.token.color) && entry.token.value < 4);
  const upgradeValid = witch !== 'b-upgrade' || (upgrades.length === 1 || (upgrades.length === 2 && upgrades.every(up => finalTwo.includes(up.id))));
  const disabledBuy = spent > total || !upgradeValid || (spectating !== undefined);

  return <div className="shop">
    <div className="awning" aria-hidden="true" />
    <div className="shop-head">
      <div><h2 style={{ fontSize: 26 }}>{spectating ? `${spectating} is shopping` : finalRound ? 'Final round market' : mode === 'bonus' ? 'Ghost bonus shopping' : mode === 'single' ? 'Greater Gas' : 'Ingredient shop'}</h2>
        <p className="muted">{finalRound && mode !== 'single' ? 'Every 5 money buys 1 victory point.' : mode === 'single' ? 'Pick one token up to your budget.' : 'Buy 1 or 2 tokens of different colors. Leftover money is lost.'}</p></div>
      <div className="budget" aria-live="polite"><Coin n={finalRound && mode !== 'single' ? total : total - spent} /> {finalRound && mode !== 'single' && <span className="muted"> → <Star n={Math.floor(total / 5)} /></span>}</div>
    </div>
    {mode === 'turn' && !finalRound && canShop && !spectating && <p className="shop-reminder" role="note"><b>Remember:</b> you can buy <b>two</b> tokens on your turn, as long as they are two different colours{picks.length === 1 ? '. You have room for one more.' : '.'}</p>}
    {mode !== 'turn' && <PriceMods game={game} />}
    {!canShop && <p className="badge warn" style={{ marginBottom: 10 }}>You took victory points this round{bronze.some(w => w.id === 'b-upgrade') ? ', but you can still call the Upgrade Witch.' : '.'}</p>}
    {bronze.length > 0 && <div className="choice-row" style={{ marginTop: 0, marginBottom: 12 }}>
      <span className="muted small">Bronze witch:</span>
      {bronze.map(w => <button key={w.id} className={`small ${witch === w.id ? 'selected' : ''}`} onClick={() => { setWitch(witch === w.id ? undefined : w.id); setUpgrades([]); }}>
        🪙 {WITCHES.find(entry => entry.id === w.id)!.name}</button>)}
    </div>}
    {witch === 'b-upgrade' && <div className="setting" style={{ marginBottom: 12 }}>
      <h4>Upgrade both final tokens, or one token anywhere</h4>
      <div className="choice-row" style={{ marginTop: 0 }}>{upgradeable.map(entry => {
        const to = entry.token.value === 1 ? 2 : 4;
        const on = upgrades.some(up => up.id === entry.token.id);
        return <button key={entry.token.id} className={`token-choice chip-button ${on ? 'selected' : ''}`} onClick={() => setUpgrades(on ? upgrades.filter(up => up.id !== entry.token.id) : [...upgrades, { id: entry.token.id, to }].slice(-2))}>
          <span className="row" style={{ gap: 2 }}><Token color={entry.token.color} value={entry.token.value} size={34} />→<Token color={entry.token.color} value={to} size={34} /></span>
          {finalTwo.includes(entry.token.id) && <small>final two</small>}</button>;
      })}{!upgradeable.length && <p className="muted small">No upgradeable tokens in your cauldron.</p>}</div>
    </div>}
    {!(finalRound && mode !== 'single') && <div className="shop-grid">
      {items.filter(item => mode !== 'single' || item.cost <= (budget ?? 0)).map(item => {
        const picked = picks.some(pick => pick.color === item.color && pick.value === item.value);
        const affordable = picked || item.cost <= total - spent + (mode === 'single' ? spent : 0);
        return <button key={`${item.color}${item.value}`} className={`shop-item ${picked ? 'picked' : ''}`}
          disabled={!!spectating || !canShop || !item.available || item.stock <= 0 || (!affordable)}
          onClick={() => toggle({ color: item.color, value: item.value })} aria-pressed={picked}>
          <Token color={item.color} value={item.value} size={54} />
          <span className="small" style={{ fontWeight: 700 }}>{tokenLabel(item.color, item.value)}</span>
          <PriceTag game={game} color={item.color} value={item.value} cost={item.cost} />
          <span className="stock">{!item.available ? (item.color === 'yellow' ? 'From round 2' : 'From round 3') : item.stock <= 0 ? 'Sold out' : `${item.stock} left`}</span>
        </button>;
      })}
    </div>}
    {!spectating && <div className="choice-row" style={{ marginTop: 16 }}>
      {witch === 'b-copy' && picks.length === 2 && <span className="row small">Free copy of:
        {picks.map((pick, index) => <button key={index} className={`small ${copy === index ? 'selected' : ''}`} onClick={() => setCopy(index)}>{tokenLabel(pick.color, pick.value)}</button>)}</span>}
      <button className="pink big" disabled={disabledBuy} onClick={() => {
        play('coins');
        if (mode === 'single') onBuy(picks[0] ? { color: picks[0].color, value: picks[0].value } : null);
        else onBuy({ items: finalRound ? [] : picks, witch, copy, upgrades: witch === 'b-upgrade' ? upgrades : undefined });
      }}>{finalRound && mode !== 'single' ? `Buy ${Math.floor(total / 5)} VP` : picks.length ? `Buy for ${spent}` : witch === 'b-upgrade' ? 'Upgrade' : 'Buy nothing'}</button>
      {mode !== 'turn' && <button onClick={() => onBuy(null)}>Skip</button>}
    </div>}
  </div>;
}
