/* ============================================================
   Inhoud van de site uit de database (Supabase).
   Zonder sleutels blijft de vaste HTML staan; dan gebeurt er niets.
   ============================================================ */
(function () {
  'use strict';

  var cfg = window.SUPABASE_CONFIG;
  if (!cfg || !cfg.url || !cfg.anonKey) return;

  var BASE = cfg.url.replace(/\/+$/, '');
  var HEAD = { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey };

  function get(path) {
    return fetch(BASE + '/rest/v1/' + path, { headers: HEAD })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    Promise.all([
      get('site_text?select=key,value'),
      get('projects?select=*&published=eq.true&order=position.asc')
    ]).then(function (out) {
      var rows = out[0];
      var projects = out[1];
      var texts = {};
      (rows || []).forEach(function (row) { texts[row.key] = row.value; });

      applyTexts(texts);
      applyLinks(texts);
      if (Array.isArray(projects) && projects.length) renderProjects(projects);
      document.dispatchEvent(new CustomEvent('content:ready'));
    });
  });

  /* ---------- teksten ---------- */
  function applyTexts(texts) {
    document.querySelectorAll('[data-text]').forEach(function (el) {
      var v = texts[el.getAttribute('data-text')];
      if (v != null && v !== '') el.textContent = v;
    });

    // lijstjes in de werkgebieden (één punt per regel)
    document.querySelectorAll('[data-list]').forEach(function (ul) {
      var raw = texts[ul.getAttribute('data-list')];
      if (!raw) return;
      var items = raw.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!items.length) return;
      var mark = ul.querySelector('li svg');
      ul.innerHTML = '';
      items.forEach(function (line) {
        var li = document.createElement('li');
        if (mark) li.appendChild(mark.cloneNode(true));
        li.appendChild(document.createTextNode(line));
        ul.appendChild(li);
      });
    });
  }

  /* ---------- links ---------- */
  function applyLinks(texts) {
    var email = texts['site.email'];
    if (email) {
      document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) { a.href = 'mailto:' + email; });
      document.querySelectorAll('[data-bind="email"]').forEach(function (el) { el.textContent = email; });
    }
    var li = texts['site.linkedin'];
    if (li) {
      document.querySelectorAll('a[href*="linkedin.com"]').forEach(function (a) { a.href = li; });
    }
    var cv = texts['site.cv'];
    if (cv) {
      document.querySelectorAll('a[href$="cv.pdf"]').forEach(function (a) { a.href = cv; });
    }
  }

  /* ---------- werk ---------- */
  var ROWS = { 'row-1': 'plate-row is-1', 'row-2': 'plate-row is-2', 'row-3': 'plate-row', 'row-3-full': 'plate-row is-wide' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function imgTag(src, alt, cls) {
    var img = document.createElement('img');
    img.src = src;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    if (cls) img.className = cls;
    return img;
  }

  function renderProjects(list) {
    var wrap = document.querySelector('.project-list');
    if (!wrap) return;
    wrap.innerHTML = '';

    list.forEach(function (p, i) {
      var imgs = Array.isArray(p.images) ? p.images : [];
      var logos = Array.isArray(p.logos) ? p.logos : [];
      var take = p.layout === 'row-1' ? 1 : p.layout === 'row-2' ? 2 : 3;
      var rowImgs = imgs.slice(0, take);
      var galleryImgs = imgs.slice(take);

      var plate = document.createElement('article');
      plate.className = 'project-plate';

      var head = document.createElement('div');
      head.className = 'plate-head';

      var titleWrap = document.createElement('div');
      titleWrap.className = 'plate-title';
      var num = document.createElement('span');
      num.className = 'plate-num';
      num.textContent = pad(i + 1);
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = p.badge || 'Werk';
      var h3 = document.createElement('h3');
      h3.textContent = p.title || '';
      titleWrap.appendChild(num);
      titleWrap.appendChild(badge);
      titleWrap.appendChild(h3);

      var desc = document.createElement('p');
      desc.textContent = p.description || '';

      head.appendChild(titleWrap);
      head.appendChild(desc);
      plate.appendChild(head);

      if (rowImgs.length) {
        var row = document.createElement('div');
        row.className = ROWS[p.layout] || 'plate-row';
        rowImgs.forEach(function (im) { row.appendChild(imgTag(im.url, im.alt)); });
        plate.appendChild(row);
      }

      var hasGallery = galleryImgs.length || logos.length;
      if (hasGallery) {
        var group = document.createElement('div');
        group.className = 'project-group';
        group.appendChild(plate);

        var gal = document.createElement('div');
        gal.className = 'project-gallery' + (p.badge === 'Drukwerk' ? ' is-poster' : '');
        galleryImgs.forEach(function (im) { gal.appendChild(imgTag(im.url, im.alt, im.logo ? 'plate-logo' : '')); });

        if (logos.length) {
          var box = document.createElement('div');
          box.className = 'g-logos';
          var label = document.createElement('span');
          label.className = 'g-label';
          label.textContent = 'Logo varianten';
          var gRow = document.createElement('div');
          gRow.className = 'g-row';
          logos.forEach(function (im) { gRow.appendChild(imgTag(im.url, im.alt)); });
          box.appendChild(label);
          box.appendChild(gRow);
          gal.appendChild(box);
        }
        group.appendChild(gal);
        wrap.appendChild(group);
      } else {
        wrap.appendChild(plate);
      }
    });
  }
})();
