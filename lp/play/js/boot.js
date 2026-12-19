'use strict';
// 起動処理。
// iOS アプリ（Capacitor）では、WebView の localStorage は端末の空き容量が少ないときなどに
// 消えることがあるため、同じデータを端末側の保存領域（Preferences）にも書いておく。
// 起動時は、Preferences 側のほうが新しければ localStorage に戻してから app.js を読み込む。
// ブラウザ（Web 版）では何もせず、そのまま app.js を読み込む。
(() => {
  const KEY = 'lotoPractice.lp.v1';
  const cap = window.Capacitor;
  const Prefs = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.Preferences;

  // app.js から呼ぶ保存用の窓口（Web 版では何もしない）
  window.AtalottoStore = {
    persist(json) {
      if (Prefs) Prefs.set({ key: KEY, value: json }).catch(() => {});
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

  function startApp() {
    const s = document.createElement('script');
    s.src = 'js/app.js';
    document.body.appendChild(s);
  }

  restore().then(startApp, startApp);
})();
