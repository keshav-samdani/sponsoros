// Builds one self-contained public/index.html (no CDN, works offline / file://)
const fs = require('fs'); const p = (f) => require('path').join(__dirname, '..', f);
const r = (f) => fs.readFileSync(p(f), 'utf8');
let html = r('src/index.template.html');
const parts = { '/*__CSS__*/': r('src/styles.css'), '/*__XLSX__*/': r('node_modules/xlsx/dist/xlsx.full.min.js'), '/*__DATA__*/': r('src/source_data.json'), '/*__ENGINE__*/': r('src/engine.js'), '/*__STORE__*/': r('src/store.js'), '/*__COPILOT__*/': r('src/copilot.js'), '/*__UI__*/': r('src/ui.js') };
for (const [k, v] of Object.entries(parts)) { const i = html.indexOf(k); if (i < 0) throw new Error('missing ' + k); html = html.slice(0, i) + v.replace(/<\/script/gi, '<\\/script') + html.slice(i + k.length); }
fs.mkdirSync(p('public'), { recursive: true }); fs.writeFileSync(p('public/index.html'), html);
console.log('public/index.html', (html.length / 1024).toFixed(0) + ' KB');
