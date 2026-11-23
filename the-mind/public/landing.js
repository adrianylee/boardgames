const escape = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function mountLanding(o) {
  const url = new URL(location), room = (o.room || url.searchParams.get('room') || '').toUpperCase();
  let mode = room || url.searchParams.get('mode') === 'join' ? 'join' : 'create';
  o.root.innerHTML = `<section class="entry">
    <div class="entry-art" aria-hidden="true">${o.image}</div>
    <div class="entry-card panel">
      <h1>${escape(o.title)}</h1>
      <div class="tabs" role="tablist" aria-label="Room options"><button id="create-tab" role="tab" aria-controls="room-panel">Create room</button><button id="join-tab" role="tab" aria-controls="room-panel">Join room</button></div>
      <form id="room-panel" class="room-form" role="tabpanel">
        <label for="name">Your name</label><input id="name" autocomplete="nickname" maxlength="20" required placeholder="Your name">
        <div id="join-fields"><label for="code">Room code</label><input id="code" maxlength="4" minlength="4" pattern="[A-Za-z]{4}" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${escape(room)}" placeholder="ABCD"></div>
        <button id="room-submit" class="primary" type="submit"></button>
        <p id="entry-error" class="entry-error" role="alert"></p>
      </form>
      ${o.resume ? `<button id="resume" class="secondary">Return to room ${escape(o.resume)}</button>` : ''}
    </div>
  </section>${o.footer ? `<p class="legal">${o.footer}</p>` : ''}`;
  const q = (s) => o.root.querySelector(s);
  function choose(next) {
    mode = next;
    for (const tab of ['create', 'join']) { const b = q('#' + tab + '-tab'); b.setAttribute('aria-selected', String(mode === tab)); b.tabIndex = mode === tab ? 0 : -1; }
    q('#room-panel').setAttribute('aria-labelledby', mode + '-tab');
    q('#join-fields').hidden = mode !== 'join';
    q('#code').disabled = mode !== 'join';
    q('#code').required = mode === 'join';
    q('#room-submit').textContent = mode === 'join' ? 'Join room' : 'Create room';
    q('#entry-error').textContent = '';
    const u = new URL(location);
    u.searchParams.set('mode', mode);
    if (mode === 'create') u.searchParams.delete('room'); else if (q('#code').value) u.searchParams.set('room', q('#code').value);
    history.replaceState(null, '', u);
  }
  q('#create-tab').onclick = () => choose('create');
  q('#join-tab').onclick = () => choose('join');
  q('.tabs').onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    choose(e.key === 'Home' ? 'create' : e.key === 'End' ? 'join' : mode === 'create' ? 'join' : 'create');
    q('#' + mode + '-tab').focus();
  };
  q('#room-panel').onsubmit = async (e) => {
    e.preventDefault();
    const button = q('#room-submit');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = mode === 'join' ? 'Joining…' : 'Creating…';
    try { await (mode === 'join' ? o.onJoin() : o.onCreate()); }
    catch (error) { q('#entry-error').textContent = error.message; }
    finally { button.disabled = false; button.textContent = mode === 'join' ? 'Join room' : 'Create room'; }
  };
  if (q('#resume')) q('#resume').onclick = o.onResume;
  q('#code').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); };
  choose(mode);
}
