// Web 版のファイル（GitHub Pages ではリポジトリ直下から配信）を、
// iOS アプリに同梱するための www/ フォルダへコピーする。
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'www');
const files = ['index.html', 'css', 'js', 'assets'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of files) {
  fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
}
console.log(`www/ に ${files.join(', ')} をコピーしました。`);
