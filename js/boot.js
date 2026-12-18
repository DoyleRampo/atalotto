'use strict';
// 起動処理。
// iOS アプリ（Capacitor）では、WebView の localStorage は端末の空き容量が少ないときなどに
// 消えることがあるため、同じデータを端末側の保存領域（Preferences）にも書いておく。
// 起動時は、Preferences 側のほうが新しければ localStorage に戻してから app.js を読み込む。
// ブラウザ（Web 版）では何もせず、そのまま app.js を読み込む。
(() => {
  const KEY = 'lotoPractice.v1';
  const cap = window.Capacitor;
  const Prefs = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.Preferences;

  // app.js から呼ぶ保存用の窓口（Web 版では何もしない）
  window.AtalottoStore = {
    persist(json) {
      if (Prefs) Prefs.set({ key: KEY, value: json }).catch(() => {});
      // クラウドへのバックアップ（js/cloud.js）に変更を知らせる
      window.dispatchEvent(new Event('atalotto:saved'));
    },
    clear() {
      if (Prefs) Prefs.remove({ key: KEY }).catch(() => {});
    },
  };

  const lastSeenOf = raw => {
    try { return JSON.parse(raw).lastSeen || 0; } catch (e) { return -1; }
  };

  async function restore() {
    if (!Prefs) return;
    try {
      const { value } = await Prefs.get({ key: KEY });
      if (!value) return;
      const local = localStorage.getItem(KEY);
      if (!local || lastSeenOf(value) > lastSeenOf(local)) localStorage.setItem(KEY, value);
    } catch (e) { /* 読めなければ localStorage のデータで起動する */ }
  }

  function load(src) {
    const s = document.createElement('script');
    s.src = src;
    document.body.appendChild(s);
  }
  function startApp() {
    load('js/app.js');
    // クラウドバックアップ（Firebase）は、設定があるときだけ後から読み込む（js/firebase-config.js）
    const emulator = new URLSearchParams(location.search).get('emulator') === '1';
    if (window.ATALOTTO_FIREBASE || emulator) load('js/cloud.js');
  }

  restore().then(startApp, startApp);
})();
