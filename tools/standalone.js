const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'js', 'app.js'), 'utf8');
const stylesheet = /<link\b[^>]*href="\.\/css\/style\.css"[^>]*>/i;
const script = /<script\b[^>]*src="\.\/js\/app\.js"[^>]*><\/script>/i;

if ((html.match(stylesheet) || []).length !== 1 || (html.match(script) || []).length !== 1) {
  throw new Error('No se encontraron los enlaces únicos del CSS y JavaScript en index.html');
}

const safeCss = css.replace(/<\/style/gi, '<\\/style');
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const standalone = html
  .replace(stylesheet, '<style id="appStyles">\n' + safeCss.trimEnd() + '\n</style>')
  .replace(script, '<script id="appScript">\n' + safeJs.trimEnd() + '\n</script>');
const destination = path.join(root, 'standalone.html');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(destination) || fs.readFileSync(destination, 'utf8') !== standalone) {
    console.error('standalone.html no está actualizado. Ejecuta npm run build.');
    process.exitCode = 1;
  } else {
    console.log('standalone.html está sincronizado con index.html, CSS y JavaScript.');
  }
} else {
  fs.writeFileSync(destination, standalone);
  console.log('Generado standalone.html (CSS y JavaScript incluidos).');
}
