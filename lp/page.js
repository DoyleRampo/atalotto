'use strict';

const menu = document.querySelector('.menu');
const links = document.getElementById('links');
const language = document.querySelector('.lang');
const english = new URLSearchParams(location.search).get('lang') === 'en';

if (english) {
  document.documentElement.lang = 'en';
  document.querySelectorAll('[data-en]').forEach(el => el.textContent = el.dataset.en);
  language.href = location.pathname;
  language.hreflang = 'ja';
  language.setAttribute('aria-label', '日本語');
  menu.setAttribute('aria-label', 'Menu');
  document.querySelector('.scroll').setAttribute('aria-label', 'How to play');
  document.querySelector('.up').setAttribute('aria-label', 'Back to top');
}

function openMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  links.classList.toggle('open', open);
}
document.addEventListener('click', event => {
  const opening = menu.contains(event.target) && !links.classList.contains('open');
  openMenu(opening);
  if (opening && event.detail === 0) links.querySelector('a').focus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('open')) {
    openMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('header')) openMenu(false);
});

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('.choices').forEach(group => {
  const buttons = group.querySelectorAll('button');
  const image = document.getElementById(buttons[0].getAttribute('aria-controls'));
  const title = button => button.querySelector('strong').textContent;
  image.alt = title(buttons[0]);
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      buttons.forEach(item => item.setAttribute('aria-pressed', String(button === item)));
      image.src = 'media/' + button.dataset.screen + '.webp';
      image.alt = title(button);
      if (!reduced.matches) image.animate([{ opacity: .35 }, { opacity: 1 }], { duration: 270 });
    });
  });
});

// Reproducible star positions. Keep the area around the text quiet.
document.querySelectorAll('.dust').forEach((sky, section) => {
  let seed = 135 + section;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = document.createDocumentFragment();
  for (let i = 0; i < (section ? 53 : 122); i++) {
    const star = document.createElement('i');
    const x = random() * 100;
    const y = random() * 100;
    const faint = section ? x > 25 && x < 75 : x > 6 && x < 43 && y > 20 && y < 84;
    const flare = !faint && i % 8 === 0;
    if (flare) star.className = 'flare';
    star.style.left = x + '%';
    star.style.top = y + '%';
    star.style.setProperty('--size', (flare ? 7 + random() * 14 : 1 + random() * 2.5) + 'px');
    star.style.opacity = faint ? .14 : .45 + random() * .55;
    star.style.animationDelay = -random() * 8 + 's';
    stars.append(star);
  }
  sky.append(stars);
});

// よくある質問を開いたら数える（js/analytics.js）
document.querySelectorAll('#faq details').forEach((item, index) => {
  item.addEventListener('toggle', () => {
    if (!item.open || !window.AtalottoAnalytics) return;
    window.AtalottoAnalytics.track('faq_open', { target: 'q' + (index + 1), label: item.querySelector('summary').textContent.trim() });
  });
});
