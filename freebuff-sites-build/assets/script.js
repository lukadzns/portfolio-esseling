'use strict';

/* ---------- Theme ---------- */
const root = document.documentElement;
const switchBtn = document.getElementById('themeSwitch');
const saved = localStorage.getItem('portavia-theme');
if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;

switchBtn.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  localStorage.setItem('portavia-theme', next);
});

/* ---------- Nav collapse ---------- */
const nav = document.getElementById('nav');
const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 80);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

/* ---------- Accordions ---------- */
document.querySelectorAll('.accordion').forEach((group) => {
  group.querySelectorAll('.acc-head').forEach((head) => {
    head.addEventListener('click', () => {
      const item = head.closest('.acc-item');
      const isOpen = item.classList.contains('open');
      group.querySelectorAll('.acc-item').forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.acc-head').setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('open');
        head.setAttribute('aria-expanded', 'true');
      }
    });
  });
});

/* ---------- Reveal on scroll ---------- */
const revealTargets = [
  '.section-head', '.acc-item', '.contact-info', '.about-left .btn',
  '.project-plate', '.testi-card', '.testi-stat', '.faq-accordion', '.blog-card',
  '.btn-row', '.service-media', '.contact-form'
];
document.querySelectorAll(revealTargets.join(',')).forEach((el) => el.classList.add('reveal'));

const io = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('in');
    io.unobserve(entry.target);
  });
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });

document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

/* ---------- Contact form (opens the mail app) ---------- */
const form = document.getElementById('contactForm');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const get = (key) => (data.get(key) || '').toString().trim();
  const service = get('service');
  const subject = 'Bericht via portfolio' + (service ? ' — ' + service : '');
  const body = [
    'Naam: ' + get('name'),
    'Email: ' + get('email'),
    service ? 'Waarvoor: ' + service : '',
    '',
    get('message')
  ].filter(Boolean).join('\n');
  window.location.href = 'mailto:lukaesseling@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
});
