// High scores for every game. Only active when site/settings.json has "highScoresEnabled": true.
// Scores are kept in this browser (localStorage). Each entry remembers its puzzle ID so the
// list can link back to that exact puzzle.
const Scores = (() => {
  const NAME_KEY = 'mgs-player-name';
  const NAME_RE = /^[A-Za-z0-9 _-]{1,20}$/;
  const MAX_STORED = 500;
  let enabled = false;

  const ready = fetch('../settings.json', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : {}))
    .then(s => { enabled = s.highScoresEnabled === true; })
    .catch(() => { enabled = false; });

  const key = game => 'mgs-scores-' + game;

  function readAll(game) {
    try {
      const a = JSON.parse(localStorage.getItem(key(game)) || '[]');
      return Array.isArray(a)
        ? a.filter(e => e && typeof e.name === 'string' && typeof e.seconds === 'number'
            && typeof e.level === 'string' && typeof e.id === 'number')
        : [];
    } catch (e) { return []; }
  }

  function writeAll(game, rows) {
    try { localStorage.setItem(key(game), JSON.stringify(rows.slice(-MAX_STORED))); } catch (e) { /* storage blocked */ }
  }

  function fmt(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  // Best times for one game and level, fastest first
  function best(game, level) {
    return readAll(game)
      .filter(e => e.level === String(level))
      .sort((a, b) => a.seconds - b.seconds || a.date.localeCompare(b.date))
      .slice(0, 10);
  }

  function add(game, entry) {
    writeAll(game, [...readAll(game), entry]);
  }

  // Fills listEl with the best times. linkFor(entry) returns the URL that replays that puzzle.
  function renderList(listEl, game, level, linkFor) {
    listEl.replaceChildren();
    const rows = best(game, level);
    if (!rows.length) {
      const li = document.createElement('li');
      li.textContent = 'No scores yet. Solve a puzzle to be first.';
      listEl.append(li);
      return;
    }
    rows.forEach((e, i) => {
      const li = document.createElement('li');
      li.textContent = `${i + 1}. ${e.name} · ${fmt(e.seconds)} · ${e.date} `;
      const a = document.createElement('a');
      a.href = linkFor(e);
      a.textContent = `Play puzzle ${e.id}`;
      li.append(a);
      listEl.append(li);
    });
  }

  // Shows the name form in container. Calls onSaved() after a successful save.
  function promptSave(container, opts) {
    container.replaceChildren();
    container.hidden = false;
    const title = document.createElement('strong');
    title.textContent = `Solved in ${fmt(opts.seconds)}! Enter your name for the high score:`;
    const input = document.createElement('input');
    input.maxLength = 20;
    input.placeholder = 'Your name';
    input.setAttribute('aria-label', 'Your name');
    try { input.value = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* blocked */ }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'Save score';
    const msg = document.createElement('div');
    msg.className = 'save-msg';
    const row = document.createElement('div');
    row.className = 'save-row';
    row.append(input, btn);
    container.append(title, row, msg);

    function save() {
      const name = input.value.trim();
      if (!NAME_RE.test(name)) {
        msg.textContent = 'Use 1 to 20 letters, digits, spaces, _ or -';
        return;
      }
      add(opts.game, {
        name, seconds: Math.max(1, Math.round(opts.seconds)),
        level: String(opts.level), id: opts.id, date: new Date().toISOString().slice(0, 10),
      });
      try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* blocked */ }
      container.hidden = true;
      if (opts.onSaved) opts.onSaved();
    }
    btn.addEventListener('click', save);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    input.focus();
  }

  return { ready, enabled: () => enabled, fmt, renderList, promptSave };
})();
