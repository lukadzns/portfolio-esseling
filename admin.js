/* ============================================================
   Beheer van de site. Werkt met Supabase (Auth + REST + Storage).
   De beveiliging zit in de database (RLS): zonder inloggen kan
   niemand iets lezen wat niet openbaar is, of iets wijzigen.
   ============================================================ */
'use strict';

(function () {
  const cfg = window.SUPABASE_CONFIG || {};
  const BASE = (cfg.url || '').replace(/\/+$/, '');
  const READY = !!(BASE && cfg.anonKey);
  const SESSION_KEY = 'esseling-admin-session';
  const MAX_PX = 1800;
  const MAX_LOGOS = 3;

  const $ = (id) => document.getElementById(id);

  let session = null;
  let projects = [];
  let editing = null;
  let images = [];
  let logos = [];
  let textRows = [];

  /* ---------- kleine helpers ---------- */
  function el(tag, cls) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  }

  function msg(node, text, type) {
    if (!node) return;
    node.textContent = text || '';
    node.className = 'msg' + (text ? ' show ' + (type || 'err') : '');
  }

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  /* ---------- sessie ---------- */
  function readSession() {
    if (session) return session;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      session = JSON.parse(raw);
      return session;
    } catch (e) {
      return null;
    }
  }

  function storeSession(json) {
    session = {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_at: Date.now() + (json.expires_in || 3600) * 1000,
      email: (json.user && json.user.email) || (session && session.email) || ''
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  function dropSession() {
    session = null;
    localStorage.removeItem(SESSION_KEY);
  }

  async function auth(path, body) {
    const res = await fetch(BASE + '/auth/v1/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey },
      body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const text = (json.error_description || json.msg || json.message || '').toLowerCase();
      if (text.includes('invalid') || text.includes('credentials')) throw new Error('E-mailadres of wachtwoord is niet goed.');
      if (text.includes('email not confirmed')) throw new Error('Dit account is nog niet bevestigd.');
      if (res.status === 429) throw new Error('Te veel pogingen. Wacht even en probeer het opnieuw.');
      throw new Error(json.error_description || json.msg || json.message || 'Inloggen lukt niet.');
    }
    return json;
  }

  async function withSession() {
    let s = readSession();
    if (!s) throw new Error('Je bent niet ingelogd.');
    if (!s.expires_at || s.expires_at - 60000 < Date.now()) {
      let json;
      try {
        json = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
      } catch (err) {
        dropSession();
        throw new Error('Je bent niet ingelogd.');
      }
      s = storeSession(json);
      if (!s.email) s.email = '';
    }
    return s;
  }

  /* ---------- praten met de database ---------- */
  async function api(path, opts, retried) {
    opts = opts || {};
    const s = await withSession();
    const headers = new Headers(opts.headers || {});
    headers.set('apikey', cfg.anonKey);
    headers.set('Authorization', 'Bearer ' + s.access_token);
    if (opts.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

    const res = await fetch(BASE + path, Object.assign({}, opts, { headers }));
    if (res.status === 401 && !retried) {
      const json = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
      storeSession(json);
      return api(path, opts, true);
    }
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '');
      let detail = text;
      try { detail = JSON.parse(text).message || text; } catch (e) { /* tekst laten staan */ }
      throw new Error(detail || 'De database gaf een fout (' + res.status + ').');
    }
    return res;
  }

  /* ============================================================
     Inloggen
     ============================================================ */
  const loginView = $('loginView');
  const appView = $('appView');

  function showLogin() {
    appView.hidden = true;
    loginView.hidden = false;
    const email = $('loginEmail');
    if (session && session.email && !email.value) email.value = session.email;
  }

  async function start() {
    loginView.hidden = true;
    appView.hidden = false;
    $('whoami').textContent = (readSession() || {}).email || '';
    try {
      await loadProjects();
    } catch (err) {
      if (String(err.message).includes('niet ingelogd')) return signOut();
      msg($('appMsg'), err.message, 'err');
    }
  }

  function signOut() {
    const s = readSession();
    if (s && READY) {
      fetch(BASE + '/auth/v1/logout', {
        method: 'POST',
        headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + s.access_token }
      }).catch(() => {});
    }
    dropSession();
    projects = [];
    editing = null;
    images = [];
    logos = [];
    showLogin();
  }

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!READY) {
      msg($('loginMsg'), 'De site is nog niet aan de database gekoppeld. Vul je Supabase-gegevens in.', 'err');
      return;
    }
    const btn = $('loginBtn');
    btn.disabled = true;
    msg($('loginMsg'), '');
    try {
      const json = await auth('token?grant_type=password', {
        email: $('loginEmail').value.trim(),
        password: $('loginPassword').value
      });
      storeSession(json);
      $('loginPassword').value = '';
      await start();
    } catch (err) {
      msg($('loginMsg'), err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  });

  $('logoutBtn').addEventListener('click', signOut);

  /* ============================================================
     Tabbladen
     ============================================================ */
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      $('tab-projects').hidden = tab.dataset.tab !== 'projects';
      $('tab-texts').hidden = tab.dataset.tab !== 'texts';
      if (tab.dataset.tab === 'texts' && !textRows.length) loadTexts();
    });
  });

  /* ============================================================
     Projecten: lijst
     ============================================================ */
  async function loadProjects() {
    const res = await api('/rest/v1/projects?select=*&order=position.asc');
    projects = await res.json();
    if (!Array.isArray(projects)) projects = [];
    renderList();
  }

  function renderList() {
    const box = $('projectList');
    box.innerHTML = '';
    if (!projects.length) {
      const p = el('p', 'hint');
      p.textContent = 'Nog geen projecten.';
      box.appendChild(p);
      return;
    }
    projects.forEach((p, i) => {
      const item = el('button', 'pitem');
      item.type = 'button';
      if (editing && editing.id === p.id) item.classList.add('is-active');

      const num = el('span', 'num');
      num.textContent = pad(i + 1);
      const title = el('span', 'ptitle');
      title.textContent = p.title || '(geen naam)';
      item.appendChild(num);
      item.appendChild(title);

      if (!p.published) {
        const draft = el('span', 'draft');
        draft.textContent = 'concept';
        item.appendChild(draft);
      }

      item.addEventListener('click', () => openEditor(p));
      box.appendChild(item);
    });
  }

  function openEditor(p) {
    editing = p;
    $('editorCard').hidden = false;
    $('emptyCard').hidden = true;
    $('editorTitle').textContent = p.id ? 'Project wijzigen' : 'Nieuw project';
    $('pBadge').value = p.badge || 'Branding';
    $('pLayout').value = p.layout || 'row-3';
    $('pTitle').value = p.title || '';
    $('pDesc').value = p.description || '';
    $('pPublished').checked = p.published !== false;
    $('deleteBtn').hidden = !p.id;
    $('nameSuggestions').innerHTML = '';
    images = (Array.isArray(p.images) ? p.images : []).map((im) => ({ url: im.url, alt: im.alt || '' }));
    logos = (Array.isArray(p.logos) ? p.logos : []).map((im) => ({ url: im.url, alt: im.alt || '' }));
    renderThumbs();
    msg($('appMsg'), '');
    renderList();
    if (window.innerWidth < 900) $('editorCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('newProjectBtn').addEventListener('click', () => {
    openEditor({ badge: 'Branding', layout: 'row-3', title: '', description: '', images: [], logos: [], published: true });
    $('pTitle').focus();
  });

  /* ============================================================
     Foto's: kiezen, verkleinen, uploaden
     ============================================================ */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Dit bestand is geen foto.')); };
      img.src = url;
    });
  }

  async function shrink(file, keepAlpha) {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!keepAlpha) {
      ctx.fillStyle = '#0e0e0f';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    const type = keepAlpha && /png|webp|svg/.test(file.type) ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => canvas.toBlob(r, type, 0.86));
    if (!blob) return file;
    const ext = type === 'image/png' ? 'png' : 'jpg';
    return new File([blob], 'foto.' + ext, { type });
  }

  function slug(text) {
    return String(text || 'foto')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'foto';
  }

  async function uploadFile(file, keepAlpha) {
    const small = await shrink(file, keepAlpha);
    const name = 'werk/' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '-' + slug(file.name.replace(/\.[^.]+$/, '')) + (small.name.endsWith('.png') ? '.png' : '.jpg');
    await api('/storage/v1/object/media/' + name, {
      method: 'POST',
      headers: { 'Content-Type': small.type || 'image/jpeg', 'x-upsert': 'true' },
      body: small
    });
    return {
      url: BASE + '/storage/v1/object/public/media/' + name,
      alt: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
    };
  }

  async function addFiles(files, kind) {
    const list = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const drop = kind === 'logos' ? $('logoDrop') : $('dropZone');
    const label = drop.querySelector('span');
    const before = label ? label.textContent : '';
    if (label) label.textContent = 'Bezig met uploaden…';
    try {
      for (const file of list) {
        if (kind === 'logos' && logos.length >= MAX_LOGOS) break;
        const item = await uploadFile(file, kind === 'logos');
        if (kind === 'logos') logos.push(item);
        else images.push(item);
      }
      renderThumbs();
    } catch (err) {
      msg($('appMsg'), err.message || 'Uploaden lukt niet.', 'err');
    } finally {
      if (label) label.textContent = before;
    }
  }

  function renderThumbs() {
    renderThumbRow($('images'), images, 'images');
    renderThumbRow($('logos'), logos, 'logos');
  }

  function renderThumbRow(box, list, kind) {
    box.innerHTML = '';
    list.forEach((im, i) => {
      const wrap = el('div', 'thumb');
      const img = el('img');
      img.src = im.url;
      img.alt = im.alt || '';
      wrap.appendChild(img);

      const tools = el('div', 'tools');
      const left = el('button');
      left.type = 'button';
      left.textContent = '←';
      left.title = 'Naar voren';
      left.disabled = i === 0;
      left.addEventListener('click', () => move(kind, i, i - 1));

      const right = el('button');
      right.type = 'button';
      right.textContent = '→';
      right.title = 'Naar achteren';
      right.disabled = i === list.length - 1;
      right.addEventListener('click', () => move(kind, i, i + 1));

      const del = el('button');
      del.type = 'button';
      del.textContent = '×';
      del.title = 'Weggooien';
      del.addEventListener('click', () => {
        list.splice(i, 1);
        renderThumbs();
      });

      tools.appendChild(left);
      tools.appendChild(right);
      tools.appendChild(del);
      wrap.appendChild(tools);

      const alt = el('input');
      alt.type = 'text';
      alt.value = im.alt || '';
      alt.placeholder = 'Omschrijving';
      alt.setAttribute('aria-label', 'Omschrijving van de foto');
      alt.addEventListener('input', () => { im.alt = alt.value; });
      wrap.appendChild(alt);

      box.appendChild(wrap);
    });
  }

  function move(kind, from, to) {
    const list = kind === 'logos' ? logos : images;
    if (to < 0 || to >= list.length) return;
    const item = list.splice(from, 1)[0];
    list.splice(to, 0, item);
    renderThumbs();
  }

  $('fileInput').addEventListener('change', (e) => { addFiles(e.target.files, 'images'); e.target.value = ''; });
  $('logoInput').addEventListener('change', (e) => { addFiles(e.target.files, 'logos'); e.target.value = ''; });

  [['dropZone', 'images'], ['logoDrop', 'logos']].forEach(([id, kind]) => {
    const zone = $(id);
    if (!zone) return;
    ['dragenter', 'dragover'].forEach((type) => zone.addEventListener(type, (e) => {
      e.preventDefault();
      zone.classList.add('over');
    }));
    ['dragleave', 'drop'].forEach((type) => zone.addEventListener(type, (e) => {
      e.preventDefault();
      zone.classList.remove('over');
    }));
    zone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files, kind);
    });
  });

  /* ============================================================
     Naamgenerator (ingebouwd; AI kan later)
     ============================================================ */
  const STOP = ['voor', 'met', 'van', 'een', 'het', 'de', 'en', 'in', 'op', 'over', 'waar', 'zijn', 'wordt', 'gemaakt', 'door', 'die', 'dat', 'mijn', 'logo', 'poster', 'posters', 'beelden', 'beeld', 'nieuwe', 'reclame', 'opdracht'];
  const HEADS = ['Studio', 'Atelier', 'Bureau', 'Lab', 'Club', 'Collectief', 'Werkt'];
  const FEELS = ['Nord', 'Kader', 'Vorm', 'Zwart', 'Warm', 'Stil', 'Fris', 'Kleur', 'Vast', 'Scherp'];
  const TAILS = ['form', 'ly', 'ia', 'o', 'huis'];

  function cap(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function suggestNames() {
    const desc = $('pDesc').value.trim();
    const words = desc
      .toLowerCase()
      .replace(/[^a-zà-ÿ\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && STOP.indexOf(w) === -1 && !/^\d+$/.test(w));

    const first = words[0] || 'project';
    const second = words[1] || '';
    const out = [];
    const add = (name) => {
      const clean = name.replace(/\s+/g, ' ').trim();
      if (clean && out.indexOf(clean) === -1) out.push(clean);
    };

    add(cap(first));
    add(cap(first) + ' ' + pick(HEADS));
    add(pick(FEELS) + ' ' + cap(first));
    if (second) add(cap(first) + ' ' + cap(second));
    add(cap(first.slice(0, 5)) + pick(TAILS));
    add(pick(HEADS) + ' ' + cap(first.slice(0, 4)));

    return out.slice(0, 5);
  }

  $('suggestBtn').addEventListener('click', () => {
    const box = $('nameSuggestions');
    box.innerHTML = '';
    if (!$('pDesc').value.trim()) {
      msg($('appMsg'), 'Vul eerst een korte omschrijving in, dan verzin ik namen die erbij passen.', 'err');
      return;
    }
    msg($('appMsg'), '');
    suggestNames().forEach((name) => {
      const b = el('button');
      b.type = 'button';
      b.textContent = name;
      b.addEventListener('click', () => {
        $('pTitle').value = name;
        box.innerHTML = '';
      });
      box.appendChild(b);
    });
  });

  /* ============================================================
     Project opslaan
     ============================================================ */
  $('projectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('pTitle').value.trim();
    if (!title) {
      msg($('appMsg'), 'Geef het project een naam.', 'err');
      $('pTitle').focus();
      return;
    }

    const btn = $('saveBtn');
    btn.disabled = true;
    btn.textContent = 'Bezig…';
    msg($('appMsg'), '');

    const body = {
      badge: $('pBadge').value,
      layout: $('pLayout').value,
      title,
      description: $('pDesc').value.trim(),
      images,
      logos,
      published: $('pPublished').checked
    };

    try {
      if (editing && editing.id) {
        await api('/rest/v1/projects?id=eq.' + encodeURIComponent(editing.id), {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(body)
        });
      } else {
        const top = projects.reduce((max, p) => Math.max(max, p.position || 0), 0);
        body.position = top + 10;
        const res = await api('/rest/v1/projects', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(body)
        });
        const saved = await res.json();
        if (Array.isArray(saved) && saved[0]) editing = saved[0];
      }
      await loadProjects();
      const match = projects.find((p) => editing && p.id === editing.id);
      if (match) openEditor(match);
      else if (editing) { $('editorCard').hidden = true; $('emptyCard').hidden = false; editing = null; }
      msg($('appMsg'), body.published ? 'Opgeslagen. Het staat op de site.' : 'Opgeslagen als concept. Het is nog niet te zien op de site.', 'ok');
    } catch (err) {
      msg($('appMsg'), err.message || 'Opslaan lukt niet.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Opslaan';
    }
  });

  $('deleteBtn').addEventListener('click', async () => {
    if (!editing || !editing.id) return;
    if (!window.confirm('Dit project weggooien? Dat kan niet terug.')) return;
    const btn = $('deleteBtn');
    btn.disabled = true;
    try {
      await api('/rest/v1/projects?id=eq.' + encodeURIComponent(editing.id), { method: 'DELETE' });
      editing = null;
      images = [];
      logos = [];
      $('editorCard').hidden = true;
      $('emptyCard').hidden = false;
      await loadProjects();
      msg($('appMsg'), 'Project weggegooid.', 'ok');
    } catch (err) {
      msg($('appMsg'), err.message || 'Weggooien lukt niet.', 'err');
    } finally {
      btn.disabled = false;
    }
  });

  /* ============================================================
     Teksten
     ============================================================ */
  async function loadTexts() {
    const box = $('textForm');
    box.innerHTML = '<p class="hint">Teksten laden…</p>';
    try {
      const res = await api('/rest/v1/site_text?select=*&order=sort.asc');
      textRows = await res.json();
      if (!Array.isArray(textRows)) textRows = [];
      renderTexts();
    } catch (err) {
      box.innerHTML = '';
      msg($('appMsg'), err.message || 'Teksten laden lukt niet.', 'err');
    }
  }

  function renderTexts() {
    const box = $('textForm');
    box.innerHTML = '';
    let section = '';
    let block = null;

    textRows.forEach((row) => {
      if (row.section !== section) {
        section = row.section;
        block = el('div', 'section-block');
        const h = el('h3');
        h.textContent = section || 'Algemeen';
        block.appendChild(h);
        box.appendChild(block);
      }

      const line = el('div', 'textrow');
      const lbl = el('label', 'lbl');
      lbl.textContent = row.label || row.key;
      lbl.setAttribute('for', 'tx-' + row.key);

      const field = row.multiline ? el('textarea') : el('input');
      if (!row.multiline) field.type = 'text';
      field.id = 'tx-' + row.key;
      field.value = row.value || '';
      field.addEventListener('input', () => { row.value = field.value; });

      line.appendChild(lbl);
      line.appendChild(field);
      block.appendChild(line);
    });
  }

  $('saveTextsBtn').addEventListener('click', async () => {
    const btn = $('saveTextsBtn');
    btn.disabled = true;
    btn.textContent = 'Bezig…';
    msg($('appMsg'), '');
    try {
      const body = textRows.map((r) => ({
        key: r.key,
        value: r.value || '',
        section: r.section || 'Algemeen',
        label: r.label || '',
        multiline: !!r.multiline,
        sort: r.sort || 0
      }));
      await api('/rest/v1/site_text?on_conflict=key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(body)
      });
      msg($('appMsg'), 'Teksten opgeslagen. Ververs de site om ze te zien.', 'ok');
    } catch (err) {
      msg($('appMsg'), err.message || 'Opslaan lukt niet.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Teksten opslaan';
    }
  });

  /* ============================================================
     Starten
     ============================================================ */
  if (!READY) {
    showLogin();
    msg($('loginMsg'), 'De site is nog niet aan de database gekoppeld. Vul je Supabase Project URL en anon key in supabase-config.js.', 'err');
    $('loginBtn').disabled = true;
    return;
  }

  if (readSession()) start();
  else showLogin();
})();
