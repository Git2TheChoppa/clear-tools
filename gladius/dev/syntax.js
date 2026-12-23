// syntax.js [file] — parse the inline script; prints SYNTAX OK or the first error with its line in the file
const fs = require('fs'), vm = require('vm'), f = process.argv[2] || require('path').resolve(__dirname, '../index.html'), h = fs.readFileSync(f, 'utf8');
const re = /<script>\n?([\s\S]*?)<\/script>/g; let m, n = 0, bytes = 0;
while ((m = re.exec(h))) { const line = h.slice(0, m.index).split('\n').length; try { new vm.Script(m[1], { filename: 'index.html', lineOffset: line }); n++; bytes += m[1].length; } catch (e) { console.log('SYNTAX ERROR', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); } }
console.log('SYNTAX OK, scripts ' + n + ', bytes ' + bytes);
