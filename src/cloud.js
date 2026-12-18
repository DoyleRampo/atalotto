// クラウドバックアップと引き継ぎ（Firebase Authentication + Cloud Firestore）。
// npm run build:cloud で js/cloud.js にまとめる（Web 版はそのファイルを読み込む）。
//
// 方針
// - データの正本は端末（localStorage / iOS は Preferences も）。クラウドはバックアップ。
//   通信できなくてもアプリはそのまま動き、つながったときに追いつく。
// - ユーザー登録なしで匿名ログインし、自分の uid の下だけを読み書きする（firestore.rules）。
// - 書き込み回数を抑えるため、変わった部分だけを数秒まとめて 1 回のバッチで送る。
//
// Firestore の構成
//   users/{uid}                    状態（所持金・統計・実績・設定など）と、一覧用の要約
//   users/{uid}/plays/{playId}     抽選 1 回 = 1 ドキュメント（作成後は変更しない）
//   users/{uid}/ledger/{YYYY-MM}   入出金をひと月ごとにまとめて追記
//   users/{uid}/diary/{YYYY-MM-DD} 日記 1 日 = 1 ドキュメント
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence,
  onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut,
  EmailAuthProvider, linkWithCredential, updatePassword, connectAuthEmulator,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection, query, orderBy, limit,
  writeBatch, arrayUnion, serverTimestamp,
} from 'firebase/firestore/lite';

const STORAGE_KEY = 'lotoPractice.v1';
const META_KEY = 'lotoPractice.cloud';
const SCHEMA = 1;
const PUSH_DELAY = 4000;
const BATCH_LIMIT = 400; // Firestore の上限は 500
const RESTORE_PLAYS = 300; // app.js が端末に残す件数と同じ
const RESTORE_LEDGER = 1000;
const RESTORE_LEDGER_MONTHS = 12;
const RESTORE_DIARY = 1000;
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 見間違えやすい 0/O・1/I は使わない
const HOUR = 3600e3;
const jstDate = ms => new Date(ms + 9 * HOUR).toISOString().slice(0, 10);

const config = window.ATALOTTO_FIREBASE;
const params = new URLSearchParams(location.search);
const emulatorHost = params.get('emulator') === '1' ? (params.get('emulatorHost') || location.hostname || 'localhost') : null;
const cap = window.Capacitor;
const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());

const status = {
  enabled: !!(config || emulatorHost),
  signedIn: false,
  uid: null,
  syncing: false,
  lastSyncAt: 0,
  error: '',
  transferId: null,
};

// ---------------------------------------------------------------------
// 端末側の記録（何をどこまで送ったか）
// ---------------------------------------------------------------------
function loadMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { return {}; }
}
function saveMeta(meta) {
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* 送れなかった分は次回送る */ }
}
function freshMeta(uid) {
  return { uid, pushedPlayAt: 0, pushedLedgerT: 0, coreHash: '', diary: {}, lastSyncAt: 0, transferId: null };
}
// FNV-1a（変更があったかを見るだけ）
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16) + ':' + text.length;
}

function readState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}
function splitState(state) {
  const { plays = [], ledger = [], diary = {}, ...core } = state;
  return { core, plays, ledger, diary };
}
function summaryOf(state) {
  const st = state.stats || {};
  return {
    money: state.money || 0,
    streak: state.streak || 0,
    loginDays: state.loginDays || 0,
    plays: st.plays || 0,
    tickets: st.tickets || 0,
    spent: st.spent || 0,
    won: st.won || 0,
    bestWin: st.bestWin || 0,
    bestRank: st.bestRank || 0,
    passUntil: state.passUntil || 0,
    lastSeen: state.lastSeen || 0,
  };
}
function playDoc(p) {
  return { at: p.at, type: p.type, lines: p.lines.length, win: p.win || 0, best: p.best || 0, cost: p.cost || 0, json: JSON.stringify(p) };
}

