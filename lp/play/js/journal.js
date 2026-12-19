'use strict';

function icon(name) {
  return `<svg class="ico" aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`;
}

const Journal = (() => {
  const feelings = ['最高', 'いい感じ', 'ふつう', 'いまいち', 'しょんぼり'];
  const activities = ['仕事', '勉強', '運動', 'おでかけ', '友達と', '趣味', 'ゆっくり', '旅行'];
  const strategies = ['直感', '記念日', '好きな数字', 'いつもの数字', 'データ重視', 'おまかせ'];
  const names = { mood: '気分', activities: '行動', strategies: '選んだ理由', method: '買い方', type: 'ロトの種類' };
  const methods = { manual: '自分で選択', quick: 'クイックピック', edited: '自動選択を編集', repeat: '同じ数字で再購入' };
  const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

  function moods(selected, act = 'mood') {
    return `<div class="moods">${feelings.map((label, index) =>
      `<button class="mood" data-act="${act}" data-value="${label}" aria-pressed="${label === selected}">
        <span class="face face-${index}" aria-hidden="true"><i></i></span>${label}</button>`).join('')}</div>`;
  }

  function chips(options, selected, field) {
    return `<div class="chips">${options.map(value =>
      `<button data-act="diary-chip" data-field="${field}" data-value="${value}"
        aria-pressed="${selected?.includes(value) || false}">${value}</button>`).join('')}</div>`;
  }

  function dateLabel(day) {
    return new Date(day + 'T00:00:00Z').toLocaleDateString('ja-JP', {
      timeZone: 'UTC', month: 'long', day: 'numeric', weekday: 'short',
    });
  }

  function editor(day, diary, today, draws, deviceOnly) {
    const entry = diary[day] || {};
    const recent = Object.keys(diary).filter(date => date !== day).sort().reverse().slice(0, 7);
    const wins = draws.filter(play => play.win > 0).length;
    return `
      <div class="section-heading">
        <h2>${icon('book-open')}日記</h2>
        <button class="text-btn" data-act="nav" data-view="analysis">${icon('sparkles')}${deviceOnly ? '振り返りへ' : 'AI分析へ'}</button>
      </div>
      <div class="journal-grid">
        <section class="card journal-editor">
          <div class="date-bar">
            <button class="tool" data-act="move-day" data-step="-1" aria-label="前の日">${icon('chevron-left')}</button>
            <label class="date-picker">
              ${icon('calendar-days')}${dateLabel(day)}
              <input type="date" id="diary-date" aria-label="日記の日付" min="0001-01-01" max="${today}" value="${day}">
            </label>
            <button class="tool" data-act="move-day" data-step="1" aria-label="次の日" ${day >= today ? 'disabled' : ''}>${icon('chevron-right')}</button>
            <button class="text-btn" data-act="diary-day" data-day="${today}">今日</button>
          </div>
          <h3>どんな気分？</h3>
          ${moods(entry.mood)}
          <h3>何をした？ <small>複数選択可</small></h3>
          ${chips(activities, entry.activities, 'activities')}
          <h3>数字を選んだ理由は？ <small>複数選択可</small></h3>
          ${chips(strategies, entry.strategies, 'strategies')}
          <h3><label for="memo">ひとことメモ</label></h3>
          <textarea id="memo" maxlength="500" rows="4" placeholder="楽しかったことや、数字を選んだきっかけなど…">${escape(entry.memo || '')}</textarea>
          <div class="row">
            <small id="save-state" role="status">${diary[day] ? '保存済み' : 'すべて任意・この端末に自動保存'}</small>
            <button class="text-btn remove" data-act="diary-remove" ${diary[day] ? '' : 'hidden'}>${icon('trash-2')}この日の日記を削除</button>
          </div>
        </section>
        <aside>
          <section class="card">
            <h3>${dateLabel(day)}の抽選</h3>
            ${draws.length ? `<p>参加 ${draws.length}回 ・ 当選 ${wins}回</p>` :
              '<p class="muted">この日の抽選記録はありません。</p>'}
            ${draws.map(p => `<button class="entry-link" data-act="show-play" data-id="${p.id}">
              <span>${p.name}　${p.lines.length}口<small>${[...new Set((p.methods || []).map(key => methods[key]))].join('・')}</small></span>
              <b>${p.win ? '+' + p.win.toLocaleString('ja-JP') + '円' : 'はずれ'}</b>${icon('chevron-right')}</button>`).join('')}
          </section>
          <section class="card">
            <h3>ほかの日の日記</h3>
            ${recent.length ? recent.map(date => {
              const item = diary[date];
              const tags = [item.mood, ...(item.activities || []), ...(item.strategies || [])].filter(Boolean);
              return `<button class="entry-link" data-act="diary-day" data-day="${date}">
                <span>${dateLabel(date)}<small>${escape(tags.join('・') || item.memo)}</small></span>${icon('chevron-right')}</button>`;
            }).join('') : '<p class="muted">日付を選んで、過去の出来事も記録できます。</p>'}
          </section>
        </aside>
      </div>`;
  }

  // Count winning lines, not prizes. Keep distinct-day counts for repeated draws.
  function summarize(draws, diary, includeNotes) {
    const days = new Map();
    const groups = {};
    for (const field of Object.keys(names)) groups[field] = new Map();

    function count(field, label, day, win) {
      if (!label) return;
      const group = groups[field];
      if (!group.has(label)) {
        group.set(label, { label, days: new Set(), winningDays: new Set(), tickets: 0, wins: 0 });
      }
      const row = group.get(label);
      row.days.add(day);
      row.tickets++;
      if (win) {
        row.wins++;
        row.winningDays.add(day);
      }
    }

    for (const draw of draws) {
      const day = draw.day;
      const entry = diary[day] || {};
      if (!days.has(day)) days.set(day, { tickets: 0, wins: 0 });
      const totals = days.get(day);
      draw.results.forEach((result, index) => {
        const won = result.prize > 0;
        totals.tickets++;
        if (won) totals.wins++;
        count('type', draw.name, day, won);
        count('method', methods[draw.methods?.[index]], day, won);
        count('mood', entry.mood, day, won);
        for (const tag of entry.activities || []) count('activities', tag, day, won);
        for (const tag of entry.strategies || []) count('strategies', tag, day, won);
      });
    }
    const rows = [];
    for (const [field, entries] of Object.entries(groups)) {
      for (const row of entries.values()) {
        rows.push({ field, ...row, days: row.days.size, winningDays: row.winningDays.size });
      }
    }
    const notes = [];
    if (includeNotes) {
      for (const [day, totals] of days) {
        const memo = diary[day]?.memo?.trim();
        if (memo) notes.push({ ...totals, memo });
      }
    }
    const totals = [...days.values()];
    return {
      days: days.size,
      winningDays: totals.filter(t => t.wins > 0).length,
      tickets: totals.reduce((sum, t) => sum + t.tickets, 0),
      wins: totals.reduce((sum, t) => sum + t.wins, 0),
      rows, notes,
    };
  }

  function breakdown(data, byDay) {
    if (!data.tickets) return `<p>抽選をすると、ここに集計が表示されます。</p>
      <button class="btn" data-act="nav" data-view="play">ロト購入へ</button>`;
    return `<div class="tiles">
      <div class="tile">参加日数<b>${data.days}日</b></div>
      <div class="tile">購入口数<b>${data.tickets}口</b></div>
      <div class="tile">当選口数<b>${data.wins}口</b></div>
    </div>
    <div class="segmented" role="group" aria-label="当選率の集計単位">
      <button data-act="unit" data-unit="ticket" aria-pressed="${!byDay}" class="${byDay ? '' : 'active'}">1口ごと</button>
      <button data-act="unit" data-unit="day" aria-pressed="${byDay}" class="${byDay ? 'active' : ''}">1日ごと</button>
    </div>
    <p class="muted">${byDay ? '1口でも当たった日を、参加した日数で割った割合です。購入した口数の違いも影響します。' :
      '当選した口数を、購入した口数で割った割合です。'}複数タグを選んだ日は各タグに含まれます。</p>
    ${data.rows.some(row => row.field === 'mood' || row.field === 'activities') ? '' :
      `<button class="text-btn" data-act="nav" data-view="diary">日記に気分や行動を追加する ${icon('chevron-right')}</button>`}
    ${Object.entries(names).map(([field, name]) => {
      const rows = data.rows.filter(row => row.field === field);
      if (!rows.length) return '';
      return `<h3>${name}</h3>${rows.map(row => {
        const total = byDay ? row.days : row.tickets;
        const wins = byDay ? row.winningDays : row.wins;
        const rate = (wins / total * 100).toFixed(1);
        const sample = byDay ? `${row.tickets}口 ・ ${wins}/${total}日` : `${row.days}日 ・ ${wins}/${total}口`;
        return `<div class="rate"><b>${escape(row.label)}</b><small>${sample}</small>
          <progress value="${wins}" max="${total}" aria-label="${escape(row.label)}の当選率"></progress>
          <strong>${rate}%</strong></div>`;
      }).join('')}`;
    }).join('')}`;
  }

  function analysis(data, state, ready, loading, error, byDay, deviceOnly) {
    const report = state.report;
    return `<div class="section-heading">
        <h2>${icon('sparkles')}${deviceOnly ? '振り返り' : 'AI分析'}</h2>
        <button class="text-btn" data-act="nav" data-view="diary">${icon('notebook-pen')}日記を書く</button>
      </div>
      <div class="journal-grid analysis ${ready ? '' : 'local'}">
        <section class="card">
          <h3>直近30日間の記録</h3>
          <small>日本時間・この端末に残る最新300回まで</small>
          ${breakdown(data, byDay)}
        </section>
        <aside>
          ${deviceOnly ? `<section class="card"><h3>記録の見方</h3>
            <p>日記と抽選結果をこの端末内で集計しています。抽選は毎回ランダムで、過去の記録から次の当選は予測できません。</p>
          </section>` : `<section class="card report">
            <h3>${icon('sparkles')}AIレポート</h3>
            ${report ? `<small>${report.date} 時点 ・ ${report.days}日分</small>
              <p class="report-text">${escape(report.text)}</p>` :
              '<p>当たりが多かった日と少なかった日の気分や行動、数字の選び方を振り返れます。</p>'}
            <p class="notice">抽選は毎回ランダムです。過去の傾向から次の当選は予測できません。</p>
            ${ready && !data.tickets ? '<p class="muted">初回の抽選後に分析できます。</p>' : ''}
            ${ready ? `<button class="btn primary big" data-act="analyze" ${loading || !data.tickets ? 'disabled' : ''}>
              ${loading ? '分析中…' : report ? 'もう一度分析する' : 'AIで分析する'}</button>` :
              `<details><summary>AIレポートを有効にするには</summary>
                <p>この環境では端末内の集計を利用できます。AIレポートは、運営者がサーバーに OpenAI API キーを設定すると利用できます。GitHub Pages 単体では集計のみ対応しています。</p>
              </details>`}
            <div role="status" class="minus">${escape(error)}</div>
            ${report ? '<button class="text-btn remove" data-act="clear-report">レポートを削除</button>' : ''}
          </section>
          <section class="card ai-options" ${ready ? '' : 'hidden'}>
            <h3>分析の設定</h3>
            <p>分析時には、日記の選択項目と買い方、抽選結果の集計を OpenAI に送信します。API 利用料がかかります。</p>
            <label><input type="checkbox" data-ai="notes" ${state.notes ? 'checked' : ''} ${loading || !ready ? 'disabled' : ''}>メモ本文も送る</label>
            <small>参加日のみ。手動・自動の両方に適用します。個人情報は含めないでください。</small>
            <label><input type="checkbox" data-ai="weekly" ${state.weekly ? 'checked' : ''} ${loading || !ready ? 'disabled' : ''}>7日ごとに自動分析する</label>
            <small>有効にして7日後から、アプリを開いたときに新しい記録があれば更新します。</small>
          </section>`}
        </aside>
      </div>`;
  }

  return { moods, editor, summarize, analysis };
})();
