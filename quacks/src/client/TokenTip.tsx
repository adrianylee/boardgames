import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Color } from '../game/data.ts';
import type { GameView } from '../game/view.ts';
import { Token } from './art/tokens.tsx';
import { Coin } from './ui.tsx';
import { describeToken } from './tokenCatalogue.ts';

/** Elements carrying this attribute ("color:value") get the explanation popup. */
export const TIP_ATTRIBUTE = 'data-tip';
const WIDTH = 288;
const GAP = 12;

interface Target { color: Color; value: number; rect: DOMRect; element: Element }

function targetOf(node: EventTarget | null): Target | null {
  const element = node instanceof Element ? node.closest(`[${TIP_ATTRIBUTE}]`) : null;
  const [color, value] = element?.getAttribute(TIP_ATTRIBUTE)?.split(':') ?? [];
  return element && color ? { color: color as Color, value: Number(value), rect: element.getBoundingClientRect(), element } : null;
}

/** One popup for the whole table. It listens for hover and keyboard focus on any `data-tip` token and never takes the pointer itself. */
export function TokenTipHost({ game }: { game: GameView }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const open = useRef(false);
  open.current = target !== null;

  useEffect(() => {
    const show = (next: Target | null, immediate: boolean) => {
      clearTimeout(timer.current);
      if (!next) { setTarget(null); return; }
      if (immediate || open.current) setTarget(next);
      else timer.current = setTimeout(() => setTarget(next), 140);
    };
    const over = (event: PointerEvent) => { if (event.pointerType !== 'touch') show(targetOf(event.target), false); };
    const out = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const next = targetOf(event.relatedTarget);
      show(next, false);
    };
    const down = (event: PointerEvent) => { if (event.pointerType === 'touch') show(targetOf(event.target), true); };
    const focus = (event: FocusEvent) => {
      const element = event.target instanceof Element && event.target.matches(':focus-visible') ? event.target : null;
      show(element ? targetOf(element.closest(`[${TIP_ATTRIBUTE}]`) ?? element.querySelector(`[${TIP_ATTRIBUTE}]`)) : null, true);
    };
    const blur = () => show(null, true);
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') show(null, true); };
    const scroll = () => show(null, true);
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('pointerdown', down);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', blur);
      document.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
    };
  }, []);

  useEffect(() => { if (target && !target.element.isConnected) setTarget(null); }, [game.version, target]);

  useLayoutEffect(() => {
    if (!target || !box.current) { setPlace(null); return; }
    const { rect } = target;
    const height = box.current.offsetHeight;
    const width = Math.min(WIDTH, window.innerWidth - 16);
    const above = rect.top - height - GAP >= 8;
    const top = above ? rect.top - height - GAP : Math.min(rect.bottom + GAP, window.innerHeight - height - 8);
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 8);
    setPlace({ left, top: Math.max(8, top) });
  }, [target]);

  if (!target) return null;
  const facts = describeToken(game, target.color, target.value);
  return <div ref={box} className="token-tip" role="tooltip" style={{ left: place?.left ?? 0, top: place?.top ?? 0, width: Math.min(WIDTH, window.innerWidth - 16), visibility: place ? 'visible' : 'hidden' }}>
    <div className="token-tip-head">
      <Token color={target.color} value={target.value} size={52} noTip />
      <div><h4>{facts.title}</h4><p className="muted small">{facts.move}</p></div>
    </div>
    {facts.rule && <p className="token-tip-rule">{facts.rule}</p>}
    <dl className="token-tip-facts">
      {facts.price && <><dt>Shop price</dt><dd><Coin n={facts.price.now} />{facts.price.reason && <span className="tip-mod"> was {facts.price.base} · {facts.price.reason}</span>}</dd></>}
      {facts.stock !== null && <><dt>In the supply</dt><dd>{facts.stock} left</dd></>}
      {facts.owned !== null && <><dt>You own</dt><dd>{facts.owned}</dd></>}
    </dl>
    {facts.source && <p className="token-tip-source">{facts.source}</p>}
  </div>;
}