// ---------------------------------------------------------------------
// Firebase
// ---------------------------------------------------------------------
let app, auth, db;
let ready = null;
let suspended = false;
let timer = null;
let running = null;
let again = false;

function emit() {
  status.syncing = !!running;
  window.dispatchEvent(new CustomEvent('atalotto:cloud', { detail: { ...status } }));
}

function init() {
  if (!status.enabled) return Promise.resolve(false);
  if (ready) return ready;
  ready = new Promise(resolve => {
    try {
      const options = config || { apiKey: 'demo-key', projectId: 'demo-atalotto', appId: 'demo' };
      app = initializeApp(options);
      // iOS の WebView でも確実に動く保存方法を順に試す
      auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] });
      db = getFirestore(app);
      if (emulatorHost) {
        connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
        connectFirestoreEmulator(db, emulatorHost, 8080);
      }
    } catch (e) {
      status.enabled = false;
      status.error = '初期化に失敗しました';
      emit();
      resolve(false);
      return;
    }
    onAuthStateChanged(auth, user => {
      status.signedIn = !!user;
      status.uid = user ? user.uid : null;
      if (user) {
        const meta = loadMeta();
        if (meta.uid !== user.uid) saveMeta({ ...freshMeta(user.uid), transferId: transferIdOf(user) });
        status.transferId = transferIdOf(user) || loadMeta().transferId || null;
        status.lastSyncAt = loadMeta().lastSyncAt || 0;
      }
      emit();
      if (user && !suspended) schedule(0);
    });
    // 保存済みのログイン状態を読み終えてから、まだなら匿名でログインする
    auth.authStateReady().then(() => (suspended ? null : ensureSignedIn())).then(() => resolve(true), () => resolve(true));
  });
  return ready;
}

let signingIn = null;
function ensureSignedIn() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!signingIn) {
    signingIn = signInAnonymously(auth)
      .then(cred => cred.user, e => { status.error = errorText(e); emit(); return null; })
      .finally(() => { signingIn = null; });
  }
  return signingIn;
}

function transferIdOf(user) {
  const info = user && user.providerData.find(p => p.providerId === 'password');
  return info && info.email ? info.email.split('@')[0].toUpperCase() : null;
}

// ---------------------------------------------------------------------
// 送信（端末 → クラウド）
// ---------------------------------------------------------------------
function schedule(delay = PUSH_DELAY) {
  if (!status.enabled || suspended) return;
  clearTimeout(timer);
  timer = setTimeout(() => { sync(); }, delay);
}

async function sync() {
  if (running) { again = true; return running; }
  running = (async () => {
    emit();
    try {
      await init();
      const user = auth.currentUser || await ensureSignedIn();
      if (!user || suspended) return;
      await push(user.uid);
      status.error = '';
    } catch (e) {
      status.error = errorText(e);
    }
  })();
  try { await running; } finally {
    running = null;
    emit();
    if (again) { again = false; schedule(1000); }
  }
}

