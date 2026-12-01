// Scoped styles for the globe's DOM layer. Injected once per mount.
export const GLOBE_CSS = `
.glb-host { position: relative; overflow: hidden; background: radial-gradient(ellipse at 50% 45%, #0a1c36 0%, #040a17 60%, #02050c 100%);
  color: #d6f3ff; font-family: Inter, sans-serif; user-select: none; -webkit-user-select: none; }
.glb-host canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.glb-host canvas.glb-top { touch-action: none; outline: none; cursor: grab; }
.glb-host canvas.glb-top.dragging { cursor: grabbing; }
.glb-host canvas.glb-top.over-city { cursor: pointer; }
.glb-layer { position: absolute; inset: 0; pointer-events: none; }
.glb-ind { position: absolute; left: 0; top: 0; pointer-events: auto; display: flex; align-items: center; gap: 5px; padding: 4px 9px 4px 6px; border-radius: 14px;
  background: rgba(4, 16, 34, .9); border: 1px solid rgba(56, 214, 255, .5); color: #d6f3ff; font-weight: 600; font-size: 13px; line-height: 1.2; font-family: inherit;
  cursor: pointer; white-space: nowrap; }
.glb-ind:hover, .glb-ind:focus-visible { border-color: #7df9ff; background: rgba(8, 40, 64, .95); outline: none; }
.glb-ind .arr { display: inline-block; width: 0; height: 0; border-left: 7px solid #7df9ff; border-top: 5px solid transparent; border-bottom: 5px solid transparent; }
.glb-ind .dot { width: 9px; height: 9px; border-radius: 2px; background: var(--c); box-shadow: 0 0 5px var(--c); }
.glb-ind.critical { border-color: #ff6b70; box-shadow: 0 0 10px rgba(255, 80, 90, .6); }
.glb-ctl { position: absolute; display: flex; flex-direction: column; gap: 6px; pointer-events: auto; }
.glb-btn { font-weight: 600; font-size: 18px; line-height: 1; font-family: inherit; color: #d6f3ff; background: rgba(4, 16, 34, .85); border: 1px solid rgba(56, 214, 255, .4);
  border-radius: 8px; width: 38px; height: 38px; cursor: pointer; display: grid; place-items: center; padding: 0; }
.glb-btn:hover, .glb-btn:focus-visible { border-color: #7df9ff; outline: none; }
.glb-fallback { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); max-width: min(80%, 420px); padding: 14px 18px; border-radius: 8px;
  text-align: center; background: rgba(4, 16, 34, .94); border: 1px solid #ff9fa2; color: #ffe1e2; pointer-events: auto; display: none; font-size: 15px; }
.glb-fallback.show { display: block; }
`;
