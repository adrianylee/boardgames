import type { MountTable } from './table.ts';

export const mountTable: MountTable = (host, deps) => {
  const draw = (): void => {
    const s = deps.getState();
    host.innerHTML = `<div class="table-stub"><p class="eyebrow">Table placeholder</p><h2>The table mounts here</h2>
      <p>${s.players.map((p) => `${p.name} (${p.role ?? '?'})`).join(', ')}</p>
      <p>${s.opts.difficulty} difficulty. The real table fills this whole area.</p></div>`;
  };
  draw();
  const off = deps.onState(draw);
  return { destroy: () => { off(); host.innerHTML = ''; } };
};
