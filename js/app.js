'use strict';
(() => {
  // =====================================================================
  // 定数
  // =====================================================================
  const STORAGE_KEY = 'lotoPractice.v1';
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const LOGIN_BONUS = 5000;
  const STREAK_BONUS = 20000;
  const STREAK_DAYS = 7;
  const COOLDOWN = HOUR;
  const MAX_LINES = 10;
  const PASS_PRICE = 300000;
  const PASS_DAYS = 7;
  const PASS_DAILY_LIMIT = 24;
  const REST_AFTER = 30 * MIN;
  const LINE_LABELS = 'ABCDEFGHIJ';
  const SET_BALLS = 'ABCDEFGHIJ';

  const LOTTOS = {
    loto7: {
      id: 'loto7', name: 'ロト7', max: 37, pick: 7, bonus: 2, price: 300, color: '#db3b57', schedule: '毎週金曜',
      ranks: [
        { rank: 1, main: 7, bonus: 0, prize: 600000000, cond: '本数字7個すべて一致' },
        { rank: 2, main: 6, bonus: 1, prize: 7300000, cond: '本数字6個＋ボーナス数字1個一致' },
        { rank: 3, main: 6, bonus: 0, prize: 730000, cond: '本数字6個一致' },
        { rank: 4, main: 5, bonus: 0, prize: 9100, cond: '本数字5個一致' },
        { rank: 5, main: 4, bonus: 0, prize: 1400, cond: '本数字4個一致' },
        { rank: 6, main: 3, bonus: 1, prize: 1100, cond: '本数字3個＋ボーナス数字1個以上一致' },
      ],
    },
    loto6: {
      id: 'loto6', name: 'ロト6', max: 43, pick: 6, bonus: 1, price: 200, color: '#2469e8', schedule: '毎週月・木曜',
      ranks: [
        { rank: 1, main: 6, bonus: 0, prize: 200000000, cond: '本数字6個すべて一致' },
        { rank: 2, main: 5, bonus: 1, prize: 10000000, cond: '本数字5個＋ボーナス数字1個一致' },
        { rank: 3, main: 5, bonus: 0, prize: 300000, cond: '本数字5個一致' },
        { rank: 4, main: 4, bonus: 0, prize: 6800, cond: '本数字4個一致' },
        { rank: 5, main: 3, bonus: 0, prize: 1000, cond: '本数字3個一致' },
      ],
    },
    mini: {
      id: 'mini', name: 'ミニロト', max: 31, pick: 5, bonus: 1, price: 200, color: '#008b67', schedule: '毎週火曜',
      ranks: [
        { rank: 1, main: 5, bonus: 0, prize: 10000000, cond: '本数字5個すべて一致' },
        { rank: 2, main: 4, bonus: 1, prize: 150000, cond: '本数字4個＋ボーナス数字1個一致' },
        { rank: 3, main: 4, bonus: 0, prize: 10000, cond: '本数字4個一致' },
        { rank: 4, main: 3, bonus: 0, prize: 1000, cond: '本数字3個一致' },
      ],
    },
  };
  const TYPE_ORDER = ['loto7', 'loto6', 'mini'];

  // 確率と期待値を組合せで計算して各ロトに付与
  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return Math.round(r);
  }
  function rankOf(L, m, b) {
    for (const r of L.ranks) if (m === r.main && b >= r.bonus) return r;
    return null;
  }
  for (const L of Object.values(LOTTOS)) {
    const N = L.max, K = L.pick, B = L.bonus, others = N - K - B;
    L.total = comb(N, K);
    for (const r of L.ranks) r.ways = 0;
    for (let m = 0; m <= K; m++) {
      for (let b = 0; b <= Math.min(B, K - m); b++) {
        const r = rankOf(L, m, b);
        if (r) r.ways += comb(K, m) * comb(B, b) * comb(others, K - m - b);
      }
    }
    L.ev = 0;
    for (const r of L.ranks) { r.prob = r.ways / L.total; L.ev += r.prize * r.prob; }
    L.bigWinRank = L.id === 'mini' ? 3 : 4; // 高速抽選でも通常演出に戻す等級
  }

  const ACHIEVEMENTS = [
    { id: 'first_play', name: 'はじめての参加', desc: 'はじめて宝くじを買う', reward: 5000, test: s => s.stats.plays >= 1 },
    { id: 'all_types', name: '3種類すべてに参加', desc: 'ロト7・ロト6・ミニロトをすべて買う', reward: 10000, test: s => Object.keys(s.stats.typesPlayed).length >= 3 },
    { id: 'first_win', name: 'はじめての当選', desc: 'どの等級でもよいので当たる', reward: 5000, test: s => s.stats.winLines >= 1 },
    { id: 'tickets_100', name: '累計100口', desc: '累計100口購入する', reward: 20000, test: s => s.stats.tickets >= 100 },
    { id: 'tickets_1000', name: '累計1,000口', desc: '累計1,000口購入する', reward: 50000, test: s => s.stats.tickets >= 1000 },
    { id: 'login_30', name: '30日ログイン', desc: '30日ログインする（連続でなくてよい）', reward: 50000, test: s => s.loginDays >= 30 },
    { id: 'rank3', name: '3等以上に当選', desc: 'どのロトでも3等以上に当たる', reward: 100000, test: s => s.stats.bestRank > 0 && s.stats.bestRank <= 3 },
  ];

  const TITLES = [
    { min: 1e8, name: '億り人' },
    { min: 1e7, name: '大富豪' },
    { min: 1e6, name: '高額当選者' },
    { min: 1e5, name: '幸運の持ち主' },
    { min: 1e4, name: '当たり慣れ' },
    { min: 1000, name: '初当選' },
    { min: 0, name: '見習い' },
  ];

  const SKINS = [
    { id: 'ball-std', slot: 'ball', name: '標準', price: 0 },
    { id: 'ball-metal', slot: 'ball', name: '金属調', price: 50000 },
    { id: 'ball-pastel', slot: 'ball', name: 'パステル', price: 100000 },
    { id: 'ball-gem', slot: 'ball', name: '宝石', price: 500000 },
    { id: 'drum-std', slot: 'drum', name: '標準', price: 0 },
    { id: 'drum-clear', slot: 'drum', name: '透明', price: 100000 },
    { id: 'drum-wood', slot: 'drum', name: '木製', price: 300000 },
    { id: 'drum-space', slot: 'drum', name: '宇宙', price: 1000000 },
    { id: 'fx-none', slot: 'fx', name: 'なし', price: 0 },
    { id: 'fx-confetti', slot: 'fx', name: '紙吹雪', price: 200000 },
    { id: 'fx-fireworks', slot: 'fx', name: '花火', price: 5000000 },
  ];
  const SKIN_SLOTS = { ball: '玉のデザイン', drum: 'ドラムのデザイン', fx: '当選演出' };

  // =====================================================================
  // ユーティリティ
  // =====================================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  // アクセス解析（js/analytics.js）。読み込まれていなければ何もしない
  const track = (name, params) => { if (window.AtalottoAnalytics) window.AtalottoAnalytics.track(name, params); };
  const SCREEN_TITLES = {
    home: 'ホーム', play: 'ロト購入', draw: '抽選', result: '結果', shop: 'ショップ', records: '記録', history: '履歴',
    achievements: '実績', help: '遊び方', settings: '設定', diary: '日記', analysis: 'AI分析', studio: 'Studio',
  };
  const trackScreen = page => { if (window.AtalottoAnalytics) window.AtalottoAnalytics.page(page, SCREEN_TITLES[page]); };
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const fmtYen = n => `${Math.round(n).toLocaleString('ja-JP')}円`;
  const fmtSigned = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtYen(Math.abs(n));
  const signClass = n => (n > 0 ? 'plus' : n < 0 ? 'minus' : '');
  function fmtShort(n) {
    const a = Math.abs(n), s = n < 0 ? '−' : '';
    if (a >= 1e8) return `${s}${+(a / 1e8).toFixed(1)}億`;
    if (a >= 1e4) return `${s}${+(a / 1e4).toFixed(a >= 1e5 ? 0 : 1)}万`;
    return `${s}${Math.round(a).toLocaleString('ja-JP')}`;
  }
  const jstDate = ms => new Date(ms + 9 * HOUR).toISOString().slice(0, 10);
  const today = () => jstDate(Date.now());
  const fmtDateTime = ms => new Date(ms).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  function fmtDur(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d) return `${d}日${h}時間`;
    if (h) return `${h}時間${m}分`;
    return `${m}分${String(sec).padStart(2, '0')}秒`;
  }
  const pct = x => `${(x * 100).toFixed(1)}%`;
  const oneIn = p => `1 / ${(1 / p).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}`;

  // 暗号論的乱数で 0..n-1 の一様な整数
  function randInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
    return x % n;
  }
  // 玉の山から戻さずに count 個取り出す
  function takeBalls(max, count) {
    const pool = Array.from({ length: max }, (_, i) => i + 1);
    const out = [];
    for (let i = 0; i < count; i++) out.push(pool.splice(randInt(pool.length), 1)[0]);
    return out;
  }
  const sortNum = arr => [...arr].sort((a, b) => a - b);
  const quickPick = L => sortNum(takeBalls(L.max, L.pick));

  function decadeColor(n) {
    return ['#f5d142', '#5aa9f0', '#f06a6a', '#8bd46a', '#b58cf0'][Math.floor(n / 10)] || '#f5d142';
  }
  function ballHTML(n, cls = '') {
    return `<span class="ball skin-${S.skins.ball} ${cls}" style="--bc:${decadeColor(n)}" data-n="${n}">${n}</span>`;
  }

  // =====================================================================
  // 状態の保存と読み込み
  // =====================================================================
  function defaultState() {
    return {
      version: 1,
      money: 0,
      lastBonusDate: null,
      streak: 0,
      loginDays: 0,
      lastSeen: 0,
      lastPlayAt: 0,
      passUntil: 0,
      passDay: null,
      passCount: 0,
      playDay: null,
      playCount: 0,
      skins: { owned: ['ball-std', 'drum-std', 'fx-none'], ball: 'ball-std', drum: 'drum-std', fx: 'fx-none' },
      achievements: {},
      settings: { sound: true, fast: true, dailyLimit: 0 },
      stats: {
        spent: 0, realCost: 0, won: 0, tickets: 0, plays: 0, winLines: 0, bestWin: 0, bestRank: 0,
        typesPlayed: {},
        ticketsByType: { loto7: 0, loto6: 0, mini: 0 },
        ranks: { loto7: {}, loto6: {}, mini: {} },
        firstJackpot: {},
        daily: {},
      },
      plays: [],
      ledger: [],
      diary: {},
      ai: { notes: false, weekly: false, lastRun: 0, lastAttempt: 0, report: null, changed: false },
      pending: null,
    };
  }
  function merge(d, s) {
    for (const k of Object.keys(s)) {
      const dv = d[k], sv = s[k];
      if (sv && typeof sv === 'object' && !Array.isArray(sv) && dv && typeof dv === 'object' && !Array.isArray(dv)) d[k] = merge(dv, sv);
      else d[k] = sv;
    }
    return d;
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? merge(defaultState(), JSON.parse(raw)) : defaultState();
    } catch (e) {
      return defaultState();
    }
  }
  function save() {
    try {
      const json = JSON.stringify(S);
      localStorage.setItem(STORAGE_KEY, json);
      // iOS アプリでは端末側の保存領域にも書く（js/boot.js）
      if (window.AtalottoStore) window.AtalottoStore.persist(json);
      return true;
    } catch {
      toast('端末に保存できません。空き容量とブラウザーの設定をご確認ください。', 'warn');
      return false;
    }
  }
  let S = load();

  function addLedger(kind, amount, note) {
    S.money += amount;
    S.ledger.unshift({ t: Date.now(), kind, amount, balance: S.money, note });
    if (S.ledger.length > 1000) S.ledger.length = 1000;
  }
  const LEDGER_KINDS = { login: 'ログインボーナス', streak: '連続ログインボーナス', achievement: '実績報酬', purchase: '宝くじ購入', win: '当選金', pass: 'パス購入', skin: 'スキン購入' };

  function dailyStat(date) {
    if (!S.stats.daily[date]) S.stats.daily[date] = { spent: 0, won: 0 };
    return S.stats.daily[date];
  }

  // =====================================================================
  // ログインボーナス・日付の切り替え
  // =====================================================================
  let lastDayChecked = null;
  let pendingDailyBonus = null;
  function checkDaily() {
    const now = Date.now();
    const d = jstDate(now);
    lastDayChecked = d;
    const rolledBack = S.lastSeen && now < S.lastSeen - 5 * MIN;
    S.lastSeen = Math.max(S.lastSeen, now);
    if (rolledBack) {
      save();
      toast('端末の時計が過去に戻されたため、ログインボーナスは受け取れません。', 'warn');
      return;
    }
    if (S.lastBonusDate === d) { save(); return; }

    const yesterday = jstDate(now - DAY);
    S.streak = S.lastBonusDate === yesterday ? S.streak + 1 : 1;
    S.lastBonusDate = d;
    S.loginDays += 1;
    addLedger('login', LOGIN_BONUS, `${d} のログインボーナス`);
    track('login_bonus', { streak: S.streak, login_days: S.loginDays });
    const streakExtra = S.streak % STREAK_DAYS === 0 ? STREAK_BONUS : 0;
    if (streakExtra) {
      addLedger('streak', STREAK_BONUS, `${S.streak}日連続ログイン`);
      track('streak_bonus', { streak: S.streak });
    }
    save();
    checkAchievements();
    pendingDailyBonus = { amount: LOGIN_BONUS, extra: streakExtra, streak: S.streak };
  }

  function presentDailyBonus() {
    if (!pendingDailyBonus || document.hidden || view === 'draw' || $('#modal').open || $('#welcome').open) return;
    const bonus = pendingDailyBonus;
    pendingDailyBonus = null;
    showModal(`<div class="daily-bonus-art" aria-hidden="true"><span>✦</span><span class="coin"></span><span>✦</span></div>
      <h2>今日のボーナスを GET！</h2>
      <p class="daily-bonus-amount">+ ${fmtYen(bonus.amount)}</p>
      <p>仮想円を所持金に追加しました。連続ログイン ${bonus.streak}日目</p>
      ${bonus.extra ? `<p class="notice ok">連続ログインボーナス +${fmtYen(bonus.extra)} も追加しました。</p>` : ''}
      <div class="modal-actions"><button class="btn" data-act="daily-reminders">通知を設定</button>
      <button class="btn primary" data-act="modal-close">受け取った</button></div>`);
  }

  // =====================================================================
  // 参加できるかの判定
  // =====================================================================
  const passActive = (now = Date.now()) => now < S.passUntil;
  const playsToday = () => (S.playDay === today() ? S.playCount : 0);
  const passUsedToday = () => (S.passDay === today() ? S.passCount : 0);
  const cooldownLeft = (now = Date.now()) => Math.max(0, S.lastPlayAt + COOLDOWN - now);

  function canPlay() {
    const now = Date.now();
    if (S.pending) return { ok: false, msg: '抽選中です。' };
    const lim = S.settings.dailyLimit;
    if (lim > 0 && playsToday() >= lim) return { ok: false, msg: `今日の参加回数が、設定した上限（${lim}回）に達しました。` };
    if (passActive(now)) {
      if (passUsedToday() >= PASS_DAILY_LIMIT) return { ok: false, msg: `本日のパス利用回数（${PASS_DAILY_LIMIT}回）に達しました。0:00にリセットされます。` };
      return { ok: true, pass: true, msg: `パス利用中：代金0円・待ち時間なし（本日 ${passUsedToday()}/${PASS_DAILY_LIMIT}回）` };
    }
    const cd = cooldownLeft(now);
    if (cd > 0) return { ok: false, cooldown: cd, msg: `次の参加まで あと ${fmtDur(cd)}` };
    return { ok: true, msg: '今すぐ参加できます。' };
  }
  function eligibilityHTML() {
    const e = canPlay();
    const cls = e.ok ? (e.pass ? 'pass' : 'ok') : 'warn';
    const extra = !e.ok && e.cooldown && !passActive() ? `<br><small>買い放題パスがあれば待ち時間なしで参加できます。</small>` : '';
    return `<div class="notice ${cls}">${e.msg}${extra}</div>`;
  }

  // =====================================================================
  // 購入・判定・精算
  // =====================================================================
  function judge(L, nums, main, bonus) {
    const m = nums.filter(n => main.includes(n)).length;
    const b = nums.filter(n => bonus.includes(n)).length;
    const r = rankOf(L, m, b);
    return { m, b, rank: r ? r.rank : 0, prize: r ? r.prize : 0 };
  }

  // A line keeps its selection method when other lines are added or removed.
  const selectionMethods = new WeakMap();
  function automaticLine(lotto) {
    const nums = quickPick(lotto);
    selectionMethods.set(nums, 'quick');
    return nums;
  }

  function purchase(type, lines) {
    const L = LOTTOS[type];
    const now = Date.now();
    const usePass = passActive(now);
    const cost = usePass ? 0 : lines.length * L.price;
    const order = takeBalls(L.max, L.pick + L.bonus);
    const main = order.slice(0, L.pick);
    const bonus = order.slice(L.pick);
    const results = lines.map(nums => judge(L, nums, main, bonus));
    const win = results.reduce((a, r) => a + r.prize, 0);
    const best = results.reduce((a, r) => (r.rank && (!a || r.rank < a) ? r.rank : a), 0);
    const fast = usePass && S.settings.fast;
    const countdown = fast ? 3 : 10;

    const d = today();
    if (cost > 0) addLedger('purchase', -cost, `${L.name} ${lines.length}口`);
    dailyStat(d).spent += cost;
    S.stats.spent += cost;
    S.stats.realCost += lines.length * L.price;
    S.lastPlayAt = now;
    if (S.playDay !== d) { S.playDay = d; S.playCount = 0; }
    S.playCount += 1;
    if (usePass) {
      if (S.passDay !== d) { S.passDay = d; S.passCount = 0; }
      S.passCount += 1;
    }
    S.pending = {
      id: `${now.toString(36)}${randInt(1e6).toString(36)}`,
      type, lines: lines.map(sortNum), order, main, bonus,
      methods: lines.map(line => selectionMethods.get(line) || 'manual'),
      set: SET_BALLS[randInt(SET_BALLS.length)],
      results, win, best, cost, realCost: lines.length * L.price,
      usePass, fast, bigWin: best > 0 && best <= L.bigWinRank,
      at: now, drawAt: now + countdown * 1000,
    };
    noteActivity(now);
    save();
    track('ticket_purchase', {
      lottery: type, lines: lines.length, cost, use_pass: usePass ? 1 : 0,
      quick_lines: S.pending.methods.filter(m => m !== 'manual').length,
    });
  }

  function settle() {
    const p = S.pending;
    if (!p) return null;
    const L = LOTTOS[p.type];
    const st = S.stats;
    if (p.win > 0) addLedger('win', p.win, `${L.name} 当選`);
    dailyStat(jstDate(p.at)).won += p.win;
    st.won += p.win;
    st.plays += 1;
    st.tickets += p.lines.length;
    st.ticketsByType[p.type] = (st.ticketsByType[p.type] || 0) + p.lines.length;
    st.typesPlayed[p.type] = true;
    st.bestWin = Math.max(st.bestWin, p.win);
    for (const r of p.results) {
      if (!r.rank) continue;
      st.winLines += 1;
      st.ranks[p.type][r.rank] = (st.ranks[p.type][r.rank] || 0) + 1;
      if (!st.bestRank || r.rank < st.bestRank) st.bestRank = r.rank;
      if (r.rank === 1 && st.firstJackpot[p.type] == null) st.firstJackpot[p.type] = st.ticketsByType[p.type];
    }
    cancelAnalysis();
    S.ai.changed = true;
    S.plays.unshift(p);
    if (S.plays.length > 300) S.plays.length = 300;
    S.pending = null;
    track('draw_complete', { lottery: p.type, lines: p.lines.length, best_rank: p.best || 0, prize: p.win, net: p.win - p.cost, big_win: p.bigWin ? 1 : 0 });
    checkAchievements();
    save();
    return p;
  }

  function checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (!S.achievements[a.id] && a.test(S)) {
        S.achievements[a.id] = Date.now();
        addLedger('achievement', a.reward, a.name);
        track('unlock_achievement', { achievement_id: a.id });
        toast(`実績「${a.name}」達成！ +${fmtYen(a.reward)}`, 'good');
      }
    }
    save();
  }

  const currentTitle = () => TITLES.find(t => S.stats.bestWin >= t.min).name;

  // =====================================================================
  // 遊びすぎ防止
  // =====================================================================
  let activeSince = 0, lastActivity = 0;
  function noteActivity(now) {
    if (!activeSince || now - lastActivity > 15 * MIN) activeSince = now;
    lastActivity = now;
  }
  function checkRest(now) {
    if (!activeSince || now - lastActivity > 15 * MIN) return;
    if (now - activeSince < REST_AFTER) return;
    if ($('#modal').open || view === 'draw') return;
    activeSince = now;
    const ds = S.stats.daily[today()] || { spent: 0 };
    track('rest_reminder', { plays_today: playsToday() });
    showModal(`
      <h2>少し休憩しませんか？</h2>
      <p>30分続けて遊んでいます。</p>
      <p class="muted">本日の参加 ${playsToday()}回 / 本日の購入額 ${fmtYen(ds.spent)}</p>
      <div class="modal-actions"><button class="btn primary" data-act="modal-close">続ける</button></div>
    `);
  }

  // =====================================================================
  // 効果音（Web Audio）
  // =====================================================================
  const Sound = {
    ctx: null,
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    on() { return S.settings.sound && this.ctx; },
    tone(freq, dur, type = 'sine', vol = 0.12, delay = 0) {
      if (!this.on()) return;
      const c = this.ctx, t = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    tick() { this.tone(720, 0.06, 'square', 0.04); },
    pop() { this.tone(520, 0.08, 'triangle', 0.15); this.tone(1040, 0.1, 'sine', 0.06, 0.03); },
    rumble(sec) {
      if (!this.on()) return;
      const c = this.ctx, len = Math.floor(c.sampleRate * sec);
      const buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
      const g = c.createGain(), t = c.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
      g.gain.setValueAtTime(0.12, t + sec - 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
      src.connect(f).connect(g).connect(c.destination);
      src.start(t);
    },
    fanfare(big) {
      const notes = big ? [523, 659, 784, 1047, 784, 1047, 1319] : [659, 784, 1047];
      notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.13, i * 0.13));
    },
  };

  // =====================================================================
  // トースト・モーダル
  // =====================================================================
  function toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }
  function showModal(html) {
    $('#modal-card').innerHTML = html;
    $('#modal-card h2').id = 'dialog-title';
    $('#modal').showModal();
  }
  function closeModal() {
    $('#modal').close();
    $('#modal-card').innerHTML = '';
  }

  // =====================================================================
  // 画面の切り替え
  // =====================================================================
  let view = 'home';
  let viewParam = null;
  const sel = { type: 'loto6', lines: [[]], active: 0, showErrors: false };
  const backStack = [];
  const main = $('#main');
  const tabs = $('#tabs');

  function showPage(page, param = null, scroll = 0, returning = false) {
    if (page === 'diary') diaryDate = param || today();
    view = page;
    viewParam = param;
    render();
    trackScreen(page);
    window.scrollTo({ top: scroll });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.animate([
        { opacity: .45, transform: returning ? 'translateX(24px)' : 'translateY(7px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 190, easing: 'ease-out' });
    }
  }

  function go(page, param = null) {
    if (view === 'draw' && S.pending) {
      toast('抽選中です。終わるまでお待ちください（スキップもできます）。', 'warn');
      return;
    }
    if (page === 'diary') param = param || today();
    if (page === view && param === viewParam) {
      window.scrollTo({ top: 0 });
      return;
    }
    if (page === 'home' || page === 'draw') {
      // A completed purchase returns to home, never to a live draw or submitted ticket.
      backStack.length = 0;
    } else {
      backStack.push({ page: view, param: viewParam, scroll: window.scrollY });
      if (backStack.length > 50) backStack.shift();
    }
    showPage(page, param);
  }

  function canGoBack() {
    return view !== 'home' && view !== 'draw';
  }

  function goBack() {
    if (!canGoBack() || $('#modal').open) return;
    const previous = backStack.pop() || { page: 'home' };
    showPage(previous.page, previous.param, previous.scroll, true);
  }

  const navigation = [
    ['home', 'house', 'ホーム'], ['play', 'ticket', 'ロト購入'],
    ['diary', 'book-open', '日記'], ['analysis', 'sparkles', 'AI分析'], ['records', 'chart-no-axes-column', '記録'],
  ];
  tabs.innerHTML = navigation.map(([id, glyph, label]) =>
    `<button data-act="nav" data-view="${id}" data-label="${label}">${icon(glyph)}${label}</button>`).join('');
  bindNavigationGestures(tabs, main, () => canGoBack() && !$('#modal').open, goBack);

  function render() {
    const section = { history: 'records', achievements: 'records', draw: 'play', result: 'play' }[view] || view;
    $('#back').hidden = !canGoBack();
    const tabIndex = navigation.findIndex(([id]) => id === section);
    tabs.style.setProperty('--active-index', Math.max(0, tabIndex));
    tabs.classList.toggle('has-active', tabIndex >= 0);
    $$('.tabs button, .tools button').forEach(button => {
      button.classList.toggle('active', button.dataset.view === section);
      if (button.dataset.view === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const recordMenu = section === 'records' ? `<nav class="segmented" aria-label="記録の種類">
      ${[['records', '集計'], ['history', '履歴'], ['achievements', '実績']].map(([id, label]) =>
        `<button data-act="nav" data-view="${id}" class="${view === id ? 'active' : ''}">${label}</button>`).join('')}
    </nav>` : '';
    const balance = ['play', 'draw', 'shop'].includes(view) ?
      `<div class="compact-wallet"><span class="coin"></span>所持金 <b>${fmtYen(S.money)}</b><span id="status"></span></div>` : '';
    document.body.dataset.page = view;
    document.body.classList.toggle('studio-theme', studioActive && studioTheme);
    $('#main').innerHTML = balance + recordMenu + VIEWS[view]();
    renderHeader();
    if (AFTER[view]) AFTER[view]();
    if (view === 'studio') loadStudioProduct();
    if (view === 'settings') { paintReminders(); readReminders(); }
  }

  function renderHeader() {
    const status = $('#status');
    if (!status) return;
    const eligibility = canPlay();
    const text = S.pending ? '抽選中' : passActive() && eligibility.ok ?
      `パス残り ${fmtDur(S.passUntil - Date.now())}` :
      eligibility.ok ? '参加できます' : eligibility.cooldown ? `次の参加まで ${fmtDur(eligibility.cooldown)}` : '本日の上限に到達';
    status.classList.toggle('ok', eligibility.ok);
    if (status.textContent !== text) status.textContent = text;
  }

  function loginDetails() {
    const step = (S.streak - 1) % STREAK_DAYS + 1;
    const total = LOGIN_BONUS + (step === STREAK_DAYS ? STREAK_BONUS : 0);
    showModal(`
      <h2>ログインボーナス</h2>
      <p>今日のボーナス <b class="plus">+${fmtYen(total)}</b> を受け取りました。</p>
      <div class="stamps">${Array.from({length: STREAK_DAYS}, (_, i) =>
        `<span class="${i < step ? 'done' : ''}">${icon(i < step ? 'check' : 'gift')}${i+1}日</span>`).join('')}</div>
      <p>毎日 ${fmtYen(LOGIN_BONUS)}、さらに7日連続で ${fmtYen(STREAK_BONUS)} のボーナス！</p>
      <div class="modal-actions"><button class="btn primary" data-act="modal-close">閉じる</button></div>`);
  }

  function homeView() {
    const d = S.stats.daily[today()] || { spent: 0, won: 0 };
    const entry = S.diary[today()];
    const cards = TYPE_ORDER.map(id => {
      const L = LOTTOS[id];
      return `
        <button class="lotto-card ${id}" data-act="start-play" data-type="${id}">
          <span class="lotto-top">
            <span class="art" aria-hidden="true"><span class="orb"><b>${L.pick}</b></span></span>
            <span class="lotto-info"><strong>${L.name}</strong>
              <span>1口 <b>${fmtYen(L.price)}</b></span>
              <span class="prize">1等 <b>${fmtShort(L.ranks[0].prize)}円</b></span>
            </span>
          </span>
          <span class="choose">数字を選ぶ ${icon('chevron-right')}</span>
        </button>`;
    }).join('');
    return `
      <div class="home-intro"><div><span class="eyebrow"><i></i> DAILY PLAY</span>
        <h1>今日のアタロット</h1><p>数字を選んで、抽選を楽しもう。</p></div>
        <button class="intro-help" data-act="nav" data-view="help">${icon('circle-help')}<span>遊び方</span></button></div>
      <section class="hero">
        <div class="hero-art"></div>
        <div class="hero-copy">
          <span class="hero-kicker">VIRTUAL WALLET</span>
          <h2>${icon('wallet')}所持金</h2>
          <div class="money ${S.money >= 1000000 ? 'long' : ''}"><span class="coin"></span><b id="money">${S.money.toLocaleString('ja-JP')}<small>円</small></b></div>
          <button class="login" data-act="bonus">${icon('gift')}連続ログイン <b>${S.streak}日目</b>${icon('chevron-right')}</button>
        </div>
      </section>
      <section class="lotteries">
        <div class="section-heading">
          <h2>ロトを選ぶ</h2>
          <span id="status"></span>
          <button class="text-btn help" data-act="nav" data-view="help">${icon('circle-help')}遊び方</button>
        </div>
        <div class="lotteries-grid">${cards}</div>
      </section>
      <div class="home-panels">
        <section class="card checkin">
          <div class="section-heading">
            <h2>${icon('notebook-pen')}今日の気分は？</h2>
            <button class="text-btn" data-act="diary-day" data-day="${today()}">${entry ? '日記を編集' : '日記を書く'}${icon('chevron-right')}</button>
          </div>
          ${Journal.moods(entry?.mood, 'home-mood')}
        </section>
        <button class="card insight" data-act="nav" data-view="analysis">
          <span class="insight-art" aria-hidden="true"><i></i><i></i><i></i>${icon('sparkles')}</span>
          <span><strong>AIで振り返る</strong>
          <span>${S.ai.report ? '前回の分析レポートを見る' : '気分や行動と当選結果の傾向をチェック'}</span>
          <b>分析を見る ${icon('arrow-right')}</b></span>
        </button>
      </div>
      <section class="card today">
        <div class="section-heading"><h2>${icon('chart-no-axes-combined')}今日の記録</h2>
        <button class="text-btn" data-act="nav" data-view="history">履歴${icon('chevron-right')}</button></div>
        <div class="tiles"><div class="tile">参加回数<b>${playsToday()}回</b></div>
          <div class="tile">購入額<b>${fmtYen(d.spent)}</b></div><div class="tile">当選額<b>${fmtYen(d.won)}</b></div></div>
      </section>
    `;
  }

  // ---------------------------------------------------------------------
  // 購入（数字選択）
  // ---------------------------------------------------------------------
  function setType(t) {
    if (sel.type !== t) {
      sel.type = t;
      clearTicket();
    }
  }

  function clearTicket() {
    sel.lines = [[]];
    sel.active = 0;
    sel.showErrors = false;
  }
  function playSummary() {
    const L = LOTTOS[sel.type];
    const n = sel.lines.length;
    const usePass = passActive();
    const cost = usePass ? 0 : n * L.price;
    return { L, n, usePass, cost, ev: n * L.ev, complete: sel.lines.every(l => l.length === L.pick) };
  }
  function playView() {
    const L = LOTTOS[sel.type];
    const cur = sel.lines[sel.active] || [];
    const s = playSummary();
    const typeBtns = TYPE_ORDER.map(id => {
      const T = LOTTOS[id];
      return `<button class="${id === sel.type ? 'active' : ''}" style="--lc:${T.color}" data-act="play-type" data-type="${id}">${T.name}</button>`;
    }).join('');
    const lines = sel.lines.map((nums, i) => {
      const bad = sel.showErrors && nums.length !== L.pick;
      return `
        <div class="line ${i === sel.active ? 'active' : ''} ${bad ? 'incomplete' : ''}" data-act="line-select" data-i="${i}">
          <span class="label">${LINE_LABELS[i]}</span>
          <span class="nums">${nums.length ? sortNum(nums).map(n => ballHTML(n, 'xs')).join('') : '<small>未選択</small>'}</span>
          <span class="count">${nums.length}/${L.pick}</span>
          <button class="icon" data-act="line-qp" data-i="${i}" title="この口をクイックピック">QP</button>
          ${sel.lines.length > 1 ? `<button class="icon" data-act="line-del" data-i="${i}" title="この口を削除">✕</button>` : ''}
        </div>`;
    }).join('');
    const full = cur.length >= L.pick;
    const grid = Array.from({ length: L.max }, (_, i) => i + 1).map(n => {
      const on = cur.includes(n);
      return `<button class="${on ? 'on' : ''}" data-act="num" data-n="${n}" ${!on && full ? 'disabled' : ''} aria-pressed="${on}">${n}</button>`;
    }).join('');
    const money = S.money;
    const short = s.cost > money;
    return `
      <div class="type-switch">${typeBtns}</div>
      <h2 style="color:${L.color}">${L.name} <small>1〜${L.max}から${L.pick}個を選ぶ ／ 1口 ${fmtYen(L.price)}</small></h2>
      <div class="play-layout">
        <section class="card">
          <div class="row">
            <b>${LINE_LABELS[sel.active]}口の数字を選ぶ</b>
            <span class="muted">（${cur.length}/${L.pick}）</span>
            <span class="spacer"></span>
            <button class="btn small" data-act="line-qp" data-i="${sel.active}">この口をクイックピック</button>
            <button class="btn small" data-act="line-clear">この口をクリア</button>
          </div>
          <div class="numgrid">${grid}</div>
          <h3>申込み（${sel.lines.length}/${MAX_LINES}口）</h3>
          <div class="lines">${lines}</div>
          <div class="row" style="margin-top:.6rem">
            <button class="btn small" data-act="line-add" ${sel.lines.length >= MAX_LINES ? 'disabled' : ''}>＋ 口を追加</button>
            <button class="btn small" data-act="qp-all">全部クイックピック</button>
            <button class="btn small" data-act="fill-qp">${MAX_LINES}口すべてクイックピック</button>
          </div>
        </section>
        <aside class="card summary">
          <dl>
            <dt>種類</dt><dd>${L.name}</dd>
            <dt>口数</dt><dd>${s.n}口</dd>
            <dt>合計</dt><dd class="total">${fmtYen(s.cost)}</dd>
            ${s.usePass ? `<dt></dt><dd><small>パス利用中のため0円（通常 ${fmtYen(s.n * L.price)}）</small></dd>` : ''}
            <dt>所持金</dt><dd>${fmtYen(money)}</dd>
            <dt>購入後</dt><dd class="${short ? 'minus' : ''}">${short ? `あと${fmtYen(s.cost - money)}足りません` : fmtYen(money - s.cost)}</dd>
            <dt>当選金の期待値</dt><dd>約${fmtYen(s.ev)}</dd>
          </dl>
          <div data-live="eligibility" style="margin-bottom:1rem">${eligibilityHTML()}</div>
          <button class="btn primary big" style="width:100%" data-act="open-confirm">購入内容を確認</button>
        </aside>
      </div>
    `;
  }

  function openConfirm() {
    const s = playSummary();
    const L = s.L;
    if (!s.complete) {
      sel.showErrors = true;
      render();
      toast(`数字が${L.pick}個そろっていない口があります（赤枠）。`, 'warn');
      return;
    }
    const e = canPlay();
    if (!e.ok) { toast(e.msg, 'warn'); return; }
    if (S.money < s.cost) { toast(`所持金が足りません（あと ${fmtYen(s.cost - S.money)}）`, 'warn'); return; }
    const lines = sel.lines.map((nums, i) =>
      `<div class="row" style="margin:.25rem 0"><b style="width:1.4rem;color:var(--accent)">${LINE_LABELS[i]}</b><span class="balls">${sortNum(nums).map(n => ballHTML(n, 'xs')).join('')}</span></div>`).join('');
    showModal(`
      <h2>購入内容の確認</h2>
      <p><b style="color:${L.color}">${L.name}</b>　${s.n}口</p>
      ${lines}
      <table style="margin-top:.8rem">
        <tr><th>合計金額</th><td class="r"><b>${fmtYen(s.cost)}</b>${s.usePass ? '（パス利用）' : ''}</td></tr>
        <tr><th>所持金</th><td class="r">${fmtYen(S.money)} → ${fmtYen(S.money - s.cost)}</td></tr>
        <tr><th>この買い方の当選金の期待値</th><td class="r">約${fmtYen(s.ev)}（代金の${pct(s.ev / (s.n * L.price))}）</td></tr>
      </table>
      <p class="muted" style="font-size:.85rem">購入から${s.usePass && S.settings.fast ? 3 : 10}秒後に抽選が始まります。</p>
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn primary" data-act="do-buy">購入する</button>
      </div>
    `);
  }

  function doBuy() {
    const s = playSummary();
    const e = canPlay();
    if (!s.complete || !e.ok || S.money < s.cost) { closeModal(); toast(e.ok ? '購入できません。' : e.msg, 'warn'); return; }
    Sound.ensure();
    purchase(sel.type, sel.lines);
    clearTicket();
    closeModal();
    go('draw');
  }

  // ---------------------------------------------------------------------
  // 抽選演出
  // ---------------------------------------------------------------------
  let drawCtl = null;
  const CANCEL = Symbol('cancel');

  function drawView() {
    const p = S.pending;
    if (!p) return `<div class="card">抽選中の宝くじはありません。 <button class="btn" data-act="nav" data-view="home">ホームへ</button></div>`;
    const L = LOTTOS[p.type];
    const slots = [];
    for (let i = 0; i < L.pick; i++) slots.push(`<span class="slot" id="slot-${i}"></span>`);
    slots.push('<span class="plus-sign">＋</span>');
    for (let i = 0; i < L.bonus; i++) slots.push(`<span class="slot bonus" id="slot-${L.pick + i}"></span>`);
    const mylines = p.lines.map((nums, i) =>
      `<div class="ml"><span class="label">${LINE_LABELS[i]}</span>${nums.map(n => ballHTML(n, 'sm')).join('')}</div>`).join('');
    return `
      <section class="draw-stage">
        <div class="draw-head">
          <h2 style="margin:0;color:${L.color}">${L.name} 抽選</h2>
          <span class="setball">本日のセット球：${p.set}</span>
          ${p.fast ? '<span class="setball">高速抽選</span>' : ''}
        </div>
        <div class="phase" id="phase">まもなく抽選が始まります</div>
        <div class="drum-wrap">
          <div class="drum skin-${S.skins.drum}" id="drum">
            <div class="countdown" id="countdown"></div>
          </div>
          <div class="chute"></div>
        </div>
        <div class="tray" id="tray">${slots.join('')}</div>
        <div class="mylines" id="mylines">${mylines}</div>
        <button class="btn" data-act="skip">スキップして結果を見る</button>
      </section>
    `;
  }

  const sleep = (ms, ctl) => new Promise((res, rej) => {
    const id = setTimeout(() => (ctl.cancelled ? rej(CANCEL) : res()), ms);
    ctl.timers.push(id);
  });

  function startDraw() {
    if (drawCtl) stopDraw();
    const p = S.pending;
    if (!p) return;
    const ctl = { cancelled: false, timers: [], raf: 0, balls: [], mix: 0, p };
    drawCtl = ctl;
    initDrum(ctl, LOTTOS[p.type]);
    runDraw(ctl).catch(err => { if (err !== CANCEL) console.error(err); });
  }
  function stopDraw() {
    if (!drawCtl) return;
    drawCtl.cancelled = true;
    drawCtl.timers.forEach(clearTimeout);
    cancelAnimationFrame(drawCtl.raf);
    drawCtl = null;
  }

  // Resolve overlaps before the wall bounce, so the balls settle in a pile during the countdown.
  function separateBalls(balls, diameter) {
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (!a.active) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (!b.active) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const squared = dx * dx + dy * dy;
        if (squared >= diameter * diameter || squared === 0) continue;
        const distance = Math.sqrt(squared);
        const nx = dx / distance, ny = dy / distance;
        const overlap = (diameter - distance) / 2;
        a.x -= overlap * nx;
        a.y -= overlap * ny;
        b.x += overlap * nx;
        b.y += overlap * ny;
        const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (speed <= 0) continue;
        const impulse = speed * .86;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
      }
    }
  }

  function initDrum(ctl, L) {
    const drum = $('#drum');
    const size = drum.clientWidth;
    const bs = Math.round(Math.max(18, Math.min(26, size / 11.5)));
    const R = size / 2 - bs / 2 - 2;
    ctl.size = size; ctl.bs = bs; ctl.R = R;
    for (let n = 1; n <= L.max; n++) {
      const el = document.createElement('span');
      el.className = `ball skin-${S.skins.ball}`;
      el.style.cssText = `--ball:${bs}px;--bc:${decadeColor(n)}`;
      el.textContent = n;
      drum.appendChild(el);
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.9;
      ctl.balls.push({ n, el, x: Math.cos(a) * r, y: Math.abs(Math.sin(a) * r), vx: (Math.random() - 0.5) * 40, vy: 0, active: true });
    }
    let last = performance.now();
    const step = ts => {
      if (ctl.cancelled) return;
      const dt = Math.max(0, Math.min(0.032, (ts - last) / 1000));
      last = ts;
      const mix = ctl.mix;
      for (const b of ctl.balls) {
        if (!b.active) continue;
        b.vy += 900 * dt; // 重力
        if (mix > 0) {
          if (b.y > R * 0.35) b.vy -= (2400 + Math.random() * 2400) * mix * dt; // 下からの送風
          b.vx += (Math.random() - 0.5) * 2600 * mix * dt;
        }
        b.vx *= 0.995;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      separateBalls(ctl.balls, bs);
      for (const b of ctl.balls) {
        if (!b.active) continue;
        const d = Math.hypot(b.x, b.y);
        if (d > R) {
          const nx = b.x / d, ny = b.y / d;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) { b.vx -= 1.75 * dot * nx; b.vy -= 1.75 * dot * ny; }
          b.vx *= 0.96;
          b.x = nx * R; b.y = ny * R;
        }
        b.el.style.transform = `translate(${size / 2 + b.x - bs / 2}px, ${size / 2 + b.y - bs / 2}px)`;
      }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ctl.raf = requestAnimationFrame(step);
    };
    ctl.raf = requestAnimationFrame(step);
  }

  function ejectBall(ctl, n, slotIndex, isBonus, animate) {
    const b = ctl.balls.find(x => x.n === n);
    if (b) {
      b.active = false;
      if (animate) {
        b.el.style.transition = 'transform .45s ease-in, opacity .45s ease-in';
        b.el.style.transform = `translate(${ctl.size / 2 - ctl.bs / 2}px, ${ctl.size - ctl.bs}px)`;
        b.el.style.opacity = '0';
        setTimeout(() => b.el.remove(), 500);
      } else {
        b.el.remove();
      }
    }
    const p = ctl.p;
    const mine = p.lines.some(l => l.includes(n));
    const slot = $(`#slot-${slotIndex}`);
    if (slot) slot.innerHTML = ballHTML(n, `roll-in ${mine ? (isBonus ? 'bhit' : 'hit') : ''}`);
    $$(`#mylines .ball[data-n="${n}"]`).forEach(el => el.classList.add(isBonus ? 'bhit' : 'hit'));
    Sound.pop();
  }

  async function runDraw(ctl) {
    const p = ctl.p;
    const L = LOTTOS[p.type];
    const fast = p.fast && !p.bigWin;
    const cd = $('#countdown'), phase = $('#phase');

    // 購入から10秒（高速時3秒）のカウントダウン
    let lastSec = -1;
    while (Date.now() < p.drawAt) {
      const sec = Math.ceil((p.drawAt - Date.now()) / 1000);
      if (sec !== lastSec) { cd.textContent = sec; lastSec = sec; Sound.tick(); }
      await sleep(100, ctl);
    }
    cd.textContent = '';

    // かき混ぜ
    phase.textContent = '玉をかき混ぜています…';
    ctl.mix = 1;
    Sound.rumble(fast ? 1 : 3.2);
    await sleep(fast ? 700 : 3000, ctl);

    // 本数字・ボーナス数字の排出
    for (let i = 0; i < p.order.length; i++) {
      const isBonus = i >= L.pick;
      phase.textContent = isBonus ? `ボーナス数字 ${i - L.pick + 1}個目` : `本数字 ${i + 1}個目`;
      await sleep(fast ? 180 : (i === 0 ? 600 : 1500), ctl);
      ejectBall(ctl, p.order[i], i, isBonus, !fast);
    }
    ctl.mix = 0.15;
    await sleep(fast ? 300 : 900, ctl);

    // 本数字を小さい順に並べ替え
    phase.textContent = '本数字を小さい順に並べ替え';
    sortNum(p.main).forEach((n, i) => {
      const mine = p.lines.some(l => l.includes(n));
      $(`#slot-${i}`).innerHTML = ballHTML(n, `resort ${mine ? 'hit' : ''}`);
    });
    await sleep(fast ? 500 : 1400, ctl);
    finishDraw();
  }

  function finishDraw() {
    stopDraw();
    const p = settle();
    if (!p) { showPage('home'); return; }
    showPage('result', p.id);
    if (p.win > 0) {
      Sound.fanfare(p.best <= 3);
      if (S.skins.fx !== 'fx-none') playFx(S.skins.fx, p.best);
    }
  }

  // ---------------------------------------------------------------------
  // 結果
  // ---------------------------------------------------------------------
  function resultView() {
    const p = S.plays.find(x => x.id === viewParam) || S.plays[0];
    if (!p) return `<div class="card">結果はまだありません。</div>`;
    const L = LOTTOS[p.type];
    const net = p.win - p.cost;
    const rows = p.lines.map((nums, i) => {
      const r = p.results[i];
      const balls = nums.map(n => ballHTML(n, `sm ${p.main.includes(n) ? 'hit' : p.bonus.includes(n) ? 'bhit' : 'miss'}`)).join('');
      return `<tr>
        <td><b style="color:var(--accent)">${LINE_LABELS[i]}</b></td>
        <td><span class="balls">${balls}</span></td>
        <td class="r">${r.m}個${r.b ? `＋ボーナス${r.b}個` : ''}</td>
        <td>${r.rank ? `<span class="rank-tag r${r.rank}">${r.rank}等</span>` : '<span class="muted">はずれ</span>'}</td>
        <td class="r">${r.prize ? fmtYen(r.prize) : '—'}</td>
      </tr>`;
    }).join('');
    return `
      <section class="card result-head">
        <p class="muted" style="margin:0">${fmtDateTime(p.at)} ／ ${L.name} ／ セット球 ${p.set}</p>
        <div class="big ${p.win > 0 ? 'plus' : ''}">${p.win > 0 ? `${p.best}等 当選！ ${fmtYen(p.win)}` : '残念、はずれ'}</div>
        <h3>当せん番号</h3>
        <div class="balls" style="justify-content:center">
          ${sortNum(p.main).map(n => ballHTML(n)).join('')}
          <span class="sep">＋</span>
          ${p.bonus.map(n => ballHTML(n, 'bhit')).join('')}
        </div>
        <p class="muted draw-order">出た順　${p.order.join('→')}</p>
      </section>
      <section class="card">
        <h3 style="margin-top:0">あなたの数字</h3>
        <div class="table-wrap result-lines"><table>
          <tr><th></th><th>数字</th><th class="r">一致</th><th>等級</th><th class="r">当選金</th></tr>
          ${rows}
        </table></div>
        <div class="match-key">
          <span>本数字と一致</span>
          <span>ボーナス数字と一致</span>
        </div>
      </section>
      <div class="result-actions">
        <button class="btn primary big" data-act="nav" data-view="home">${icon('house')}ホームに戻る</button>
        <button class="diary-link" data-act="diary-day" data-day="${jstDate(p.at)}">
          ${icon('notebook-pen')}${S.diary[jstDate(p.at)] ? 'この日の日記を見る' : 'この日の気分や買い方を記録する'} ${icon('chevron-right')}
        </button>
      </div>
      <section class="card">
        <div class="tiles">
          <div class="tile"><div class="k">代金</div><div class="v">${fmtYen(p.cost)}${p.usePass ? '<small>（パス）</small>' : ''}</div></div>
          <div class="tile"><div class="k">当選金</div><div class="v">${fmtYen(p.win)}</div></div>
          <div class="tile"><div class="k">今回の収支</div><div class="v ${signClass(net)}">${fmtSigned(net)}</div></div>
          <div class="tile"><div class="k">現在の所持金</div><div class="v">${fmtYen(S.money)}</div></div>
        </div>
        <p class="notice" style="margin-top:1rem">本物で同じように買っていたら：代金 <b>${fmtYen(p.realCost)}</b>、当選金 <b>約${fmtYen(p.win)}</b>（目安額で換算）</p>
      </section>
    `;
  }

  // ---------------------------------------------------------------------
  // ショップ
  // ---------------------------------------------------------------------
  function shopView() {
    const now = Date.now();
    const active = passActive(now);
    const groups = Object.entries(SKIN_SLOTS).map(([slot, label]) => {
      const items = SKINS.filter(k => k.slot === slot).map(k => {
        const owned = S.skins.owned.includes(k.id);
        const equipped = S.skins[slot] === k.id;
        let preview = '';
        if (slot === 'ball') preview = `<span class="ball skin-${k.id}" style="--bc:#5aa9f0">7</span><span class="ball skin-${k.id}" style="--bc:#f06a6a">23</span>`;
        if (slot === 'drum') preview = `<div class="drum mini-drum skin-${k.id}"></div>`;
        if (slot === 'fx') preview = `<span style="font-size:1.6rem">${k.id === 'fx-confetti' ? '🎊' : k.id === 'fx-fireworks' ? '🎆' : '—'}</span>`;
        const btn = equipped ? '<button class="btn small" disabled>使用中</button>'
          : owned ? `<button class="btn small" data-act="skin-equip" data-id="${k.id}">使う</button>`
          : `<button class="btn small primary" data-act="skin-buy" data-id="${k.id}" ${S.money < k.price ? 'disabled' : ''}>${fmtYen(k.price)}で買う</button>`;
        return `<div class="skin ${equipped ? 'equipped' : ''}"><div class="preview row">${preview}</div><b>${k.name}</b>${btn}</div>`;
      }).join('');
      return `<h3>${label}</h3><div class="skin-grid">${items}</div>`;
    }).join('');
    return `
      <h2>ショップ</h2>
      <section class="card pass-card">
        <div class="row"><h3 style="margin:0">1週間 買い放題パス</h3><span class="spacer"></span><span class="price">${fmtYen(PASS_PRICE)}</span></div>
        <ul>
          <li>購入時刻から${PASS_DAYS}日間、ロト7・ロト6・ミニロトすべての代金が <b>0円</b></li>
          <li>1時間の待ち時間なし（1日${PASS_DAILY_LIMIT}回まで、0:00にリセット）</li>
          <li>高速抽選が使える（大きな当たりのときだけ通常の演出）</li>
          <li>有効期間中に買い足すと、残り期間に${PASS_DAYS}日を足します</li>
        </ul>
        ${active ? `<p class="notice pass">有効期限：${fmtDateTime(S.passUntil)}（残り${fmtDur(S.passUntil - now)}）・本日 ${passUsedToday()}/${PASS_DAILY_LIMIT}回</p>` : ''}
        <button class="btn primary" data-act="buy-pass" ${S.money < PASS_PRICE ? 'disabled' : ''}>${active ? '期間を延長する' : '購入する'}</button>
        ${S.money < PASS_PRICE ? `<small class="muted">　あと${fmtYen(PASS_PRICE - S.money)}</small>` : ''}
      </section>
      <section class="card">
        <h3 style="margin-top:0">スキン（見た目の変更）</h3>
        <p class="muted" style="margin:0">抽選の結果には一切影響しません。</p>
        ${groups}
      </section>
    `;
  }

  function confirmPass() {
    if (S.money < PASS_PRICE) { toast(`所持金が足りません（あと ${fmtYen(PASS_PRICE - S.money)}）`, 'warn'); return; }
    const now = Date.now();
    const until = Math.max(now, S.passUntil) + PASS_DAYS * DAY;
    showModal(`
      <h2>買い放題パスを購入</h2>
      <table>
        <tr><th>価格</th><td class="r">${fmtYen(PASS_PRICE)}</td></tr>
        <tr><th>所持金</th><td class="r">${fmtYen(S.money)} → ${fmtYen(S.money - PASS_PRICE)}</td></tr>
        <tr><th>有効期限</th><td class="r">${fmtDateTime(until)} まで</td></tr>
      </table>
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn primary" data-act="do-buy-pass">購入する</button>
      </div>
    `);
  }
  function doBuyPass() {
    closeModal();
    if (S.money < PASS_PRICE) return;
    const now = Date.now();
    S.passUntil = Math.max(now, S.passUntil) + PASS_DAYS * DAY;
    addLedger('pass', -PASS_PRICE, `1週間 買い放題パス（${fmtDateTime(S.passUntil)}まで）`);
    track('pass_purchase', { price: PASS_PRICE });
    save();
    toast('買い放題パスを購入しました。', 'good');
    render();
  }
  function confirmSkin(id) {
    const k = SKINS.find(x => x.id === id);
    if (!k || S.money < k.price) return;
    showModal(`
      <h2>スキンを購入</h2>
      <p>${SKIN_SLOTS[k.slot]}「${k.name}」</p>
      <table>
        <tr><th>価格</th><td class="r">${fmtYen(k.price)}</td></tr>
        <tr><th>所持金</th><td class="r">${fmtYen(S.money)} → ${fmtYen(S.money - k.price)}</td></tr>
      </table>
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn primary" data-act="do-buy-skin" data-id="${k.id}">購入して使う</button>
      </div>
    `);
  }
  function doBuySkin(id) {
    closeModal();
    const k = SKINS.find(x => x.id === id);
    if (!k || S.money < k.price || S.skins.owned.includes(id)) return;
    addLedger('skin', -k.price, `${SKIN_SLOTS[k.slot]}「${k.name}」`);
    track('skin_purchase', { skin_id: id, price: k.price });
    S.skins.owned.push(id);
    S.skins[k.slot] = id;
    save();
    toast(`「${k.name}」を購入しました。`, 'good');
    if (k.slot === 'fx') playFx(id, 1);
    render();
  }

  // ---------------------------------------------------------------------
  // 記録
  // ---------------------------------------------------------------------
  let chartPts = [];
  function chartHTML() {
    const days = Object.keys(S.stats.daily).sort();
    if (!days.length) return '<p class="muted">まだ記録がありません。</p>';
    let cum = 0;
    chartPts = days.map(d => {
      const x = S.stats.daily[d];
      cum += x.won - x.spent;
      return { d, spent: x.spent, won: x.won, cum };
    });
    const W = 640, H = 240, pl = 58, pr = 16, pt = 14, pb = 28;
    let min = Math.min(0, ...chartPts.map(p => p.cum)), max = Math.max(0, ...chartPts.map(p => p.cum));
    if (min === max) { min -= 1000; max += 1000; }
    const span = max - min;
    const mag = Math.pow(10, Math.floor(Math.log10(span / 4)));
    const step = [1, 2, 5, 10].map(m => m * mag).find(s => span / s <= 5);
    min = Math.floor(min / step) * step;
    max = Math.ceil(max / step) * step;
    const n = chartPts.length;
    const xOf = i => (n === 1 ? pl + (W - pl - pr) / 2 : pl + i * (W - pl - pr) / (n - 1));
    const yOf = v => pt + (max - v) * (H - pt - pb) / (max - min);
    chartPts.forEach((p, i) => { p.x = xOf(i); p.y = yOf(p.cum); });
    const ticks = [];
    for (let v = min; v <= max + 1e-6; v += step) ticks.push(v);
    const grid = ticks.map(v => `<line x1="${pl}" x2="${W - pr}" y1="${yOf(v)}" y2="${yOf(v)}"></line>`).join('');
    const ylab = ticks.map(v => `<text x="${pl - 8}" y="${yOf(v) + 4}" text-anchor="end">${fmtShort(v)}</text>`).join('');
    const md = d => d.slice(5).replace('-', '/');
    const xlab = `<text x="${xOf(0)}" y="${H - 8}" text-anchor="${n === 1 ? 'middle' : 'start'}">${md(days[0])}</text>` +
      (n > 1 ? `<text x="${xOf(n - 1)}" y="${H - 8}" text-anchor="end">${md(days[n - 1])}</text>` : '');
    const path = chartPts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const dots = n <= 31 ? chartPts.map(p => `<circle class="dot" cx="${p.x}" cy="${p.y}" r="4"></circle>`).join('') : '';
    const rows = [...chartPts].reverse().map(p =>
      `<tr><td>${p.d}</td><td class="r">${fmtYen(p.spent)}</td><td class="r">${fmtYen(p.won)}</td><td class="r ${signClass(p.cum)}">${fmtSigned(p.cum)}</td></tr>`).join('');
    return `
      <div class="chart" id="chart">
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="累計収支の推移">
          <g class="grid">${grid}</g>
          <line class="zero" x1="${pl}" x2="${W - pr}" y1="${yOf(0)}" y2="${yOf(0)}"></line>
          <g class="axis">${ylab}${xlab}</g>
          <path class="series" d="${path}"></path>
          ${dots}
          <line class="cross" id="cross" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"></line>
          <circle class="dot" id="hoverdot" r="5" cx="-10" cy="-10"></circle>
          <rect id="hit" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"></rect>
        </svg>
        <div class="tip" id="tip" hidden></div>
      </div>
      <details><summary>日別の表を見る</summary>
        <div class="table-wrap"><table>
          <tr><th>日付</th><th class="r">購入額</th><th class="r">当選額</th><th class="r">累計収支</th></tr>${rows}
        </table></div>
      </details>`;
  }
  function bindChart() {
    const box = $('#chart');
    if (!box) return;
    const svg = $('svg', box), hit = $('#hit', box), tip = $('#tip', box);
    const cross = $('#cross', box), dot = $('#hoverdot', box);
    const W = svg.viewBox.baseVal.width;
    const show = clientX => {
      const r = svg.getBoundingClientRect();
      const x = (clientX - r.left) * W / r.width;
      let best = chartPts[0];
      for (const p of chartPts) if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
      cross.setAttribute('x1', best.x); cross.setAttribute('x2', best.x);
      dot.setAttribute('cx', best.x); dot.setAttribute('cy', best.y);
      tip.hidden = false;
      tip.innerHTML = `<b>${best.d}</b><br>購入額 ${fmtYen(best.spent)}<br>当選額 ${fmtYen(best.won)}<br>累計収支 ${fmtSigned(best.cum)}`;
      tip.style.left = `${best.x * r.width / W}px`;
      tip.style.top = `${best.y * r.width / W}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute('x1', -10); cross.setAttribute('x2', -10); dot.setAttribute('cx', -10); };
    hit.addEventListener('mousemove', e => show(e.clientX));
    hit.addEventListener('touchstart', e => show(e.touches[0].clientX), { passive: true });
    hit.addEventListener('touchmove', e => show(e.touches[0].clientX), { passive: true });
    hit.addEventListener('mouseleave', hide);
  }

  function recordsView() {
    const st = S.stats;
    const net = st.won - st.spent;
    const perType = TYPE_ORDER.map(id => {
      const L = LOTTOS[id];
      const t = st.ticketsByType[id] || 0;
      const rows = L.ranks.map(r => `
        <tr><td><span class="rank-tag r${r.rank}">${r.rank}等</span></td>
        <td class="r">${st.ranks[id][r.rank] || 0}回</td>
        <td class="r">${(t * r.prob).toFixed(t * r.prob < 10 ? 2 : 0)}回</td></tr>`).join('');
      const years = 1 / (L.ranks[0].prob * PASS_DAILY_LIMIT * MAX_LINES * 365);
      return `
        <div class="card">
          <h3 style="margin-top:0;color:${L.color}">${L.name} <small>${t.toLocaleString('ja-JP')}口購入</small></h3>
          <table><tr><th>等級</th><th class="r">あなたの当選回数</th><th class="r">理論上の回数</th></tr>${rows}</table>
          <p class="muted" style="font-size:.85rem">1等は、毎日${PASS_DAILY_LIMIT}回×${MAX_LINES}口買い続けても平均 <b>約${years.toFixed(years < 10 ? 1 : 0)}年に1回</b>。
          ${st.firstJackpot[id] != null ? `<br>あなたは ${st.firstJackpot[id].toLocaleString('ja-JP')}口目で1等に当選しました！` : ''}</p>
        </div>`;
    }).join('');
    return `
      <h2>記録</h2>
      <section class="card">
        <div class="tiles">
          <div class="tile"><div class="k">称号</div><div class="v">${currentTitle()}</div></div>
          <div class="tile"><div class="k">累計購入額（実際に払った額）</div><div class="v">${fmtYen(st.spent)}</div></div>
          <div class="tile"><div class="k">累計当選額</div><div class="v">${fmtYen(st.won)}</div></div>
          <div class="tile"><div class="k">宝くじの収支</div><div class="v ${signClass(net)}">${fmtSigned(net)}</div></div>
          <div class="tile"><div class="k">参加回数 / 購入口数</div><div class="v">${st.plays}回 / ${st.tickets}口</div></div>
          <div class="tile"><div class="k">最高当選額（1回）</div><div class="v">${fmtYen(st.bestWin)}</div></div>
        </div>
        <p class="notice" style="margin-top:1rem">本物なら：<b>${fmtYen(st.realCost)}</b> 使って、<b>約${fmtYen(st.won)}</b> 戻った計算（戻り率 ${st.realCost ? pct(st.won / st.realCost) : '—'}）</p>
      </section>
      <section class="card">
        <h3 style="margin-top:0">累計収支の推移（宝くじのみ）</h3>
        ${chartHTML()}
      </section>
      ${perType}
    `;
  }

  // ---------------------------------------------------------------------
  // 履歴
  // ---------------------------------------------------------------------
  function historyView() {
    const plays = S.plays.slice(0, 100).map(p => {
      const L = LOTTOS[p.type];
      const net = p.win - p.cost;
      return `<tr>
        <td>${fmtDateTime(p.at)}</td>
        <td style="color:${L.color}">${L.name}</td>
        <td class="r">${p.lines.length}口</td>
        <td>${p.best ? `<span class="rank-tag r${p.best}">${p.best}等</span>` : '<span class="muted">はずれ</span>'}</td>
        <td class="r ${signClass(net)}">${fmtSigned(net)}</td>
        <td><button class="btn small" data-act="show-play" data-id="${p.id}">詳細</button></td>
      </tr>`;
    }).join('');
    const ledger = S.ledger.slice(0, 100).map(e => `<tr>
        <td>${fmtDateTime(e.t)}</td>
        <td>${LEDGER_KINDS[e.kind] || e.kind}<br><small>${e.note || ''}</small></td>
        <td class="r ${signClass(e.amount)}">${fmtSigned(e.amount)}</td>
        <td class="r">${fmtYen(e.balance)}</td>
      </tr>`).join('');
    return `
      <h2>履歴</h2>
      <section class="card">
        <h3 style="margin-top:0">参加履歴 <small>（新しい順・最大100件）</small></h3>
        ${plays ? `<div class="table-wrap"><table><tr><th>日時</th><th>種類</th><th class="r">口数</th><th>最高等級</th><th class="r">収支</th><th></th></tr>${plays}</table></div>` : '<p class="muted">まだありません。</p>'}
      </section>
      <section class="card">
        <h3 style="margin-top:0">入出金履歴 <small>（新しい順・最大100件）</small></h3>
        ${ledger ? `<div class="table-wrap"><table><tr><th>日時</th><th>内容</th><th class="r">金額</th><th class="r">残高</th></tr>${ledger}</table></div>` : '<p class="muted">まだありません。</p>'}
      </section>
    `;
  }

  // ---------------------------------------------------------------------
  // 実績
  // ---------------------------------------------------------------------
  function achievementsView() {
    const list = ACHIEVEMENTS.map(a => {
      const done = S.achievements[a.id];
      return `<div class="ach ${done ? 'done' : ''}">
        <span class="mark">${done ? '✓' : ''}</span>
        <div class="body"><b>${a.name}</b><br><small>${a.desc}${done ? `（${fmtDateTime(done)} 達成）` : ''}</small></div>
        <span class="reward">+${fmtYen(a.reward)}</span>
      </div>`;
    }).join('');
    const titles = [...TITLES].reverse().map(t =>
      `<tr><td>${t.name}${t.name === currentTitle() ? ' <span class="rank-tag r1">現在</span>' : ''}</td><td class="r">${t.min ? `1回の当選額 ${fmtYen(t.min)} 以上` : '最初の称号'}</td></tr>`).join('');
    return `
      <h2>実績</h2>
      <section class="card">${list}</section>
      <section class="card">
        <h3 style="margin-top:0">称号</h3>
        <table>${titles}</table>
        <p class="muted" style="font-size:.85rem">連続ログイン：${S.streak}日 ／ 累計ログイン：${S.loginDays}日</p>
      </section>
    `;
  }

  // ---------------------------------------------------------------------
  // 遊び方
  // ---------------------------------------------------------------------
  function helpView() {
    const types = TYPE_ORDER.map(id => {
      const L = LOTTOS[id];
      const rows = L.ranks.map(r => `<tr>
        <td><span class="rank-tag r${r.rank}">${r.rank}等</span></td><td>${r.cond}</td>
        <td class="r">${fmtYen(r.prize)}</td><td class="r">${oneIn(r.prob)}</td></tr>`).join('');
      return `
        <section class="card">
          <h3 style="margin-top:0;color:${L.color}">${L.name}</h3>
          <p>1〜${L.max}の中から<b>${L.pick}個</b>の数字を選びます。1口 <b>${fmtYen(L.price)}</b>。
          抽選では本数字${L.pick}個とボーナス数字${L.bonus}個が出ます（本物の抽選日：${L.schedule}）。</p>
          <div class="table-wrap"><table>
            <tr><th>等級</th><th>条件</th><th class="r">賞金（固定）</th><th class="r">1口の確率</th></tr>${rows}
          </table></div>
          <p class="muted" style="font-size:.85rem">1口あたりの当選金の期待値：約${fmtYen(L.ev)}（価格の${pct(L.ev / L.price)}）</p>
        </section>`;
    }).join('');
    return `
      <h2>遊び方</h2>
      <section class="card">
        <ol>
          <li>毎日はじめてアプリを開くと、ログインボーナス <b>${fmtYen(LOGIN_BONUS)}</b> がもらえます。${STREAK_DAYS}日連続ごとに <b>${fmtYen(STREAK_BONUS)}</b> の追加ボーナス。</li>
          <li>ロトの種類を選び、1〜${MAX_LINES}口の数字を選んで購入します（クイックピックで自動選択もできます）。</li>
          <li>購入から10秒後に抽選が始まり、ドラムから玉が1個ずつ出てきます。</li>
          <li>当たった口の当選金が所持金に加算されます。</li>
          <li>1回参加すると、次の参加まで<b>1時間</b>待ちます（3種類共通）。</li>
          <li>1週間 買い放題パス（${fmtYen(PASS_PRICE)}）があれば、代金0円・待ち時間なしで1日${PASS_DAILY_LIMIT}回まで参加できます。</li>
        </ol>
        <p class="notice warn">どのロトも、1口あたりの当選金の期待値は価格の半分以下です。たくさん買うほど、お金は減っていくのがふつうです。</p>
      </section>
      ${types}
      <section class="card">
        <h3 style="margin-top:0">本物との違い</h3>
        <ul>
          <li>本物は決まった曜日に抽選し、結果が出るまで数日かかります。このアプリは購入ごとに10秒後に抽選します。</li>
          <li>本物の賞金は売上によって毎回変わります。このアプリは目安額で固定しています。キャリーオーバーはありません。</li>
          <li>本物の抽選と同じく、玉の山から戻さずに1個ずつ取り出す方法で番号を決めています（暗号論的乱数を使用）。</li>
        </ul>
        <p class="muted" style="font-size:.85rem">本アプリは練習・娯楽用であり、実際の宝くじの購入・換金はできません。アプリ内のお金はすべて仮想のもので、現金や景品と交換できません。「ロト7」「ロト6」「ミニロト」は宝くじの名称で、本アプリは公式とは関係ありません。</p>
      </section>
    `;
  }

  // ---------------------------------------------------------------------
  // 設定
  // ---------------------------------------------------------------------
  function settingsView() {
    const st = S.settings;
    return `
      <h2>設定</h2>
      <section class="card">
        <div data-reminder-settings></div>
        <div class="setting"><div><b>効果音</b><br><small>抽選音・当選音を鳴らす</small></div>
          <label class="switch"><input type="checkbox" data-setting="sound" ${st.sound ? 'checked' : ''}><span></span></label></div>
        <div class="setting"><div><b>高速抽選（パス利用中のみ）</b><br><small>カウントダウン3秒・簡易演出。${'4等以上'}（ミニロトは3等以上）の当たりは通常の演出</small></div>
          <label class="switch"><input type="checkbox" data-setting="fast" ${st.fast ? 'checked' : ''}><span></span></label></div>
        <div class="setting"><div><b>1日の参加回数の上限</b><br><small>0 にすると上限なし。遊びすぎ防止に。</small></div>
          <input type="number" min="0" max="100" step="1" value="${st.dailyLimit}" data-setting="dailyLimit"></div>
        <div class="setting"><div><b>利用状況の分析</b><br><small>どの画面やボタンがよく使われるかを匿名で送り、改善に使います（Google アナリティクス）。日記の内容や選んだ数字は送りません。</small></div>
          <label class="switch"><input type="checkbox" data-setting="analytics" ${!window.AtalottoAnalytics || window.AtalottoAnalytics.enabled() ? 'checked' : ''}><span></span></label></div>
      </section>
      <section class="card">
        <h3 style="margin-top:0">バックアップと引き継ぎ</h3>
        <div data-cloud-status>${cloudStatusHTML()}</div>
      </section>
      <section class="card">
        <h3 style="margin-top:0">初回ガイド</h3>
        <button class="btn" data-act="welcome-open">遊び方の案内を見る</button>
      </section>
      <section class="card">
        <h3 style="margin-top:0">データ</h3>
        <p class="muted" style="font-size:.85rem">日記・履歴・AIレポートはこの端末に保存され、バックアップが有効ならクラウドにも保存されます。AI分析時の送信内容は「AI分析」から設定できます。</p>
        <button class="btn danger" data-act="reset">すべてのデータを消去</button>
      </section>
    `;
  }
  // ---------------------------------------------------------------------
  // バックアップと引き継ぎ（js/cloud.js）
  // ---------------------------------------------------------------------
  const Cloud = () => window.AtalottoCloud;
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  function cloudStatusHTML() {
    const c = Cloud() && Cloud().status();
    if (!c || !c.enabled) {
      return `<p class="muted" style="font-size:.85rem">クラウドバックアップは準備中です。今はこの端末にだけ保存しています。</p>`;
    }
    const last = c.lastSyncAt ? new Date(c.lastSyncAt).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const state = c.syncing ? '保存中…' : c.error ? `<span style="color:var(--bad)">${esc(c.error)}</span>` : c.signedIn ? '自動でバックアップしています' : '接続しています…';
    return `
      <p style="margin-bottom:.4rem">${state}</p>
      <p class="muted" style="font-size:.85rem">最終バックアップ：${last}${c.transferId ? `<br>引き継ぎ ID：<b>${esc(c.transferId.replace(/(.{4})(?=.)/g, '$1-'))}</b>` : ''}</p>
      <p class="muted" style="font-size:.85rem">機種変更やアプリの入れ直しのときは、引き継ぎコードを発行しておくと、別の端末で同じデータを続けられます。</p>
      <div class="modal-actions" style="justify-content:flex-start;flex-wrap:wrap">
        <button class="btn" data-act="cloud-issue" ${c.signedIn ? '' : 'disabled'}>${c.transferId ? '引き継ぎパスワードを再発行' : '引き継ぎコードを発行'}</button>
        <button class="btn" data-act="cloud-restore">引き継ぎコードで復元</button>
      </div>`;
  }
  window.addEventListener('atalotto:cloud', () => {
    $$('[data-cloud-status]').forEach(el => { el.innerHTML = cloudStatusHTML(); });
  });
  function confirmIssue() {
    const again = Cloud().status().transferId;
    showModal(`
      <h2 id="dialog-title">${again ? '引き継ぎパスワードを再発行' : '引き継ぎコードを発行'}</h2>
      <p>別の端末でこのデータを続けるための ID とパスワードを${again ? '作り直します。<b>前のパスワードは使えなくなります。</b>' : '発行します。'}</p>
      <p class="muted" style="font-size:.85rem">パスワードはこのあと一度だけ表示します。スクリーンショットやメモで保存してください。</p>
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn primary" data-act="cloud-issue-go">発行する</button>
      </div>`);
  }
  async function doIssue(button) {
    button.disabled = true;
    try {
      const { id, password } = await Cloud().issueTransfer();
      track('transfer_issue');
      showModal(`
        <h2 id="dialog-title">引き継ぎコード</h2>
        <p>別の端末で「設定 → 引き継ぎコードで復元」に入力してください。</p>
        <div class="card" style="user-select:text;font-variant-numeric:tabular-nums">
          <div class="muted" style="font-size:.8rem">ID</div><div style="font-size:1.3rem;font-weight:800;letter-spacing:.05em">${esc(id)}</div>
          <div class="muted" style="font-size:.8rem;margin-top:.6rem">パスワード</div><div style="font-size:1.3rem;font-weight:800;letter-spacing:.05em">${esc(password)}</div>
        </div>
        <p class="muted" style="font-size:.85rem"><b>パスワードはもう表示できません。</b>忘れたときは、この端末で再発行できます。</p>
        <div class="modal-actions"><button class="btn primary" data-act="modal-close">保存した</button></div>`);
    } catch (err) {
      button.disabled = false;
      toast(`発行できませんでした：${Cloud().errorText(err)}`, 'warn');
    }
  }
  function confirmRestore() {
    showModal(`
      <h2 id="dialog-title">引き継ぎコードで復元</h2>
      <p>発行した ID とパスワードを入力してください。<b>この端末の今のデータは、引き継いだデータに置き換わります。</b></p>
      <label class="muted" style="font-size:.85rem" for="tf-id">ID</label>
      <input id="tf-id" class="field" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XX" style="width:100%;margin-bottom:.6rem">
      <label class="muted" style="font-size:.85rem" for="tf-pw">パスワード</label>
      <input id="tf-pw" class="field" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" style="width:100%">
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn primary" data-act="cloud-restore-go">復元する</button>
      </div>`);
  }
  async function doRestore(button) {
    const id = $('#tf-id').value, password = $('#tf-pw').value;
    if (!id.trim() || !password.trim()) { toast('ID とパスワードを入力してください。', 'warn'); return; }
    button.disabled = true;
    button.textContent = '復元しています…';
    try {
      stopDraw();
      await Cloud().restoreWithTransfer(id, password);
      track('transfer_restore');
      toast('データを引き継ぎました。');
      location.reload();
    } catch (err) {
      button.disabled = false;
      button.textContent = '復元する';
      toast(`復元できませんでした：${Cloud().errorText(err)}`, 'warn');
    }
  }

  function confirmReset() {
    showModal(`
      <h2>すべてのデータを消去</h2>
      <p>日記・AIレポート・所持金・履歴・実績・パス・スキンなど、<b>すべてのデータが消えます。元に戻せません。</b></p>
      <div class="modal-actions">
        <button class="btn" data-act="modal-close">キャンセル</button>
        <button class="btn danger" data-act="do-reset">消去する</button>
      </div>
    `);
  }


  const aiReady = document.querySelector('meta[name="analysis"]').content === 'ready';
  let analysisRequest = null;
  let analysisError = '';
  let diaryDate = today();
  let byDay = false;

  function diaryView() {
    const draws = S.plays.filter(p => jstDate(p.at) === diaryDate)
      .map(p => ({ ...p, name: LOTTOS[p.type].name }));
    return Journal.editor(diaryDate, S.diary, today(), draws);
  }

  function openDiary(day) {
    if (!day || day > today() || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    go('diary', day);
  }

  function updateDiary(day, entry) {
    const previous = S.diary[day];
    const hasContent = entry.mood || entry.activities?.length || entry.strategies?.length || entry.memo?.trim();
    if (hasContent) S.diary[day] = entry;
    else delete S.diary[day];
    if (!previous && hasContent) track('diary_create', { mood: entry.mood || undefined, past_day: day === today() ? 0 : 1 });
    const oldReport = S.ai.report;
    if (previous && (!hasContent || S.ai.notes && previous.memo !== entry.memo)) S.ai.report = null;
    S.ai.changed = true;
    if (!save()) {
      if (previous) S.diary[day] = previous;
      else delete S.diary[day];
      S.ai.report = oldReport;
      return false;
    }
    cancelAnalysis();
    return true;
  }

  function selectTag(day, field, value) {
    const entry = { ...S.diary[day] };
    if (field === 'mood') entry.mood = entry.mood === value ? '' : value;
    else {
      const tags = new Set(entry[field]);
      if (tags.has(value)) tags.delete(value);
      else tags.add(value);
      entry[field] = [...tags];
    }
    if (!updateDiary(day, entry)) return;
    render();
    const selector = field === 'mood' ? '.mood' : `[data-field="${field}"]`;
    $(`${selector}[data-value="${value}"]`)?.focus({ preventScroll: true });
  }

  function analysisData() {
    const first = jstDate(Date.now() - 29 * DAY);
    const last = today();
    const draws = S.plays.map(p => ({ ...p, day: jstDate(p.at), name: LOTTOS[p.type].name }))
      .filter(p => p.day >= first && p.day <= last);
    return Journal.summarize(draws, S.diary, S.ai.notes);
  }

  function analysisView() {
    return Journal.analysis(analysisData(), S.ai, aiReady, !!analysisRequest, analysisError, byDay);
  }

  function cancelAnalysis() {
    analysisRequest?.abort();
    analysisRequest = null;
    analysisError = '';
  }

  async function analyze(data) {
    if (!aiReady || !data.tickets || analysisRequest) return;
    const request = new AbortController();
    analysisRequest = request;
    analysisError = '';
    if (view === 'analysis') render();
    const deadline = setTimeout(() => request.abort(), 45000);
    try {
      const response = await fetch('api/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: request.signal,
      });
      if (!response.ok) throw new Error(String(response.status));
      const { text } = await response.json();
      if (analysisRequest !== request) return;
      if (typeof text !== 'string' || !text.trim()) throw new Error('empty');
      S.ai.report = { text, days: data.days, date: today() };
      S.ai.lastRun = Date.now();
      S.ai.changed = false;
      track('ai_analysis', { result: 'success', days: data.days });
      if (save() && view !== 'analysis') toast('AIレポートができました。', 'good');
    } catch (error) {
      if (analysisRequest !== request) return;
      track('ai_analysis', { result: error.message === '429' ? 'limit' : 'error' });
      analysisError = error.message === '429' ? '利用上限に達しました。時間をおいて再試行してください。' :
        'AI分析が完了しませんでした。通信とサーバーの設定をご確認ください。';
      if (view !== 'analysis') toast(analysisError, 'warn');
    } finally {
      clearTimeout(deadline);
      if (analysisRequest === request) {
        analysisRequest = null;
        if (view === 'analysis' || view === 'home') render();
      }
    }
  }

  function weeklyAnalysis() {
    const ai = S.ai;
    if (!aiReady || !ai.weekly || !ai.changed || analysisRequest || S.pending) return;
    const now = Date.now();
    if (now - ai.lastRun < 7 * DAY || now - ai.lastAttempt < DAY) return;
    const data = analysisData();
    if (!data.tickets) return;
    ai.lastAttempt = now;
    if (save()) analyze(data);
  }

  document.addEventListener('input', e => {
    if (e.target.id !== 'memo') return;
    const entry = { ...S.diary[diaryDate], memo: e.target.value };
    const saved = updateDiary(diaryDate, entry);
    $('#save-state').textContent = saved ? (S.diary[diaryDate] ? '保存済み' : '未記入') : '保存できませんでした';
    $('[data-act="diary-remove"]').hidden = !S.diary[diaryDate];
  });

  // Studio は抽選条件を変更しない、外観と記録のオプション。
  const STUDIO_PRODUCT = 'com.doyle.atalotto.studio.monthly';
  const studioPlugin = () => window.Capacitor?.Plugins?.AtalottoStudio;
  let studioActive = false;
  let studioTheme = localStorage.getItem('atalotto.studio.theme') !== 'off';
  let studioProduct = null;
  let studioLoading = false;
  let studioBusy = false;
  let welcomeStep = 0;
  function saveStudioTheme() { localStorage.setItem('atalotto.studio.theme', studioTheme ? 'on' : 'off'); }
  async function refreshStudio() {
    const plugin = studioPlugin();
    if (!plugin) return;
    try {
      const result = await plugin.status();
      studioActive = result.active === true;
      if (view === 'studio' || view === 'home') render();
    } catch { /* StoreKit が利用できないときは無料版を維持 */ }
  }
  async function loadStudioProduct() {
    const plugin = studioPlugin();
    if (!plugin || studioProduct || studioLoading) return;
    studioLoading = true;
    try { studioProduct = await plugin.product({ id: STUDIO_PRODUCT }); }
    catch { studioProduct = { unavailable: true }; }
    finally {
      studioLoading = false;
      if (view === 'studio') {
        $('#main').innerHTML = studioView();
      }
    }
  }
  function studioView() {
    const available = !!studioPlugin();
    const price = studioProduct?.price;
    return `<div class="home-intro"><div><span class="eyebrow"><i></i> MEMBERSHIP</span>
      <h1>アタロット Studio</h1><p>自分らしい見た目と、記録の持ち出し。</p></div></div>
      <section class="studio-banner"><span class="hero-kicker">ATALOTTO STUDIO</span>
        <h2>あなたの記録を、<br>もっと自由に。</h2><p>抽選の確率や当選額は変わりません。</p><div class="studio-sphere" aria-hidden="true">✦</div></section>
      <section class="card studio-benefits"><h2>Studio でできること</h2>
        <div><b>✦　オーロラテーマ</b><p>ホームを特別なカラーに切り替えられます。</p></div>
        <div><b>↗　参加記録の CSV 書き出し</b><p>端末に残っている参加履歴を表計算ソフトで振り返れます。</p></div>
        ${studioActive ? `<div class="row"><button class="btn primary" data-act="studio-theme">${studioTheme ? 'テーマを標準に戻す' : 'テーマを適用'}</button>
          <button class="btn" data-act="studio-export">CSV を書き出す</button></div>` :
          `<p class="muted">${available ? price ? `月額 ${esc(price)}・自動更新` : studioLoading ? '料金を取得しています…' : '現在、商品情報を取得できません。' : '購入は iOS アプリで利用できます。'}</p>
          <div class="row"><button class="btn primary" data-act="studio-buy" ${!price || studioBusy ? 'disabled' : ''}>月額プランを確認</button>
          <button class="btn" data-act="nav" data-view="home">無料版を使う</button></div>`}
        ${available ? `<button class="text-btn" data-act="studio-restore" ${studioBusy ? 'disabled' : ''}>購入を復元</button>` : ''}
        <small>月額プランは Apple のサブスクリプションです。更新や解約は Apple のサブスクリプション設定から行えます。</small>
        ${available ? '<button class="text-btn" data-act="studio-manage">サブスクリプションを管理</button>' : ''}
        ${available && studioProduct?.unavailable ? '<button class="text-btn" data-act="studio-retry">料金を再取得</button>' : ''}
        <button class="text-btn" data-act="studio-terms">プランの利用条件</button>
      </section>`;
  }
  async function purchaseStudio() {
    if (!studioPlugin() || !studioProduct?.price || studioBusy) return;
    studioBusy = true;
    track('studio_purchase_started');
    try {
      const r = await studioPlugin().purchase({ id: STUDIO_PRODUCT });
      if (r.active) { studioActive = true; track('studio_purchase_completed'); toast('Studio が有効になりました。'); }
      else toast('購入は完了していません。');
    } catch { toast('購入を完了できませんでした。', 'warn'); }
    finally { studioBusy = false; if (view === 'studio') render(); }
  }
  async function restoreStudio() {
    if (!studioPlugin() || studioBusy) return;
    studioBusy = true;
    try {
      const r = await studioPlugin().restore();
      studioActive = r.active === true;
      toast(studioActive ? '購入を復元しました。' : '有効な Studio の購入はありません。');
    } catch { toast('購入を復元できませんでした。', 'warn'); }
    finally { studioBusy = false; if (view === 'studio') render(); }
  }
  async function exportStudio() {
    if (!studioActive) return;
    const rows = [['日時','種類','口数','購入額','当選額'], ...S.plays.map(p =>
      [new Date(p.at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }), LOTTOS[p.type]?.name || '', p.lines.length, p.cost || 0, p.win || 0])];
    const csv = '\uFEFF' + rows.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    try {
      if (studioPlugin()) await studioPlugin().shareCSV({ csv });
      else {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a'); a.href = url; a.download = 'atalotto-records.csv'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch { toast('書き出しを完了できませんでした。', 'warn'); }
  }
  function drawWelcome() {
    const d = $('#welcome');
    d.innerHTML = welcomeStep === 0 ? `<div class="welcome-art"><span>✦</span></div>
      <div class="welcome-copy"><span class="eyebrow"><i></i> WELCOME · 1 / 2</span>
      <h2 id="welcome-title">数字を選ぶ楽しさを、<br>毎日の小さな遊びに。</h2>
      <p>ロトの数字選びから抽選、日記まで。仮想のお金で自由に体験できます。</p>
      <button class="btn primary" data-act="welcome-next">はじめる →</button>
      <button class="text-btn" data-act="welcome-finish">スキップしてホームへ</button>
      <button class="text-btn" data-act="welcome-restore">引き継ぎコードでログイン</button></div>` :
      `<div class="welcome-copy"><span class="eyebrow"><i></i> GUIDE · 2 / 2</span>
      <h2 id="welcome-title">遊び方はかんたん</h2>
      <ol><li>ロトの種類を選ぶ</li><li>数字を選ぶか、クイックピックを使う</li><li>仮想円で参加して抽選を見る</li></ol>
      <p>実際の宝くじの購入・換金はできません。日記と記録は無料で使えます。</p>
      <button class="btn primary" data-act="welcome-finish">ホームへ進む</button>
      <button class="text-btn" data-act="welcome-restore">引き継ぎコードでログイン</button></div>`;
  }
  function finishWelcome() {
    localStorage.setItem('atalotto.welcome.v1', 'done');
    if ($('#welcome').open) $('#welcome').close();
  }
  // ローカル通知は iOS の許可と端末設定に合わせて管理する。
  const reminderPlugin = () => window.Capacitor?.Plugins?.AtalottoStudio;
  let reminderState = null;
  let reminderBusy = false;
  let reminderQueue = Promise.resolve();
  function reminderSettingsHTML() {
    if (!reminderPlugin()) return '<div class="setting"><div><b>ログイン通知</b><br><small>通知は iOS アプリで設定できます。</small></div></div>';
    const denied = reminderState?.authorization === 'denied';
    return `<div class="reminder-heading"><b>ログイン通知</b><small>日本時間で通知します。いつでも変更できます。</small></div>
      ${[['morning','朝の通知','毎朝 9:00 に今日のボーナスをお知らせ'],['noon','昼のリマインド','未ログインの日は 12:15 にお知らせ']].map(([key,label,desc]) =>
        `<div class="setting"><div><b>${label}</b><br><small>${desc}</small></div>
          <label class="switch"><input type="checkbox" data-reminder="${key}" aria-label="${label}" ${reminderState?.[key] ? 'checked' : ''} ${reminderBusy || !reminderState || denied ? 'disabled' : ''}><span></span></label></div>`).join('')}
      ${denied ? '<button class="btn small" data-act="reminder-settings">iPhone の通知設定を開く</button>' : ''}
      <small>アプリを開いた日に予定を更新します。通知には iPhone の許可が必要です。</small>`;
  }
  function paintReminders() {
    const el = $('[data-reminder-settings]');
    if (el) el.innerHTML = reminderSettingsHTML();
  }
  async function readReminders() {
    const plugin = reminderPlugin();
    if (!plugin) return;
    try { reminderState = await plugin.reminderStatus(); } catch { reminderState = null; }
    paintReminders();
  }
  function syncReminders() {
    const plugin = reminderPlugin();
    if (!plugin) return;
    reminderQueue = reminderQueue.catch(() => {}).then(() => plugin.syncReminders({ lastBonusDate: S.lastBonusDate || '' })).catch(() => {});
  }
  async function changeReminder(key, enabled) {
    if (!['morning', 'noon'].includes(key) || reminderBusy || !reminderState) return;
    reminderBusy = true;
    const options = { morning: !!reminderState.morning, noon: !!reminderState.noon, lastBonusDate: S.lastBonusDate || '' };
    options[key] = enabled;
    paintReminders();
    try {
      await reminderQueue;
      reminderState = await reminderPlugin().setReminders(options);
      if (reminderState.authorization === 'denied') toast('通知が許可されていません。iPhone の設定から変更できます。', 'warn');
      else toast('通知設定を更新しました。');
    } catch { toast('通知設定を更新できませんでした。', 'warn'); await readReminders(); }
    finally { reminderBusy = false; paintReminders(); }
  }
  const VIEWS = {
    diary: diaryView, analysis: analysisView, studio: studioView,
    home: homeView, play: playView, draw: drawView, result: resultView, shop: shopView,
    records: recordsView, history: historyView, achievements: achievementsView, help: helpView, settings: settingsView,
  };
  const AFTER = { draw: startDraw, records: bindChart };

  // =====================================================================
  // 当選演出（紙吹雪・花火）
  // =====================================================================
  function playFx(kind, rank) {
    const c = $('#fx');
    const dpr = window.devicePixelRatio || 1;
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    const colors = ['#f2b631', '#2469e8', '#db3b57', '#008b67', '#ee7fac', '#9887ef', '#ffffff'];
    const parts = [];
    const dur = rank <= 3 ? 5000 : 3000;
    const start = performance.now();
    let nextBurst = 0;
    const burst = () => {
      const x = W * (0.2 + Math.random() * 0.6), y = H * (0.15 + Math.random() * 0.35);
      const col = colors[randInt(colors.length)];
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 220;
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.4, age: 0, col, size: 2.5, type: 'spark' });
      }
    };
    if (kind === 'fx-confetti') {
      for (let i = 0; i < 180; i++) {
        parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 160,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, life: 99, age: 0, col: colors[randInt(colors.length)], size: 6 + Math.random() * 6, type: 'paper' });
      }
    }
    let last = start;
    const frame = ts => {
      const t = ts - start, dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      ctx.clearRect(0, 0, W, H);
      if (kind === 'fx-fireworks' && t < dur - 1200 && t >= nextBurst) { burst(); nextBurst = t + 450; }
      for (const p of parts) {
        p.age += dt;
        if (p.type === 'spark') { p.vy += 120 * dt; p.vx *= 0.985; p.vy *= 0.985; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        const alpha = p.type === 'spark' ? Math.max(0, 1 - p.age / p.life) : Math.min(1, (dur - t) / 800);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.col;
        if (p.type === 'paper') {
          p.rot += p.vr * dt;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (t < dur) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(frame);
  }

  // =====================================================================
  // 操作の受け付け
  // =====================================================================
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t) {
      if (e.target.id === 'modal') closeModal();
      return;
    }
    const act = t.dataset.act;
    const L = LOTTOS[sel.type];
    switch (act) {
      case 'daily-reminders':
        closeModal(); go('settings'); $('[data-reminder-settings]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
      case 'reminder-settings':
        reminderPlugin()?.openNotificationSettings().catch(() => toast('設定を開けませんでした。', 'warn')); break;
      case 'welcome-open':
        welcomeStep = 0; drawWelcome(); $('#welcome').showModal(); break;
      case 'welcome-next':
        track('welcome_step', { step: 2 });
        welcomeStep = 1; drawWelcome(); break;
      case 'welcome-finish':
        track('welcome_complete', { step: welcomeStep + 1 });
        finishWelcome(); break;
      case 'welcome-restore':
        finishWelcome(); if (Cloud()?.status().enabled) confirmRestore(); else toast('引き継ぎは現在利用できません。', 'warn'); break;
      case 'studio-buy':
        purchaseStudio(); break;
      case 'studio-restore':
        restoreStudio(); break;
      case 'studio-retry':
        studioProduct = null; render(); break;
      case 'studio-terms':
        showModal(`<h2 id="dialog-title">Studio の利用条件</h2>
          <p>Studio は月額の自動更新サブスクリプションです。料金は購入確認画面で表示され、更新時に Apple Account に請求されます。</p>
          <p>更新の管理や解約は Apple のサブスクリプション設定から行えます。解約後も支払済み期間の終了までは利用できます。</p>
          <div class="modal-actions"><button class="btn primary" data-act="modal-close">閉じる</button></div>`); break;
      case 'studio-manage':
        studioPlugin()?.manage().catch(() => toast('設定を開けませんでした。', 'warn')); break;
      case 'studio-theme':
        if (studioActive) { studioTheme = !studioTheme; saveStudioTheme(); render(); } break;
      case 'studio-export':
        exportStudio(); break;
      case 'bonus':
        loginDetails();
        break;
      case 'diary-day':
        openDiary(t.dataset.day);
        break;
      case 'move-day':
        openDiary(new Date(Date.parse(diaryDate) + Number(t.dataset.step) * DAY).toISOString().slice(0, 10));
        break;
      case 'home-mood':
        selectTag(today(), 'mood', t.dataset.value);
        break;
      case 'mood':
      case 'diary-chip':
        selectTag(diaryDate, t.dataset.field || 'mood', t.dataset.value);
        break;
      case 'diary-remove':
        showModal(`<h2>この日の日記を削除しますか？</h2>
          <p>${diaryDate} の気分・タグ・メモとAIレポートを削除します。抽選結果は残ります。</p>
          <div class="modal-actions"><button class="btn" data-act="modal-close">キャンセル</button>
          <button class="btn danger" data-act="diary-delete">削除する</button></div>`);
        break;
      case 'diary-delete':
        closeModal();
        if (updateDiary(diaryDate, {})) render();
        break;
      case 'unit':
        byDay = t.dataset.unit === 'day';
        render();
        $(`[data-unit="${t.dataset.unit}"]`).focus({ preventScroll: true });
        break;
      case 'analyze':
        showModal(`<h2>AIで分析しますか？</h2>
          <p>直近30日間の気分・行動・買い方と当選結果の集計を OpenAI に送信します。API 利用料がかかります。</p>
          <p class="notice">${S.ai.notes ? '参加日のメモ本文も送信します。' : 'メモ本文は端末内に残ります。'}</p>
          <div class="modal-actions"><button class="btn" data-act="modal-close">キャンセル</button>
          <button class="btn primary" data-act="run-analysis">送信して分析</button></div>`);
        break;
      case 'run-analysis':
        closeModal();
        analyze(analysisData());
        break;
      case 'clear-report':
        cancelAnalysis();
        S.ai.report = null;
        save();
        render();
        break;
      case 'back':
        goBack();
        break;
      case 'nav':
        closeModal();
        go(t.dataset.view);
        break;
      case 'modal-close':
        closeModal();
        break;
      case 'start-play':
        setType(t.dataset.type);
        go('play');
        break;
      case 'play-type':
        setType(t.dataset.type);
        render();
        break;
      case 'num': {
        const n = +t.dataset.n;
        const cur = sel.lines[sel.active];
        if (selectionMethods.has(cur)) selectionMethods.set(cur, 'edited');
        const i = cur.indexOf(n);
        if (i >= 0) cur.splice(i, 1);
        else if (cur.length < L.pick) cur.push(n);
        // 1口分そろったら、次の未完成の口へ自動で移る
        if (cur.length === L.pick) {
          const next = sel.lines.findIndex(l => l.length < L.pick);
          if (next >= 0) sel.active = next;
        }
        render();
        break;
      }
      case 'line-select':
        sel.active = +t.dataset.i;
        render();
        break;
      case 'line-qp':
        e.stopPropagation();
        sel.lines[+t.dataset.i] = automaticLine(L);
        render();
        break;
      case 'line-del': {
        e.stopPropagation();
        const i = +t.dataset.i;
        sel.lines.splice(i, 1);
        if (sel.active >= sel.lines.length) sel.active = sel.lines.length - 1;
        render();
        break;
      }
      case 'line-add':
        if (sel.lines.length < MAX_LINES) { sel.lines.push([]); sel.active = sel.lines.length - 1; }
        render();
        break;
      case 'line-clear':
        sel.lines[sel.active] = [];
        render();
        break;
      case 'qp-all':
        sel.lines = sel.lines.map(() => automaticLine(L));
        render();
        break;
      case 'fill-qp':
        sel.lines = Array.from({ length: MAX_LINES }, () => automaticLine(L));
        sel.active = 0;
        render();
        break;
      case 'open-confirm':
        openConfirm();
        break;
      case 'do-buy':
        doBuy();
        break;
      case 'skip':
        if (S.pending) track('draw_skip', { lottery: S.pending.type });
        Sound.ensure();
        finishDraw();
        break;
      case 'show-play':
        go('result', t.dataset.id);
        break;
      case 'buy-pass':
        confirmPass();
        break;
      case 'do-buy-pass':
        doBuyPass();
        break;
      case 'skin-buy':
        confirmSkin(t.dataset.id);
        break;
      case 'do-buy-skin':
        doBuySkin(t.dataset.id);
        break;
      case 'skin-equip': {
        const k = SKINS.find(x => x.id === t.dataset.id);
        if (k && S.skins.owned.includes(k.id)) { S.skins[k.slot] = k.id; save(); render(); }
        break;
      }
      case 'reset':
        confirmReset();
        break;
      case 'cloud-issue':
        if (Cloud()) confirmIssue();
        break;
      case 'cloud-issue-go':
        doIssue(t);
        break;
      case 'cloud-restore':
        if (Cloud() && Cloud().status().enabled) confirmRestore();
        else toast('クラウドバックアップは準備中です。', 'warn');
        break;
      case 'cloud-restore-go':
        doRestore(t);
        break;
      case 'do-reset':
        closeModal();
        stopDraw();
        localStorage.removeItem(STORAGE_KEY);
        if (window.AtalottoStore) window.AtalottoStore.clear();
        if (Cloud()) Cloud().resetCloud();
        track('data_reset');
        cancelAnalysis();
        S = defaultState();
        clearTicket();
        checkDaily();
        go('home');
        break;
      default:
        break;
    }
  });

  document.addEventListener('change', e => {
    if (e.target.dataset.reminder) {
      changeReminder(e.target.dataset.reminder, e.target.checked);
      return;
    }
    if (e.target.id === 'diary-date') {
      if (e.target.validity.valid && e.target.value) openDiary(e.target.value);
      else e.target.value = diaryDate;
      return;
    }
    const field = e.target.dataset.ai;
    if (field) {
      S.ai[field] = e.target.checked;
      if (field === 'weekly' && S.ai.weekly) S.ai.lastRun = Date.now();
      if (field === 'notes') {
        S.ai.changed = true;
        if (!S.ai.notes) S.ai.report = null;
      }
      save();
      render();
      return;
    }
    const key = e.target.dataset.setting;
    if (!key) return;
    if (key === 'analytics') {
      if (window.AtalottoAnalytics) {
        if (!e.target.checked) track('analytics_opt_out');
        window.AtalottoAnalytics.setEnabled(e.target.checked);
      }
      toast(e.target.checked ? '利用状況の分析をオンにしました。' : '利用状況の分析をオフにしました。');
      return;
    }
    track('setting_change', { setting: key, value: String(key === 'dailyLimit' ? e.target.value : e.target.checked) });
    if (key === 'dailyLimit') {
      const v = Math.max(0, Math.min(100, Math.floor(+e.target.value || 0)));
      S.settings.dailyLimit = v;
      e.target.value = v;
    } else {
      S.settings[key] = e.target.checked;
      if (key === 'sound' && e.target.checked) { Sound.ensure(); Sound.pop(); }
    }
    save();
    toast('設定を保存しました。');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#modal').open) closeModal();
  });

  // =====================================================================
  // 毎秒の更新
  // =====================================================================
  setInterval(() => {
    const now = Date.now();
    if (jstDate(now) !== lastDayChecked) {
      checkDaily();
      if (view !== 'draw') render();
      syncReminders();
      weeklyAnalysis();
    }
    if (now > S.lastSeen) S.lastSeen = now;
    renderHeader();
    $$('[data-live="eligibility"]').forEach(el => { el.innerHTML = eligibilityHTML(); });
    presentDailyBonus();
    checkRest(now);
  }, 1000);
  // Every action saves immediately. Avoid overwriting newer entries when another tab closes.
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    const previous = S;
    S = load();
    const diaryChanged = JSON.stringify(S.diary) !== JSON.stringify(previous.diary);
    if (S.ai.lastAttempt !== previous.ai.lastAttempt || (!S.ai.weekly && previous.ai.weekly) ||
        S.ai.notes !== previous.ai.notes || diaryChanged) {
      cancelAnalysis();
    }
    if (view === 'draw' && previous.pending?.id === S.pending?.id) return;
    if (view === 'draw') {
      stopDraw();
      backStack.length = 0;
      view = 'home';
      viewParam = null;
    }
    const editing = view === 'diary' && document.activeElement?.id === 'memo';
    if (editing && !diaryChanged && previous.plays[0]?.id === S.plays[0]?.id) return;
    const memo = editing ? $('#memo') : null;
    if ($('#modal').open) closeModal();
    render();
    if (memo && memo.value === $('#memo').value) {
      $('#memo').focus({ preventScroll: true });
      $('#memo').setSelectionRange(memo.selectionStart, memo.selectionEnd);
    }
  });

  // =====================================================================
  // 起動
  // =====================================================================
  if (S.pending) {
    // 演出中に閉じた場合は、保存済みの結果で精算する（結果は購入時に決まっている）
    const p = settle();
    view = 'result';
    viewParam = p.id;
    toast('前回の抽選結果を表示しています。');
  }
  checkDaily();
  render();
  refreshStudio();
  readReminders();
  syncReminders();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshStudio(); });
  if (!localStorage.getItem('atalotto.welcome.v1') && !S.stats.plays && view === 'home') {
    drawWelcome(); $('#welcome').showModal();
    $('#welcome').addEventListener('cancel', () => finishWelcome());
  }
  presentDailyBonus();
  trackScreen(view);
  weeklyAnalysis();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (jstDate(Date.now()) !== lastDayChecked) { checkDaily(); if (view !== 'draw') render(); }
      syncReminders();
      readReminders();
      presentDailyBonus();
      weeklyAnalysis();
    }
  });
})();
