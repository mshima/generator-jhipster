import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { compileTemplate, compiledTemplatePath } from '@yeoman/ejs-editor';
const walk = dir => readdirSync(dir).flatMap(name => {
  const file = path.join(dir, name);
  return statSync(file).isDirectory() ? walk(file) : [file];
});
let ok = 0; const failed = [];
for (const file of walk('generators').filter(f => f.endsWith('.ejs') && f.includes('/templates/'))) {
  try { writeFileSync(compiledTemplatePath(file), compileTemplate(readFileSync(file, 'utf8'))); ok++; }
  catch (error) { failed.push(`${file}: ${error.message.split('\n')[0]}`); }
}
console.log('compiled', ok, 'failed', failed.length); failed.slice(0, 20).forEach(f => console.log(' ', f));
