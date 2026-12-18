'use strict';
// Firebase の Web アプリ設定（Firebase コンソール →「プロジェクトの設定」→「マイアプリ」のウェブアプリ）。
// この値は公開して問題ないもの（Web ページに必ず埋め込まれる）。データの保護は firestore.rules で行う。
// null のままだと、クラウドへのバックアップと引き継ぎは無効になり、端末内だけで動く。
window.ATALOTTO_FIREBASE = null;
