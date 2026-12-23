(() => {
  'use strict';
  // The rings: pointing at a name leaves only its arch lit.
  const context = document.getElementById('context');
  context.querySelectorAll('.rings > div').forEach((row) => {
    row.addEventListener('pointerenter', () => { context.dataset.lit = row.dataset.ring; });
    row.addEventListener('pointerleave', () => { delete context.dataset.lit; });
  });

  // The five jump onto the name when you reach it.
  const group = document.querySelector('.group');
  group.classList.add('wait');
  new IntersectionObserver(([e], me) => { if (e.isIntersecting) { group.classList.replace('wait', 'here'); me.disconnect(); } }, { threshold: 0.4 }).observe(group);
  group.addEventListener('click', () => { group.classList.remove('here'); void group.getBoundingClientRect(); group.classList.add('here'); });
})();