async function push(uid) {
  const state = readState();
  if (!state) return;
  let meta = loadMeta();
  if (meta.uid !== uid) meta = freshMeta(uid);
  const { core, plays, ledger, diary } = splitState(state);
  const ops = []; // [kind, ref, data, options]
  const userRef = doc(db, 'users', uid);

  const coreJson = JSON.stringify(core);
  const coreHash = hash(coreJson);
  if (coreHash !== meta.coreHash) {
    ops.push(['set', userRef, {
      state: coreJson,
      summary: summaryOf(state),
      meta: { schema: SCHEMA, platform: native ? 'ios' : 'web', clientUpdatedAt: Date.now(), updatedAt: serverTimestamp() },
    }]);
  }

  const newPlays = plays.filter(p => p && p.id && p.at > meta.pushedPlayAt);
  for (const p of newPlays) ops.push(['set', doc(db, 'users', uid, 'plays', p.id), playDoc(p)]);

  const newEntries = ledger.filter(e => e && e.t > meta.pushedLedgerT);
  const byMonth = {};
  for (const e of newEntries) (byMonth[jstDate(e.t).slice(0, 7)] ||= []).push(e);
  for (const [month, entries] of Object.entries(byMonth)) {
    ops.push(['set', doc(db, 'users', uid, 'ledger', month), { month, entries: arrayUnion(...entries) }, { merge: true }]);
  }

  const diaryHashes = {};
  for (const [day, entry] of Object.entries(diary)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const json = JSON.stringify(entry);
    diaryHashes[day] = hash(json);
    if (meta.diary[day] !== diaryHashes[day]) ops.push(['set', doc(db, 'users', uid, 'diary', day), { day, json }]);
  }
  for (const day of Object.keys(meta.diary)) {
    if (!diaryHashes[day]) ops.push(['delete', doc(db, 'users', uid, 'diary', day)]);
  }

  if (!ops.length) return;
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const [kind, ref, data, options] of ops.slice(i, i + BATCH_LIMIT)) {
      if (kind === 'delete') batch.delete(ref);
      else batch.set(ref, data, options || {});
    }
    await batch.commit();
  }
  meta = {
    ...meta,
    uid,
    coreHash,
    pushedPlayAt: Math.max(meta.pushedPlayAt, ...newPlays.map(p => p.at)),
    pushedLedgerT: Math.max(meta.pushedLedgerT, ...newEntries.map(e => e.t)),
    diary: diaryHashes,
    lastSyncAt: Date.now(),
  };
  saveMeta(meta);
  status.lastSyncAt = meta.lastSyncAt;
}

// ---------------------------------------------------------------------
// 復元（クラウド → 端末）
// ---------------------------------------------------------------------
async function pull(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const state = JSON.parse(snap.data().state);

  const playSnap = await getDocs(query(collection(db, 'users', uid, 'plays'), orderBy('at', 'desc'), limit(RESTORE_PLAYS)));
  state.plays = playSnap.docs.map(d => JSON.parse(d.data().json));

  const ledgerSnap = await getDocs(query(collection(db, 'users', uid, 'ledger'), orderBy('month', 'desc'), limit(RESTORE_LEDGER_MONTHS)));
  state.ledger = ledgerSnap.docs.flatMap(d => d.data().entries || []).sort((a, b) => b.t - a.t).slice(0, RESTORE_LEDGER);

  const diarySnap = await getDocs(query(collection(db, 'users', uid, 'diary'), orderBy('day', 'desc'), limit(RESTORE_DIARY)));
  state.diary = {};
  for (const d of diarySnap.docs) state.diary[d.data().day] = JSON.parse(d.data().json);
  return state;
}

function adopt(uid, state, transferId) {
  const json = JSON.stringify(state);
  localStorage.setItem(STORAGE_KEY, json);
  if (window.AtalottoStore) window.AtalottoStore.persist(json);
  const { core, plays, ledger, diary } = splitState(state);
  const diaryHashes = {};
  for (const [day, entry] of Object.entries(diary)) diaryHashes[day] = hash(JSON.stringify(entry));
  saveMeta({
    uid,
    coreHash: hash(JSON.stringify(core)),
    pushedPlayAt: Math.max(0, ...plays.map(p => p.at)),
    pushedLedgerT: Math.max(0, ...ledger.map(e => e.t)),
    diary: diaryHashes,
    lastSyncAt: Date.now(),
    transferId,
  });
}

// ---------------------------------------------------------------------
// 引き継ぎコード（ID + パスワード）
// メールアドレスの形にした ID でメール/パスワード認証に紐づける。メールは送らない。
// ---------------------------------------------------------------------
function randomCode(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join('');
}
const projectDomain = () => `${(config && config.projectId) || 'demo-atalotto'}.firebaseapp.com`;
const emailOf = id => `${id.replace(/[^0-9A-Z]/gi, '').toLowerCase()}@${projectDomain()}`;
const formatId = id => id.replace(/(.{4})(?=.)/g, '$1-');

