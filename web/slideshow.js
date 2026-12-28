(function () {
  const hero = document.querySelector('.hero');
  if (!hero) return;

  const slides = Array.from(hero.querySelectorAll('.slide'));
  const dotsEl = hero.querySelector('.dots');
  if (slides.length < 2 || !dotsEl) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DELAY = 5000;

  let current = 0;
  let timer = null;

  function show(index) {
    current = (index + slides.length) % slides.length;

    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === current);
      slide.classList.toggle('is-past', i < current);
      slide.setAttribute('aria-hidden', String(i !== current));
    });

    dots.forEach((dot, i) => {
      if (i === current) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  function start() {
    if (reduceMotion || timer) return;
    timer = setInterval(() => show(current + 1), DELAY);
  }

  function restart() {
    stop();
    start();
  }

  const dots = slides.map((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'dot';
    dot.setAttribute('aria-label', 'Show slide ' + (i + 1) + ' of ' + slides.length);
    dot.addEventListener('click', () => {
      show(i);
      restart();
    });
    dotsEl.append(dot);
    return dot;
  });

  hero.addEventListener('mouseenter', stop);
  hero.addEventListener('mouseleave', start);
  hero.addEventListener('focusin', stop);
  hero.addEventListener('focusout', start);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  show(0);
  start();
})();