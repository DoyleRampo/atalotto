'use strict';
// Firebase の Web アプリ設定（Firebase コンソール →「プロジェクトの設定」→「マイアプリ」のウェブアプリ）。
// この値は公開して問題ないもの（Web ページに必ず埋め込まれる）。データの保護は firestore.rules で行う。
// null にすると、クラウドへのバックアップと引き継ぎは無効になり、端末内だけで動く。
window.ATALOTTO_FIREBASE = {
  apiKey: 'AIzaSyCHibiHnI2ABwt6kLyOhiv0SZnglpN9E_I',
  authDomain: 'atalotto.firebaseapp.com',
  projectId: 'atalotto',
  storageBucket: 'atalotto.firebasestorage.app',
  messagingSenderId: '182519953715',
  appId: '1:182519953715:web:22ca3fd1a5004f0b076646',
  measurementId: 'G-V1N0JMRTND',
};
