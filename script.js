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
  '.btn-row', '.service-media', '.contact-direct'
];

let io = null;

function setupReveal() {
  if (io) io.disconnect();
  io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });

  document.querySelectorAll(revealTargets.join(',')).forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
}

setupReveal();

// De werklijst kan later uit de database komen; start de reveal dan opnieuw.
document.addEventListener('content:ready', setupReveal);
