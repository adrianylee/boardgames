import { useState } from 'react';
import { BOOK_TEXT, COLOR_NAMES, FORTUNES, PATIENTS, WITCHES, DIE, DIE_LABEL } from '../game/data.ts';
import type { Color } from '../game/data.ts';
import { Token } from './art/tokens.tsx';
import { Modal } from './ui.tsx';

const TABS = ['Basics', 'Round', 'Books', 'Witches', 'Alchemists', 'Fortunes'] as const;

export function RulesModal({ onClose, books }: { onClose: () => void; books?: [Color, string][] }) {
  const [tab, setTab] = useState<typeof TABS[number]>('Basics');
  return <Modal title="How to play" onClose={onClose} wide>
    <div className="segmented" role="tablist" style={{ marginBottom: 16 }}>
      {TABS.map(name => <button key={name} role="tab" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {tab === 'Basics' && <>
      <section><h3>The goal</h3><p>Brew for 9 rounds and finish with the most victory points. Ties go to whoever reached furthest in the final round.</p></section>
      <section><h3>Brewing</h3><ul>
        <li>Everyone draws at the same time, at their own pace. Each token moves its value forward from the previous token (the first one from your droplet, plus any rat bonus).</li>
        <li>Boomberries (white) add up. Go <b>over 7</b> and your cauldron explodes: place that token and stop.</li>
        <li>Stop any time after placing a token. Reaching the last space also stops you.</li>
        <li>Your <b>flask</b> can return the boomberry you just placed — but never one that exploded you. Refill it for 2 rubies.</li>
        <li>You can never look in your bag while you brew, so remember what you bought. When the shop opens you can review every token you own.</li>
      </ul></section>
      <section><h3>Exploding</h3><p>After exploding you choose <b>either</b> the victory points <b>or</b> the money of your final space, and you can't roll the bonus die. Rubies, spider, ghost and moth effects still happen.</p></section>
      <section><h3>Your final space</h3><p>The space right after your last token. Its large number is money to spend, the star is victory points, and a gem means a bonus ruby.</p></section>
      <section><h3>Bonus die</h3><p>The brewer(s) who reached furthest without exploding roll it. Faces: {DIE.map(face => DIE_LABEL[face]).join(' · ')}.</p></section>
      <section><h3>Rats</h3><p>At the end of each round, everyone behind the leader counts the rat tails on the scoreboard between them and the leader. Next round their first token starts that many spaces further. Rats reset every round and never help the leader.</p></section>
      <section><h3>Special rounds</h3><ul><li>Round 2: mandrakes (yellow) can be bought.</li><li>Round 3: ghosts (purple) can be bought.</li><li>Round 6: everyone adds a white 1 to their bag.</li><li>Round 9: money and rubies buy victory points (5 money or 2 rubies → 1 VP) instead of tokens.</li></ul></section>
    </>}
    {tab === 'Round' && <section><ol>
      <li><b>Fortune teller</b> — reveal a card. Purple cards happen now; blue cards last the round.</li>
      <li><b>Brew</b> — everyone draws simultaneously.</li>
      <li><b>Distill essence</b> (Alchemists) — count your colors and move your essence marker.</li>
      <li><b>Bonus die</b> — furthest non-exploded brewer(s) roll.</li>
      <li><b>Spiders, ghosts, moths</b> — in that order.</li>
      <li><b>Rubies</b> — a gem on your final space gives a ruby.</li>
      <li><b>Score</b> — victory points (and money), or one of them if you exploded.</li>
      <li><b>Shop</b> — starting with the start player and going clockwise, buy 1 or 2 tokens of different colors. Leftover money is lost.</li>
      <li><b>Spend rubies</b> — 2 rubies to refill your flask or permanently move your droplet one space.</li>
      <li><b>Rats</b> — set rat bonuses for next round. The start player passes clockwise.</li>
    </ol></section>}
    {tab === 'Books' && <section className="books-preview">
      <p className="muted">{books ? 'Books in this game:' : 'Every book, by bookmark set:'}</p>
      {(books ?? Object.entries(BOOK_TEXT).map(([key, text]) => [key.split(':')[0] as Color, `${key.includes(':') ? `Set ${key.split(':').slice(1).join(' ')} — ` : ''}${text}`] as [Color, string]))
        .map(([color, text], index) => <div className="book-line" key={index}><Token color={color} value={1} size={32} /><p><b>{COLOR_NAMES[color]}.</b> {text}</p></div>)}
    </section>}
    {tab === 'Witches' && <>
      <section><p>Three witches are dealt — one bronze, one silver, one gold. Everyone holds one penny of each metal and can call each witch once per game. Unused pennies are worth 2 VP at the end. With overflow bowls, tokens drawn after reaching the last space go into your bowl: they have no effects, whites still explode, and you score half their total value (rounded down) on top of the final space.</p></section>
      {(['bronze', 'silver', 'gold'] as const).map(tier => <section key={tier}><h3 style={{ textTransform: 'capitalize' }}>{tier}</h3><ul>
        {WITCHES.filter(witch => witch.tier === tier).map(witch => <li key={witch.id}><b>{witch.name}:</b> {witch.text}</li>)}
      </ul></section>)}
    </>}
    {tab === 'Alchemists' && <>
      <section><p>Pick one of three patients at the start. Right after brewing (before the bonus die) you distill essence: +1 per different non-white color in your cauldron, +1 if your boomberries total exactly 7, +1 for each neighbour who exploded (max +1 in a 2-player game). You may stop lower. Take the victory points or rat bonus on that space, plus your patient's oval bonus. Essence stays put until you distill again, so some patients let you spend it next round. In round 9 you score 1 VP per essence instead.</p></section>
      <section><ul>{PATIENTS.map(patient => <li key={patient.id}><b>{patient.name}:</b> {patient.text}</li>)}</ul></section>
    </>}
    {tab === 'Fortunes' && <section><ul>
      {FORTUNES.map(card => <li key={card.id}><b>{card.name}</b> <span className="badge">{card.kind === 'now' ? 'Now' : 'This round'}</span>{card.deck !== 'base' && <span className="badge pink" style={{ marginLeft: 4 }}>{card.deck}</span>} — {card.text}</li>)}
    </ul></section>}
  </Modal>;
}
