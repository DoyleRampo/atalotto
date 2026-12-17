'use strict';

function bindNavigationGestures(tabs, main, canGoBack, goBack) {
  const buttons = [...tabs.querySelectorAll('button')];
  const cue = document.getElementById('back-cue');
  const mobile = matchMedia('(max-width: 820px)');
  let press = null;
  let swipe = null;
  let suppressClick = false;

  function previewTab(index) {
    if (index === press.index) return;
    press.index = index;
    buttons.forEach((button, i) => button.classList.toggle('preview', i === index));
    tabs.classList.toggle('sliding', index >= 0);
    if (index >= 0) tabs.style.setProperty('--preview-index', index);
  }

  function endPress() {
    clearTimeout(press.timer);
    tabs.classList.remove('sliding');
    tabs.style.removeProperty('--preview-index');
    buttons.forEach(button => button.classList.remove('preview'));
    press = null;
  }

  function endSwipe() {
    main.classList.remove('swiping');
    main.style.removeProperty('--drag-x');
    cue.classList.remove('visible', 'ready');
    swipe = null;
  }

  function cancel() {
    if (press) {
      suppressClick = true;
      endPress();
    }
    if (swipe) endSwipe();
  }

  // Touch browsers can dispatch a click on the original button after pointerup.
  document.addEventListener('click', event => {
    if (suppressClick && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick = false;
    }
  }, true);

  document.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) {
      cancel();
      return;
    }
    suppressClick = false;
    const { target, pointerId, clientX, clientY } = event;
    if (tabs.contains(target)) {
      const button = target.closest('button');
      if (!button || !mobile.matches) return;
      button.setPointerCapture(pointerId);
      press = { pointerId, index: -1, startX: clientX, startY: clientY, sliding: false };
      press.timer = setTimeout(() => {
        press.sliding = true;
        previewTab(buttons.indexOf(button));
      }, 240);
      return;
    }
    if (!canGoBack() || !(main.contains(target) || target === document.body || target.closest('.footer'))) return;
    if (target.closest('input, textarea, select, label, .chart, [contenteditable]')) return;
    const table = target.closest('.table-wrap');
    if (table && table.scrollWidth > table.clientWidth) return;
    if (event.pointerType === 'mouse' && !mobile.matches) return;
    swipe = { pointerId, startX: clientX, startY: clientY, active: false };
  });

  function tabAt(x, y) {
    const rect = tabs.getBoundingClientRect();
    if (y < rect.top - 48 || y > rect.bottom + 24 || x < rect.left - 12 || x > rect.right + 12) return -1;
    const inset = tabs.clientLeft + parseFloat(getComputedStyle(tabs).paddingLeft);
    const position = (x - rect.left - inset) / (rect.width - 2 * inset);
    return Math.max(0, Math.min(buttons.length - 1, Math.floor(position * buttons.length)));
  }

  function backDistance() {
    return Math.min(96, innerWidth * .21);
  }

  // Stop a horizontal fling from consuming the first tap on the previous screen.
  document.body.addEventListener('touchmove', event => {
    if (swipe?.active && event.cancelable) event.preventDefault();
  }, { passive: false });

  document.addEventListener('pointermove', event => {
    const { pointerId, clientX, clientY } = event;
    if (press?.pointerId === pointerId) {
      if (!press.sliding) {
        if (Math.hypot(clientX - press.startX, clientY - press.startY) < 12) return;
        clearTimeout(press.timer);
        press.sliding = true;
      }
      previewTab(tabAt(clientX, clientY));
      return;
    }
    if (swipe?.pointerId !== pointerId) return;
    const dx = swipe.startX - clientX;
    const dy = Math.abs(swipe.startY - clientY);
    if (!swipe.active) {
      if (Math.max(Math.abs(dx), dy) < 12) return;
      if (dx < dy * 1.6) {
        endSwipe();
        return;
      }
      swipe.active = true;
      suppressClick = true;
      main.setPointerCapture(pointerId);
      main.classList.add('swiping');
      cue.style.top = Math.round(swipe.startY) + 'px';
      cue.classList.add('visible');
    }
    const progress = Math.max(0, Math.min(1, dx / backDistance()));
    main.style.setProperty('--drag-x', -progress * 40 + 'px');
    cue.classList.toggle('ready', progress === 1 && dx > dy * 1.4);
  });

  document.addEventListener('pointerup', event => {
    const { pointerId, clientX, clientY } = event;
    if (press?.pointerId === pointerId) {
      // A native tap during momentum scrolling can stop the scroll without sending a click.
      const selected = buttons[tabAt(clientX, clientY)];
      suppressClick = true;
      endPress();
      selected?.click();
    }
    if (swipe?.pointerId === pointerId) {
      const dx = swipe.startX - clientX;
      const shouldReturn = swipe.active && dx >= backDistance() && dx > Math.abs(swipe.startY - clientY) * 1.4;
      endSwipe();
      if (shouldReturn) goBack();
    }
  });

  tabs.addEventListener('contextmenu', event => event.preventDefault());
  document.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);
  mobile.addEventListener('change', cancel);
}
