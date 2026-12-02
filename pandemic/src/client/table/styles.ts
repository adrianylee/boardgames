import { FONT_DISPLAY, FONT_TEXT } from '../fonts.ts';

// Table stylesheet, injected once by mountTable. Clinical dark: navy glass panels, cyan accents, disease colours only on data.
export const TABLE_CSS = `
.tb{--bg:#050b14;--panel:rgba(9,17,29,.86);--panel-2:rgba(14,25,41,.92);--line:rgba(120,170,220,.16);--line-2:rgba(120,170,220,.3);
  --ink:#e3edf7;--muted:#8fa3b8;--dim:#5d7085;--accent:#4fd1e8;--accent-2:#2a9fb8;--gold:#f0b429;--danger:#ff4d5a;--good:#3ddc6a;
  --blue:#3a86ff;--yellow:#ffd21f;--black:#aab2c5;--red:#ff3b3b;
  --font-display:${FONT_DISPLAY};--font-text:${FONT_TEXT};--top-h:92px;--left-w:340px;--right-w:136px;--gap:8px;--slot:30px;
  position:absolute;inset:0;overflow:hidden;color:var(--ink);background:radial-gradient(120% 90% at 50% 45%,#0c1c30 0%,#050b14 70%);
  font:14px/1.35 var(--font-text);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
.tb *,.tb *::before,.tb *::after{box-sizing:border-box}
.tb button{font:inherit;color:inherit}
.tb :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tb > .tb-globe{position:absolute;inset:0;width:100%;height:100%}
.tb-top,.tb-left .tb-sec,.tb-right,.tb-hand,.tb-tip-card,.tb-hover{background:var(--panel);border:1px solid var(--line);border-radius:12px;
  box-shadow:0 10px 30px rgba(0,0,0,.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.tb-label{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);font-weight:600;margin:0}

/* ---------- top banner ---------- */
.tb-top{position:absolute;top:var(--gap);left:var(--gap);right:var(--gap);height:var(--top-h);z-index:5;display:grid;
  grid-template-columns:minmax(180px,230px) minmax(0,1fr) auto auto;align-items:center;gap:18px;padding:8px 16px}
.tb-turn{display:flex;flex-direction:column;gap:2px;min-width:0}
.tb-turn-name{display:flex;align-items:center;gap:8px;font-size:19px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-turn-name em,.tb-player-id em{font-style:normal;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--bg);background:var(--accent);border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:2px}
.tb-dot{width:12px;height:12px;border-radius:50%;background:var(--pc);box-shadow:0 0 0 2px rgba(255,255,255,.15),0 0 10px var(--pc);flex:none}
.tb-turn-sub{display:flex;gap:8px;align-items:center;color:var(--muted);font-size:12.5px}
.tb-phase{font-size:10px;letter-spacing:.1em;text-transform:uppercase;border:1px solid var(--line-2);border-radius:999px;padding:1px 7px;color:var(--accent)}
.tb-phase.infect{color:#ff8a8a;border-color:rgba(255,90,90,.4)}
.tb-pips{display:flex;gap:5px;margin-top:3px}
.tb-pips i{width:22px;height:6px;border-radius:3px;background:rgba(255,255,255,.09)}
.tb-pips i.on{background:var(--accent);box-shadow:0 0 8px rgba(79,209,232,.6)}
.tb-turn-wait{font-size:11.5px;color:var(--gold)}
.tb-tracks{display:flex;gap:22px;justify-content:center;min-width:0}
.tb-trackbox{display:flex;flex-direction:column;gap:5px;min-width:0}
.tb-track{position:relative;display:flex;gap:4px}
.tb-slot{width:var(--slot);height:var(--slot);display:grid;place-items:center;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid var(--line);
  font-weight:700;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums;transition:background .4s,color .4s}
.tb-slot.past{background:rgba(255,80,90,.12);color:#ffb3b8}
.tb-track.rate .tb-slot.past{background:rgba(61,220,106,.1);color:#a7f0bd}
.tb-slot.hot{border-color:rgba(255,77,90,.35)}
.tb-slot.skull{background:rgba(255,40,60,.16);border-color:rgba(255,77,90,.7);color:#ffd6d9}
.tb-slot.skull svg{filter:drop-shadow(0 0 4px rgba(255,60,70,.8))}
.tb-marker{position:absolute;left:0;top:0;width:var(--slot);height:var(--slot);border-radius:9px;border:2.5px solid #ff6b75;pointer-events:none;
  box-shadow:0 0 14px rgba(255,80,90,.75),inset 0 0 10px rgba(255,80,90,.35);transition:transform 1.1s cubic-bezier(.3,1.45,.5,1)}
.tb-marker.rate{border-color:var(--good);box-shadow:0 0 14px rgba(61,220,106,.7),inset 0 0 10px rgba(61,220,106,.3)}
.tb-track.danger .tb-marker{animation:tb-throb 1.2s ease-in-out infinite}
@keyframes tb-throb{50%{box-shadow:0 0 26px rgba(255,60,70,1),inset 0 0 14px rgba(255,80,90,.6)}}
.tb-cures{display:flex;flex-direction:column;gap:5px}
.tb-cures .tb-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.tb-cure-row{display:flex;gap:8px}
.tb-cure{display:flex;flex-direction:column;align-items:center;gap:2px;width:68px}
.tb-cure small{font-size:10px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}
.tb-vial{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;transition:box-shadow .6s,transform .3s}
.tb-vial svg{width:100%;height:100%;display:block}
.tb-cure[data-state="cured"] .tb-vial{box-shadow:0 0 14px color-mix(in srgb,var(--c) 60%,transparent)}
.tb-cure[data-state="cured"] small{color:var(--ink)}
.tb-cure[data-state="eradicated"] .tb-vial{box-shadow:0 0 20px color-mix(in srgb,var(--c) 80%,transparent)}
.tb-cure[data-state="eradicated"] small{color:var(--c);font-weight:700}
.tb-tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;max-width:330px}
.tb-tool{position:relative;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:9px;border:1px solid var(--line-2);
  background:rgba(255,255,255,.04);cursor:pointer;font-size:13px;font-weight:600;white-space:nowrap}
.tb-tool:hover:not([disabled]){background:rgba(79,209,232,.12);border-color:var(--accent)}
.tb-tool[disabled]{opacity:.45;cursor:default}
.tb-tool.on{color:var(--accent)}
.tb-sound{display:inline-flex;flex-wrap:wrap;gap:8px 16px}
.tb-sound label{display:inline-flex;align-items:center;gap:8px}
.tb-sound input{width:90px;min-height:36px;accent-color:var(--accent)}
.press-count{position:absolute;right:-8px;top:-9px;min-width:23px;height:23px;display:grid;place-items:center;padding:0 3px;border-radius:999px;
  background:#d84130;color:#fff;font-size:.75rem;pointer-events:none;animation:press-fade 2s both}
@keyframes press-fade{0%,75%{opacity:1}100%{opacity:0;visibility:hidden}}

/* ---------- left rail ---------- */
.tb-left{position:absolute;top:calc(var(--top-h) + var(--gap) * 2);left:var(--gap);bottom:var(--gap);width:var(--left-w);z-index:4;display:flex;flex-direction:column;min-height:0}
.tb-rail-scroll{display:flex;flex-direction:column;gap:var(--gap);overflow-y:auto;overflow-x:hidden;min-height:0;max-height:100%;padding-right:2px;scrollbar-width:thin;scrollbar-color:var(--line-2) transparent}
.tb-sec{padding:6px 10px 10px;flex:none}
.tb-sec.closed{padding-bottom:6px}
.tb-sec h2{display:flex;align-items:center;gap:8px;margin:0;font-size:12px}
.tb-sec-toggle{flex:1;display:flex;align-items:center;gap:8px;background:none;border:0;padding:4px 0;cursor:pointer;text-align:left;
  font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:var(--muted)}
.tb-sec-toggle:hover{color:var(--ink)}
.chev{width:8px;height:8px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg) translate(-2px,-2px);transition:transform .2s}
[aria-expanded="false"] > .chev{transform:rotate(-45deg)}
.tb-count{font-size:11px;color:var(--muted);background:rgba(255,255,255,.06);border-radius:999px;padding:1px 7px;font-weight:600}
.tb-left-count{font-size:12px;color:var(--muted)}
.tb-left-count b{color:var(--accent);font-size:16px}
.tb-players{list-style:none;margin:4px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.tb-player{border:1px solid var(--line);border-left:4px solid var(--pc);border-radius:9px;padding:6px 8px;background:rgba(255,255,255,.02);cursor:default}
.tb-player.turn{background:color-mix(in srgb,var(--pc) 10%,transparent);border-color:color-mix(in srgb,var(--pc) 45%,transparent)}
.tb-player:hover,.tb-player:focus-visible{background:rgba(255,255,255,.05)}
.tb-player-head{display:flex;align-items:center;gap:8px}
.tb-role-badge{width:32px;height:32px;border-radius:8px;display:grid;place-items:center;background:color-mix(in srgb,var(--pc) 22%,#0b1522);border:1px solid color-mix(in srgb,var(--pc) 55%,transparent);flex:none}
.tb-player-id{display:flex;flex-direction:column;min-width:0;flex:1}
.tb-player-id b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-player-id small{color:var(--muted);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-player-meta{display:flex;align-items:center;gap:6px;flex:none}
.tb-tag{font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;font-weight:700;border-radius:4px;padding:2px 5px}
.tb-tag.turn{background:var(--pc);color:#081018}
.tb-tag.wait{background:var(--gold);color:#201400}
.tb-handcount{min-width:24px;height:22px;display:grid;place-items:center;border-radius:6px;background:rgba(255,255,255,.07);font-weight:700;font-size:12px;font-variant-numeric:tabular-nums}
.tb-handcount.over{background:var(--danger);color:#fff}
.tb-online{width:9px;height:9px;border-radius:50%;background:var(--dim)}
.tb-online.on{background:var(--good);box-shadow:0 0 6px var(--good)}
.tb-chips{display:flex;flex-wrap:wrap;gap:3px;margin-top:5px}
.tb-chip{font-size:10.5px;line-height:1;padding:3px 5px;border-radius:4px;border:1px solid transparent;font-weight:600;white-space:nowrap;
  background:rgba(255,255,255,.08);color:var(--ink)}
.tb-chip.blue{background:color-mix(in srgb,var(--blue) 30%,#0b1522);border-color:color-mix(in srgb,var(--blue) 60%,transparent)}
.tb-chip.yellow{background:color-mix(in srgb,var(--yellow) 26%,#0b1522);border-color:color-mix(in srgb,var(--yellow) 60%,transparent)}
.tb-chip.black{background:#1d212b;border-color:#6b7385}
.tb-chip.red{background:color-mix(in srgb,var(--red) 28%,#0b1522);border-color:color-mix(in srgb,var(--red) 60%,transparent)}
.tb-chip.event,.tb-chip.stored{background:color-mix(in srgb,var(--gold) 24%,#0b1522);border-color:var(--gold);color:#ffe7a8}
.tb-chip.pick{cursor:pointer;font-size:12px;padding:5px 8px}
.tb-chip.pick.on{outline:2px solid var(--accent)}

/* actions window */
.tb-actwin{position:relative;display:flex;flex-direction:column;gap:8px;margin-top:4px}
.tb-actwin.locked .tb-groups,.tb-actwin.locked .tb-end{filter:grayscale(.7) brightness(.6);pointer-events:none}
.tb-lock{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;
  background:#0b2431;border:1px solid var(--accent-2);font-size:12.5px;color:var(--accent);box-shadow:0 6px 14px rgba(0,0,0,.5)}
.tb-msg{font-size:12.5px;color:#ffd38a;background:rgba(240,180,41,.08);border:1px solid rgba(240,180,41,.3);border-radius:8px;padding:6px 9px}
.tb-gate{font-size:12.5px;color:var(--muted);border:1px dashed var(--line-2);border-radius:8px;padding:6px 9px}
.tb-groups{display:flex;flex-direction:column;gap:9px}
.tb-group h3{margin:0 0 4px;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--dim);font-weight:700;display:flex;align-items:center;gap:8px}
.tb-group h3::after{content:"";flex:1;height:1px;background:var(--line)}
.tb-group.event h3{color:#b88a1e}
.tb-row-wrap{margin-bottom:4px}
.tb-row{width:100%;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;column-gap:8px;text-align:left;padding:7px 10px;border-radius:8px;
  border:1px solid var(--line);background:rgba(255,255,255,.015);cursor:pointer;transition:background .15s,border-color .15s}
.tb-row-title{font-weight:650;font-size:13.5px}
.tb-row-sub{grid-column:1;font-size:11.5px;color:var(--dim)}
.tb-row-n{grid-row:1 / span 2;grid-column:2;align-self:center;min-width:26px;height:22px;padding:0 6px;display:grid;place-items:center;border-radius:6px;
  background:rgba(79,209,232,.16);color:var(--accent);font-weight:700;font-size:12px}
.tb-row[disabled]{cursor:not-allowed;opacity:.55}
.tb-row[disabled] .tb-row-title{color:var(--muted)}
.tb-row.legal{border-color:rgba(79,209,232,.35);background:rgba(79,209,232,.06)}
.tb-row.legal .tb-row-sub{color:var(--muted)}
.tb-row.legal:hover:not([disabled]){background:rgba(79,209,232,.14);border-color:var(--accent)}
.tb-row.open,.tb-row.armed{background:rgba(79,209,232,.18);border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.tb-row.event.legal{border-color:rgba(240,180,41,.55);background:rgba(240,180,41,.08)}
.tb-row.event.legal .tb-row-n{background:rgba(240,180,41,.2);color:var(--gold)}
.tb-row.event.open{background:rgba(240,180,41,.18);border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset}
.tb-row-body{display:flex;flex-direction:column;gap:6px;padding:8px 4px 4px 10px;border-left:2px solid var(--accent-2);margin:4px 0 2px 8px}
.tb-quick{display:flex;flex-wrap:wrap;gap:5px}
.tb-pickrow{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.tb-pickrow > span{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.1em;margin-right:4px}
.tb-pickhint{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--accent)}
.tb-pickhint .tb-btn{margin-left:auto}
.tb-beacon{width:10px;height:10px;border-radius:50%;background:var(--accent);animation:tb-beacon 1.2s ease-out infinite}
@keyframes tb-beacon{0%{box-shadow:0 0 0 0 rgba(79,209,232,.7)}100%{box-shadow:0 0 0 10px rgba(79,209,232,0)}}
.tb-pawn{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;border:1px solid var(--line-2);background:rgba(255,255,255,.04);cursor:pointer;font-size:12.5px}
.tb-pawn.on{border-color:var(--pc);background:color-mix(in srgb,var(--pc) 22%,transparent)}
.tb-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:32px;padding:5px 12px;border-radius:8px;border:1px solid var(--line-2);
  background:rgba(255,255,255,.05);cursor:pointer;font-weight:600;font-size:13px;text-align:left}
.tb-btn:hover:not([disabled]){border-color:var(--accent);background:rgba(79,209,232,.12)}
.tb-btn[disabled]{opacity:.45;cursor:not-allowed}
.tb-btn.primary{background:linear-gradient(180deg,#38c4dc,#1f93ad);border-color:#5fe0f4;color:#03161d}
.tb-btn.primary:hover:not([disabled]){background:linear-gradient(180deg,#5ad6ec,#28a8c3)}
.tb-btn.ghost{background:transparent}
.tb-btn.small{min-height:26px;padding:2px 9px;font-size:12px}
.tb-btn.opt{justify-content:flex-start;width:100%}
.tb-btn.opt.small{width:auto}
.tb-btn.gold{border-color:rgba(240,180,41,.6);color:#ffe7a8}
.tb-btn.gold:hover:not([disabled]){background:rgba(240,180,41,.16);border-color:var(--gold)}
.tb-btn small{font-weight:500;opacity:.75}
.tb-end{position:sticky;bottom:0;z-index:2;display:flex;flex-direction:column;gap:6px;padding:8px 0 6px;border-top:1px solid var(--line);background:var(--panel-2);box-shadow:0 -10px 16px -6px rgba(5,11,20,.85)}
.tb-end.confirm{border-top-color:rgba(79,209,232,.5)}
.tb-end-status{margin:0;font-weight:700;color:var(--accent);font-size:13px}
.tb-end-btns{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.tb-btn.end{min-height:36px}
.tb-btn.confirm{min-height:36px;font-weight:800;padding:5px 18px}
.tb-btn.undo{min-height:36px;min-width:0;max-width:100%;margin-right:auto;border-color:rgba(240,180,41,.65);color:#ffe7a8;background:rgba(240,180,41,.08)}
.tb-btn.undo:hover:not([disabled]){background:rgba(240,180,41,.2);border-color:var(--gold)}
.tb-btn.undo svg{flex:none}
.tb-undo-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tb-btn.big{min-height:48px;font-size:16px;padding:8px 22px;border-radius:10px}
.tb-confirm-bar{position:absolute;left:50%;bottom:calc(100% + 12px);transform:translateX(-50%);width:max-content;max-width:min(720px,calc(100vw - 24px));
  display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 16px;padding:12px 16px;border-radius:14px;
  background:var(--panel-2);border:2px solid var(--accent);box-shadow:0 0 0 4px rgba(79,209,232,.15),0 14px 40px rgba(0,0,0,.6);animation:tb-in .25s ease-out}
.tb-confirm-text{margin:0;font-size:16px;font-weight:700;color:var(--ink)}
.tb-confirm-btns{display:flex;gap:10px;min-width:0;max-width:100%}
.tb-confirm-btns .tb-btn.undo{margin-right:0;flex:0 1 auto}
.tb-confirm-btns .tb-btn.confirm{flex:none}
.tb.confirming .tb-hover{bottom:calc(var(--gap) + 270px)}
.tb.confirming .tb-skip{bottom:calc(var(--gap) + 278px)}
.tb-modal.ask{width:min(440px,100%);padding:22px 24px;gap:12px}
.tb-modal.ask p{margin:0;font-size:15px}
.tb-ask-btns{display:flex;justify-content:flex-end;gap:10px}
.tb-ask-btns .tb-btn{min-height:40px;padding:6px 18px}
.tb-none{margin:0;font-size:12px;color:var(--dim)}
.tb-prompt{border-radius:10px;padding:9px 11px;border:1px solid rgba(240,180,41,.45);background:rgba(240,180,41,.07);display:flex;flex-direction:column;gap:7px}
.tb-prompt.mine{border-color:var(--gold);box-shadow:0 0 0 1px rgba(240,180,41,.3),0 0 18px rgba(240,180,41,.15)}
.tb-prompt.choose{border-color:var(--accent);background:rgba(79,209,232,.08)}
.tb-prompt-title{font-weight:700;font-size:14px}
.tb-prompt-title small{font-weight:500;color:var(--muted)}
.tb-prompt-detail,.tb-prompt-hint{margin:0;font-size:12.5px;color:var(--muted)}
.tb-prompt-btns{display:flex;flex-wrap:wrap;gap:6px}
.tb-forecast{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px}
.tb-forecast li{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;background:rgba(255,255,255,.04);border-left:4px solid var(--muted)}
.tb-forecast li span{flex:1}
.tb-forecast li.blue{border-left-color:var(--blue)}.tb-forecast li.yellow{border-left-color:var(--yellow)}.tb-forecast li.black{border-left-color:var(--black)}.tb-forecast li.red{border-left-color:var(--red)}
.tb-mini{width:26px;height:24px;border-radius:6px;border:1px solid var(--line-2);background:rgba(255,255,255,.05);cursor:pointer;font-size:10px}

/* piles */
.tb-piles{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.tb-epi{display:flex;align-items:baseline;gap:6px;padding:7px 10px;border-radius:9px;background:linear-gradient(90deg,rgba(61,220,106,.16),rgba(61,220,106,.04));border:1px solid rgba(61,220,106,.45)}
.tb-epi-icon{font-size:10px;font-weight:800;letter-spacing:.16em;color:#0a1c10;background:var(--good);border-radius:4px;padding:2px 6px;align-self:center}
.tb-epi b{font-size:22px;color:#b6f5c8;font-variant-numeric:tabular-nums}
.tb-epi span:last-child{color:var(--muted);font-size:12.5px}
.tb-pile-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tb-pile{position:relative;display:flex;align-items:center;gap:9px;padding:7px;border-radius:9px;border:1px solid var(--line);background:rgba(255,255,255,.02);text-align:left;min-width:0}
.tb-pile.clickable{cursor:pointer}
.tb-pile.clickable:hover{border-color:var(--accent);background:rgba(79,209,232,.08)}
.tb-pile-art{position:relative;flex:none;width:64px;filter:drop-shadow(0 0 0 transparent)}
.tb-pile-art > *{position:relative;z-index:1}
.tb-pile-art::before,.tb-pile-art::after{content:"";position:absolute;inset:0;border-radius:6px;background:#1a2638;border:1px solid #33465f}
.tb-pile-art::before{transform:translate(calc(var(--depth) * 1px),calc(var(--depth) * 1px))}
.tb-pile-art::after{transform:translate(calc(var(--depth) * .5px),calc(var(--depth) * .5px))}
.tb-pile.empty .tb-pile-art::before,.tb-pile.empty .tb-pile-art::after{display:none}
.tb-pile.empty .tb-pile-art{opacity:.35}
.tb-pile-meta{display:flex;flex-direction:column;min-width:0}
.tb-pile-meta b{font-size:24px;line-height:1;font-variant-numeric:tabular-nums}
.tb-pile-meta span{font-size:11.5px;color:var(--muted)}
.tb-doom{position:absolute;top:4px;right:4px;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:rgba(255,40,60,.25);border:1px solid var(--danger);animation:tb-throb 1.2s infinite}
.tb-link{background:none;border:0;padding:2px 0;color:var(--accent);cursor:pointer;font-size:12.5px;text-align:left;text-decoration:underline;text-underline-offset:3px}
.tb-log{list-style:none;margin:4px 0 0;padding:0;max-height:190px;overflow-y:auto;font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:2px;scrollbar-width:thin}
.tb-log li{padding:2px 0;border-bottom:1px solid rgba(255,255,255,.03)}
.tb-log li.outbreak,.tb-log li.lose{color:#ff9aa1}
.tb-log li.epidemic{color:#9ff0b6}
.tb-log li.cure,.tb-log li.eradicate,.tb-log li.win{color:var(--accent)}
.tb-log li.turn{color:var(--ink);font-weight:600;margin-top:4px}

/* ---------- right rail ---------- */
.tb-right{position:absolute;top:calc(var(--top-h) + var(--gap) * 2);right:var(--gap);width:var(--right-w);z-index:4;padding:10px;max-height:calc(100% - var(--top-h) - var(--gap) * 3);overflow-y:auto}
.tb-supply{display:flex;flex-direction:column;gap:10px}
.tb-cubes{position:relative;display:grid;grid-template-columns:auto 1fr;grid-template-areas:"icon n" "bar bar" "note note";align-items:center;gap:4px 8px;
  padding:8px 9px;border-radius:10px;border:1px solid color-mix(in srgb,var(--c) 35%,transparent);background:color-mix(in srgb,var(--c) 7%,transparent)}
.tb-cube-icon{grid-area:icon}
.tb-cube-n{grid-area:n;justify-self:end;font-size:34px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.tb-cube-bar{grid-area:bar;height:5px;border-radius:3px;background:rgba(255,255,255,.07);overflow:hidden}
.tb-cube-bar i{display:block;height:100%;background:var(--c);transition:width .6s}
.tb-cubes small{grid-area:note;font-size:10.5px;color:var(--muted);letter-spacing:.04em}
.tb-cubes.warn{border-color:var(--danger);background:rgba(255,60,70,.12);animation:tb-warn 1.4s ease-in-out infinite}
.tb-cubes.warn .tb-cube-n,.tb-cubes.warn small{color:#ff9aa1}
@keyframes tb-warn{50%{box-shadow:0 0 18px rgba(255,60,70,.55)}}
.tb-cubes.dead{border-color:var(--danger);background:rgba(120,0,10,.45)}
.tb-cubes.dead small{color:#ffb3b8;font-weight:700}
.tb-cubes.eradicated{opacity:.6}

/* ---------- hand tray ---------- */
.tb-hand{position:absolute;bottom:var(--gap);left:calc(var(--left-w) + var(--gap) * 2);right:calc(var(--right-w) + var(--gap) * 2);z-index:4;padding:6px 12px 8px;
  display:flex;flex-direction:column;gap:4px;max-width:1100px;margin:0 auto}
.tb-hand-bar{display:flex;align-items:center;gap:10px;min-height:26px}
.tb-hand-toggle{display:flex;align-items:center;gap:8px;background:none;border:0;cursor:pointer;font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:var(--muted);padding:0}
.tb-hand-count{font-size:12px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}
.tb-hand-count.over{color:#fff;background:var(--danger);border-radius:5px;padding:1px 6px}
.tb-hand-hint{font-size:11.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-hand-cards{display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;padding:10px 6px 4px;scrollbar-width:thin}
.tb-card{position:relative;flex:none;padding:0;border:0;background:none;cursor:pointer;border-radius:8px;transition:transform .15s}
.tb-card:hover{transform:translateY(-4px)}
.tb-card.sel{transform:translateY(-6px)}
.tb-card.sel::after{content:"";position:absolute;inset:-4px;border-radius:10px;border:3px solid var(--pc);box-shadow:0 0 16px var(--pc);pointer-events:none}
.tb-card.event::before{content:"";position:absolute;inset:-2px;border-radius:9px;box-shadow:0 0 14px rgba(240,180,41,.55);pointer-events:none}
.tb-card-tag{position:absolute;left:50%;bottom:-2px;transform:translateX(-50%);font-size:9.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;background:var(--gold);color:#201400;border-radius:4px;padding:1px 5px}
.tb-hover{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--gap) + 182px);z-index:6;display:flex;gap:6px;align-items:center;padding:6px 10px;font-size:12.5px;pointer-events:none;white-space:nowrap}
.tb-hover b.blue{color:#8ab8ff}.tb-hover b.yellow{color:var(--yellow)}.tb-hover b.black{color:#d8deea}.tb-hover b.red{color:#ff8080}
.tb-hc{border-radius:5px;padding:1px 6px;background:rgba(255,255,255,.07);font-size:11.5px}
.tb-hc.blue{background:color-mix(in srgb,var(--blue) 35%,transparent)}.tb-hc.yellow{background:color-mix(in srgb,var(--yellow) 30%,transparent)}
.tb-hc.black{background:#272c38}.tb-hc.red{background:color-mix(in srgb,var(--red) 35%,transparent)}
.tb-hc.pawn{border-left:3px solid var(--pc)}
.tb-skip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--gap) + 190px);z-index:30;display:flex;align-items:center;gap:8px;padding:8px 16px;border-radius:999px;
  border:1px solid var(--accent);background:rgba(5,15,26,.9);color:var(--accent);font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.5)}
.tb-skip kbd{font:600 10px/1 var(--font-text);border:1px solid var(--line-2);border-radius:4px;padding:2px 4px;color:var(--muted)}
.tb-skip[hidden]{display:none}

/* ---------- tooltip, modal, toasts ---------- */
.tb-tip{position:absolute;z-index:40;width:300px;pointer-events:none}
.tb-tip[hidden]{display:none}
.tb-tip-card{padding:12px 14px;border-top:4px solid var(--pc);background:var(--panel-2)}
.tb-tip-head{display:flex;gap:10px;align-items:center}
.tb-tip-head b{display:block;font-size:16px}
.tb-tip-head small{color:var(--muted)}
.tb-tip-sum{margin:8px 0 6px;color:var(--ink);font-weight:600;font-size:13px}
.tb-tip-card ul{margin:0;padding-left:18px;color:var(--muted);font-size:12.5px;display:flex;flex-direction:column;gap:4px}
.tb-modal-host{position:absolute;inset:0;z-index:50;pointer-events:none}
.tb-modal-back{position:absolute;inset:0;background:rgba(2,6,12,.72);display:flex;align-items:center;justify-content:center;pointer-events:auto;padding:24px}
.tb-modal{width:min(980px,100%);max-height:100%;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:10px;padding:16px 18px;border-radius:14px;background:var(--panel-2);border:1px solid var(--line-2);box-shadow:0 24px 60px rgba(0,0,0,.6)}
.tb-modal header{display:flex;align-items:center;justify-content:space-between}
.tb-modal h2{margin:0;font-size:20px}
.tb-tabs{display:flex;gap:6px;flex-wrap:wrap}
.tb-tab{display:inline-flex;gap:6px;align-items:center;padding:6px 12px;border-radius:8px;border:1px solid var(--line-2);background:transparent;cursor:pointer;font-weight:600}
.tb-tab.on{background:rgba(79,209,232,.16);border-color:var(--accent);color:var(--accent)}
.tb-modal-note{margin:0;color:var(--muted);font-size:12.5px}
.tb-pile-list{list-style:none;margin:0;padding:4px;display:grid;grid-template-columns:repeat(auto-fill,minmax(116px,1fr));gap:12px;overflow-y:auto;min-height:0;flex:1}
.tb-pile-list li{display:flex;flex-direction:column;align-items:center;gap:4px}
.tb-pos{font-size:11px;font-weight:700;color:var(--muted);letter-spacing:.06em}
.tb-pile-list li.top .tb-pos{color:#03161d;background:var(--accent);border-radius:4px;padding:1px 8px}
.tb-pile-name{font-size:11.5px;color:var(--muted)}
.tb-modal.end{width:min(520px,100%);align-items:center;text-align:center;padding:28px}
.tb-modal.end h2{font-size:44px;letter-spacing:.12em;text-transform:uppercase}
.tb-modal.end.lost{border-color:rgba(255,60,70,.6);background:linear-gradient(180deg,#2a0508,#0c0306)}
.tb-modal.end.lost h2{color:#ff4d5a;text-shadow:0 0 22px rgba(255,40,60,.7)}
.tb-modal.end.won h2{color:var(--accent);text-shadow:0 0 22px rgba(79,209,232,.6)}
.tb-end-reason{font-size:16px;margin:0}
.tb-end-stats{color:var(--muted);margin:0 0 8px}
.tb-toasts{position:absolute;top:calc(var(--top-h) + var(--gap) * 2 + 4px);right:calc(var(--right-w) + var(--gap) * 2);z-index:45;display:flex;flex-direction:column;gap:6px;align-items:flex-end;pointer-events:none}
.tb-toast{padding:9px 14px;border-radius:10px;background:var(--panel-2);border:1px solid var(--line-2);font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.5);animation:tb-in .25s ease-out;transition:opacity .4s,transform .4s}
.tb-toast.nudge.me{border-color:var(--gold);color:#ffe7a8}
.tb-toast.undo{border-color:rgba(240,180,41,.65);color:#ffe7a8}
.tb-toast.out{opacity:0;transform:translateX(20px)}
@keyframes tb-in{from{opacity:0;transform:translateX(20px)}}
.tb-drawer-btns{display:none}

/* ---------- director effects ---------- */
.tb-fx{position:absolute;inset:0;z-index:20;pointer-events:none;overflow:hidden}
.fx-caption{position:absolute;top:calc(var(--top-h) + var(--gap) * 2 + 6px);left:50%;transform:translateX(-50%);z-index:5;width:max-content;max-width:min(620px,calc(100% - var(--left-w) - var(--right-w) - 60px));
  display:flex;flex-direction:column;gap:3px;padding:10px 18px 12px;border-radius:12px;background:rgba(6,14,24,.92);border:1px solid var(--line-2);text-align:center;animation:tb-drop .3s ease-out;overflow:hidden}
.fx-caption b{font-size:16px}
.fx-caption span{font-size:13.5px;color:var(--muted)}
.fx-caption.epidemic{border-color:var(--good);box-shadow:0 0 30px rgba(61,220,106,.35);max-width:min(680px,calc(100% - 40px))}
.fx-caption.epidemic b{font-size:22px;color:#9ff0b6;letter-spacing:.04em}
.fx-caption.epidemic span{color:#d9f7e2;font-size:14.5px}
.fx-caption.cure{border-color:var(--gold)}
.fx-caption.turn b{font-size:18px;color:var(--accent)}
.fx-progress{position:absolute;left:0;bottom:0;height:3px;background:var(--good);animation:fx-progress var(--fx-ms) linear both}
@keyframes fx-progress{from{width:0}to{width:100%}}
@keyframes tb-drop{from{opacity:0;transform:translate(-50%,-10px)}}
.fx-epidemic{position:absolute;inset:0}
.fx-ep-flash{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(61,220,106,.35),rgba(20,140,60,.55));animation:fx-green var(--fx-ms) ease-out both}
@keyframes fx-green{0%{opacity:0}4%{opacity:1}10%{opacity:.25}16%{opacity:.9}24%{opacity:.2}40%,90%{opacity:.18}100%{opacity:0}}
.fx-ep-word{position:absolute;font:700 clamp(26px,3.4vw,54px)/1 var(--font-display);letter-spacing:.18em;color:#7dff9f;text-shadow:0 0 18px rgba(61,220,106,.9),0 0 2px #000;
  animation:fx-word var(--fx-ms) ease-in-out both;opacity:.85}
.fx-ep-word.tl{top:calc(var(--top-h) + 30px);left:calc(var(--left-w) + 30px);transform:rotate(-8deg)}
.fx-ep-word.tr{top:calc(var(--top-h) + 30px);right:calc(var(--right-w) + 30px);transform:rotate(8deg)}
.fx-ep-word.bl{bottom:210px;left:calc(var(--left-w) + 30px);transform:rotate(6deg)}
.fx-ep-word.br{bottom:210px;right:calc(var(--right-w) + 30px);transform:rotate(-6deg)}
.fx-ep-word.tc{top:12px;left:50%;transform:translateX(-50%);font-size:clamp(20px,2.2vw,34px)}
.fx-ep-word.bc{bottom:12px;left:50%;transform:translateX(-50%);font-size:clamp(20px,2.2vw,34px)}
@keyframes fx-word{0%{opacity:0;filter:blur(6px)}8%{opacity:1;filter:blur(0)}85%{opacity:.8}100%{opacity:0}}
.fx-ep-centre{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:700 clamp(56px,9vw,150px)/1 var(--font-display);letter-spacing:.14em;color:rgba(160,255,185,.9);
  text-shadow:0 0 40px rgba(61,220,106,1),0 0 4px #0a2;animation:fx-centre var(--fx-ms) ease-out both}
@keyframes fx-centre{0%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}8%{opacity:1;transform:translate(-50%,-50%) scale(1)}30%{opacity:.85}60%,100%{opacity:0;transform:translate(-50%,-50%) scale(.96)}}
.fx-red{position:absolute;inset:0;box-shadow:inset 0 0 160px 40px rgba(255,20,40,.75);animation:fx-red var(--fx-ms) ease-in-out both}
@keyframes fx-red{0%{opacity:0}12%{opacity:1}30%{opacity:.3}45%{opacity:.9}70%{opacity:.25}100%{opacity:0}}
.fx-banner{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:2px;padding:14px 34px;border-radius:12px;
  background:rgba(40,0,6,.9);border:2px solid #ff4d5a;box-shadow:0 0 40px rgba(255,40,60,.6);animation:fx-banner var(--fx-ms) ease-out both;text-align:center}
.fx-banner small{font-size:12px;letter-spacing:.24em;text-transform:uppercase;color:#ff8a92;font-weight:800}
.fx-banner b{font-size:clamp(28px,3vw,44px);letter-spacing:.04em;color:#fff}
.fx-banner span{font-size:13.5px;color:#ffc9cd}
@keyframes fx-banner{0%{opacity:0;transform:translate(-50%,-50%) scale(.8)}10%{opacity:1;transform:translate(-50%,-50%) scale(1.04)}18%{transform:translate(-50%,-50%) scale(1)}85%{opacity:1}100%{opacity:0}}
.fx-burst{position:absolute;left:50%;top:45%;width:40px;height:40px;margin:-20px;border-radius:50%;border:6px solid var(--c);box-shadow:0 0 40px var(--c),inset 0 0 30px var(--c);animation:fx-burst 1.6s ease-out both}
.fx-burst.big{border-width:10px;animation-duration:2.4s}
.fx-burst.big.late{animation-delay:.5s}
@keyframes fx-burst{0%{transform:scale(.2);opacity:1}100%{transform:scale(18);opacity:0}}
.big.fx-burst{animation-name:fx-burst-big}
@keyframes fx-burst-big{0%{transform:scale(.2);opacity:1}100%{transform:scale(30);opacity:0}}
.fx-stamp{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);font:700 clamp(30px,4vw,64px)/1.05 var(--font-display);letter-spacing:.08em;text-transform:uppercase;text-align:center;
  color:#fff;text-shadow:0 0 24px rgba(79,209,232,.9);animation:fx-stamp var(--fx-ms) ease-out both;white-space:nowrap}
.fx-stamp.eradicate{font-size:clamp(36px,5vw,80px);text-shadow:0 0 30px #fff,0 0 60px rgba(79,209,232,1)}
@keyframes fx-stamp{0%{opacity:0;transform:translate(-50%,-50%) scale(2)}12%{opacity:1;transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.04)}}
.fx-fly{position:absolute;left:0;top:0;will-change:transform;filter:drop-shadow(0 10px 18px rgba(0,0,0,.6))}
.fx-collapse{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  background:radial-gradient(ellipse at center,rgba(60,0,6,.55),rgba(0,0,0,.95) 70%);animation:fx-collapse var(--fx-ms) ease-in both}
.fx-collapse::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,transparent 0 60px,rgba(255,20,40,.08) 60px 62px);animation:fx-crack 1.2s steps(4) infinite}
.fx-collapse-title{font:700 clamp(60px,11vw,180px)/1 var(--font-display);letter-spacing:.12em;color:#ff2a3a;text-shadow:0 0 50px rgba(255,0,30,.9);animation:fx-shake .5s linear 4}
.fx-collapse-reason{font-size:clamp(16px,1.6vw,24px);color:#ffc0c5;text-align:center;max-width:80%}
@keyframes fx-collapse{0%{opacity:0;filter:saturate(3)}10%{opacity:1}90%{opacity:1}100%{opacity:0}}
@keyframes fx-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(-6px,3px)}50%{transform:translate(5px,-4px)}75%{transform:translate(-3px,-2px)}}
@keyframes fx-crack{to{background-position:200px 0}}
.fx-victory{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);text-align:center;font-size:18px;color:var(--ink);animation:fx-stamp var(--fx-ms) ease-out both}
.fx-victory-title{font:700 clamp(60px,9vw,150px)/1 var(--font-display);letter-spacing:.14em;color:var(--accent);text-shadow:0 0 40px rgba(79,209,232,.9)}
.fx-hit{animation:fx-hit .9s ease-out 2}
@keyframes fx-hit{0%,100%{transform:none}20%{transform:translateX(-4px) scale(1.04)}40%{transform:translateX(4px)}60%{transform:translateX(-2px)}}
.fx-cure .tb-vial{animation:fx-vial 1.2s ease-out 2}
.fx-eradicate .tb-vial{animation:fx-vial-big 1.4s ease-out 2}
@keyframes fx-vial{0%{transform:scale(1)}30%{transform:scale(1.5);box-shadow:0 0 40px var(--c)}100%{transform:scale(1)}}
@keyframes fx-vial-big{0%{transform:scale(1)}30%{transform:scale(1.9) rotate(20deg);box-shadow:0 0 60px var(--c),0 0 120px var(--c)}100%{transform:scale(1)}}
.fx-ping{animation:fx-ping 1s ease-out}
@keyframes fx-ping{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--pc,#4fd1e8) 80%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
.fx-gain .tb-cube-n{animation:fx-hit .6s}
.fx-shuffle .tb-pile-art{animation:fx-shuffle .35s ease-in-out 8}
@keyframes fx-shuffle{50%{transform:translateX(5px) rotate(4deg)}}
.tb.busy .tb-hand .tb-card{cursor:default}

/* ---------- sizes ---------- */
@media (min-width:1600px){.tb{--top-h:104px;--left-w:400px;--right-w:160px;--slot:38px;font-size:15px}
  .tb-slot{font-size:15px}.tb-vial{width:68px;height:68px}.tb-cure{width:82px}.tb-cube-n{font-size:40px}.tb-turn-name{font-size:22px}
  .tb-hover{bottom:calc(var(--gap) + 210px)}.tb-skip{bottom:calc(var(--gap) + 220px)}}
@media (max-width:1360px){.tb-tools .tb-tool span{display:none}.tb-tools .tb-tool.talk .lbl,.tb-tools .tb-tool.talk span{display:inline}.tb-top{gap:12px;padding:8px 12px}.tb-tracks{gap:14px}}
@media (max-width:1180px){.tb{--slot:26px;--left-w:316px;--right-w:120px}.tb-cure{width:60px}.tb-vial{width:46px;height:46px}.tb-tools .tb-tool.talk span{display:none}}
@media (max-width:899px){
  .tb{--top-h:132px;--left-w:0px;--right-w:0px;--slot:24px}
  .tb-top{grid-template-columns:1fr auto;grid-template-rows:auto auto;height:auto;min-height:0;gap:8px}
  .tb-tracks{grid-column:1 / -1;grid-row:2;justify-content:flex-start;overflow-x:auto}
  .tb-cures{grid-column:1 / -1;grid-row:3}
  .tb-left,.tb-right{z-index:35;transition:transform .25s ease;background:var(--panel-2);border-radius:12px}
  .tb-left{width:min(360px,calc(100% - 16px));transform:translateX(calc(-100% - 20px))}
  .tb-right{width:170px;transform:translateX(calc(100% + 20px))}
  .tb[data-drawer="left"] .tb-left{transform:none}
  .tb[data-drawer="right"] .tb-right{transform:none}
  .tb-hand{left:var(--gap);right:var(--gap)}
  .tb-drawer-btns{display:flex;gap:6px;position:absolute;right:var(--gap);bottom:calc(var(--gap) + 176px);z-index:36}
  .tb-drawer-btns .tb-tool{background:var(--panel-2)}
  .tb-toasts{right:var(--gap)}
}
/* ---------- display face (Oswald): headings, numerals, caps labels ---------- */
.tb-label,.tb-turn-name,.tb-tag,.tb-phase,.tb-slot,.tb-cure small,.tb-sec h2,.tb-group h3,.tb-cube-n,.tb-epi-icon,.tb-epi b,.tb-pile-meta b,
.tb-hand-toggle,.tb-hand-count,.tb-card-tag,.tb-pos,.tb-modal h2,.tb-tip-head b,.fx-caption b,.fx-banner small,.fx-banner b,.tb-left-count b{font-family:var(--font-display)}
@media (prefers-reduced-motion:reduce){.tb-marker{transition:none}.fx-ep-flash,.fx-red{animation-duration:1ms}}
`;
