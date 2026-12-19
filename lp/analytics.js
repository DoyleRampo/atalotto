'use strict';
// アクセス解析（Google アナリティクス 4）。アプリ・LP・LP のデモで共通に使う。
//
// - 測定 ID は Firebase の設定（js/firebase-config.js の measurementId）を使う。
//   LP のように Firebase の設定を読み込まないページでは、<html data-ga4="G-..."> で渡す。
// - 送るのは画面の表示・ボタンの操作・遊び方の要約だけ。日記の本文・選んだ数字・氏名などは送らない。
// - 広告用の機能（Google シグナル・広告のパーソナライズ）は使わない。
// - 「設定 → 利用状況の分析」でオフにすると、何も送らない。
// - 手元（localhost）では送らない。?ga_debug=1 を付けると送り、GA4 の DebugView で確認できる。
(() => {
  const html = document.documentElement;
  const ID = html.dataset.ga4 || (window.ATALOTTO_FIREBASE && window.ATALOTTO_FIREBASE.measurementId) || '';
  const SURFACE = html.dataset.surface || 'app'; // app | demo | lp
  const OPT_KEY = 'lotoPractice.analytics';
  const CLIENT_KEY = 'lotoPractice.analyticsClient';
  const cap = window.Capacitor;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const params = new URLSearchParams(location.search);
  const debug = params.get('ga_debug') === '1';
  const local = !native && /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(location.hostname);

  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 送れないだけ */ } };
  const optedOut = () => read(OPT_KEY) === 'off';
  const active = () => !!ID && (!local || debug) && !optedOut();

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  let loaded = false;
  function load() {
    if (loaded || !active()) return;
    loaded = true;
    window['ga-disable-' + ID] = false;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);

    gtag('js', new Date());
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    gtag('set', { allow_google_signals: false, allow_ad_personalization_signals: false });
    const config = {
      send_page_view: SURFACE === 'lp', // LP はページの表示をそのまま数える。アプリとデモは画面ごとに送る
      app_platform: native ? 'ios' : 'web',
      surface: SURFACE,
    };
    if (debug) config.debug_mode = true;
    if (native) {
      // iOS アプリの中（capacitor://）では Cookie が残らないので、端末に保存した ID で同じ人として数える
      let cid = read(CLIENT_KEY);
      if (!cid) {
        cid = `${crypto.getRandomValues(new Uint32Array(1))[0]}.${Math.floor(Date.now() / 1000)}`;
        write(CLIENT_KEY, cid);
      }
      config.client_storage = 'none';
      config.client_id = cid;
    }
    gtag('config', ID, config);
    gtag('set', 'user_properties', { app_platform: native ? 'ios' : 'web', surface: SURFACE });
  }

  // 文字数の制限（GA4 はパラメータ値 100 文字まで）に合わせ、空の値は送らない
  function clean(p) {
    const out = {};
    for (const [k, v] of Object.entries(p || {})) {
      if (v === undefined || v === null || v === '') continue;
      out[k] = typeof v === 'string' ? v.slice(0, 100) : v;
    }
    return out;
  }

  function track(name, p) {
    if (!active()) return;
    load();
    gtag('event', name, clean({ surface: SURFACE, ...p }));
  }

  let lastScreen = '';
  function page(screen, title) {
    if (!active() || screen === lastScreen) return;
    lastScreen = screen;
    load();
    const base = native ? 'app://atalotto/' : location.origin + location.pathname;
    gtag('event', 'page_view', clean({
      page_title: title ? `${title} | アタロット` : document.title,
      page_location: `${base}#/${screen}`,
      screen_name: screen,
      surface: SURFACE,
    }));
  }

  function setEnabled(on) {
    write(OPT_KEY, on ? 'on' : 'off');
    if (!ID) return;
    window['ga-disable-' + ID] = !on;
    if (on) load();
  }

  // クリックをまとめて数える
  // - data-track="イベント名" を付けたリンク・ボタンは、その名前のイベントで送る（LP の「無料で遊ぶ」など）
  // - アプリの data-act のボタンは ui_click で送る（action に data-act の値）
  // 数字を 1 つずつ選ぶ操作のように回数が多すぎるものは数えない
  const SKIP = new Set(['num', 'modal-close']);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-track], [data-act]');
    if (!el) return;
    const d = el.dataset;
    const heading = el.querySelector('strong');
    const label = (d.label || (heading && heading.textContent) || el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
    const target = d.view || d.type || d.id || d.screen || d.mood || el.getAttribute('href') || undefined;
    if (d.track) {
      track(d.track, { cta_location: d.cta, target, label });
      return;
    }
    if (SKIP.has(d.act)) return;
    track('ui_click', { action: d.act, target, label, screen_name: lastScreen || undefined });
  }, true);

  // Firebase でログインしたら、その匿名 ID を GA4 のユーザー ID にする（引き継いだ端末も同じ人として数える）
  let userId = null;
  window.addEventListener('atalotto:cloud', e => {
    const uid = e.detail && e.detail.uid;
    if (!uid || uid === userId || !active()) return;
    userId = uid;
    load();
    gtag('config', ID, { user_id: uid, send_page_view: false });
  });

  window.AtalottoAnalytics = {
    track,
    page,
    setEnabled,
    enabled: () => !optedOut(),
    available: () => !!ID,
  };

  if (SURFACE === 'lp') load();
})();