async function issueTransfer() {
  if (!(await init())) throw new Error('クラウドが使えません');
  await sync(); // 先に最新の状態を送っておく
  const user = auth.currentUser;
  if (!user) throw new Error('ログインできていません');
  const password = randomCode(4) + '-' + randomCode(4) + '-' + randomCode(4);
  const existing = transferIdOf(user);
  if (existing) {
    await updatePassword(user, password);
    return { id: formatId(existing), password };
  }
  const id = randomCode(10);
  await linkWithCredential(user, EmailAuthProvider.credential(emailOf(id), password));
  const meta = loadMeta();
  saveMeta({ ...meta, transferId: id });
  status.transferId = id;
  emit();
  return { id: formatId(id), password };
}

async function restoreWithTransfer(id, password) {
  if (!(await init())) throw new Error('クラウドが使えません');
  const cleanId = String(id || '').replace(/[^0-9A-Z]/gi, '').toUpperCase();
  if (cleanId.length !== 10) throw new Error('ID は 10 文字です');
  suspended = true;
  clearTimeout(timer);
  try {
    if (running) await running;
    const previous = auth.currentUser;
    const cred = await signInWithEmailAndPassword(auth, emailOf(cleanId), String(password || '').trim().toUpperCase());
    const state = await pull(cred.user.uid);
    if (!state) {
      // データがない ID だったら元に戻す（匿名で入り直す）
      await signOut(auth);
      if (previous && previous.isAnonymous) await signInAnonymously(auth);
      throw new Error('この ID にはデータがありません');
    }
    adopt(cred.user.uid, state, cleanId);
    return true;
  } finally {
    suspended = false;
  }
}

// すべてのデータを消去したとき：クラウドの記録を消し、新しい匿名ユーザーでやり直す
async function resetCloud() {
  if (!status.enabled) return;
  suspended = true;
  clearTimeout(timer);
  try {
    if (!(await init())) return;
    if (running) await running;
    const user = auth.currentUser;
    if (user) {
      const uid = user.uid;
      const refs = [];
      for (const sub of ['plays', 'ledger', 'diary']) {
        const snap = await getDocs(collection(db, 'users', uid, sub));
        refs.push(...snap.docs.map(d => d.ref));
      }
      refs.push(doc(db, 'users', uid));
      for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        refs.slice(i, i + BATCH_LIMIT).forEach(ref => batch.delete(ref));
        await batch.commit();
      }
      await signOut(auth);
    }
    localStorage.removeItem(META_KEY);
    status.transferId = null;
    status.lastSyncAt = 0;
    await signInAnonymously(auth);
  } catch (e) {
    status.error = errorText(e);
  } finally {
    suspended = false;
    emit();
    schedule(0);
  }
}

function errorText(e) {
  const code = (e && e.code) || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-email') return 'ID かパスワードが違います';
  if (code === 'auth/too-many-requests') return '試行回数が多すぎます。しばらくしてからやり直してください';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return '通信できません。つながったら自動で送ります';
  if (code === 'auth/requires-recent-login') return 'もう一度ログインが必要です。アプリを開き直してからお試しください';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') return 'Firebase の認証設定が有効になっていません';
  if (code === 'permission-denied') return 'クラウドへの保存が許可されませんでした';
  return (e && e.message) || 'エラーが発生しました';
}

// ---------------------------------------------------------------------
// 公開する窓口
// ---------------------------------------------------------------------
window.AtalottoCloud = {
  status: () => ({ ...status }),
  syncNow: () => sync(),
  issueTransfer,
  restoreWithTransfer,
  resetCloud,
  errorText,
};

if (status.enabled) {
  window.addEventListener('atalotto:saved', () => schedule());
  document.addEventListener('visibilitychange', () => { if (document.hidden) sync(); });
  window.addEventListener('online', () => schedule(0));
  init();
}
