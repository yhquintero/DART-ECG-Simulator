const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
function source(file) { return fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n'); }
const html = source('index.html');
const css = source('css/style.css');
const js = source('js/app.js');
const clinical = source('js/clinical.js');
const audio = source('js/audio.js');
const stylesheet = /<link\b[^>]*href="\.\/css\/style\.css"[^>]*>/i;
const script = /<script\b[^>]*src="\.\/js\/app\.js"[^>]*><\/script>/i;
const clinicalScript = /<script\b[^>]*src="\.\/js\/clinical\.js"[^>]*><\/script>/i;
const audioScript = /<script\b[^>]*src="\.\/js\/audio\.js"[^>]*><\/script>/i;

if ((html.match(stylesheet) || []).length !== 1 || (html.match(script) || []).length !== 1 || (html.match(clinicalScript) || []).length !== 1 || (html.match(audioScript) || []).length !== 1) {
  throw new Error('No se encontraron los enlaces únicos del CSS y JavaScript en index.html');
}

const safeCss = css.replace(/<\/style/gi, '<\\/style');
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const safeClinical = clinical.replace(/<\/script/gi, '<\\/script');
const safeAudio = audio.replace(/<\/script/gi, '<\\/script');
const standalone = html
  .replace(stylesheet, '<style id="appStyles">\n' + safeCss.trimEnd() + '\n</style>')
  .replace(clinicalScript, '<script id="clinicalScript">\n' + safeClinical.trimEnd() + '\n</script>')
  .replace(audioScript, '<script id="audioScript">\n' + safeAudio.trimEnd() + '\n</script>')
  .replace(script, '<script id="appScript">\n' + safeJs.trimEnd() + '\n</script>');
const destination = path.join(root, 'standalone.html');

if (process.argv.includes('--check')) {
  if (!fs.existsSync(destination) || fs.readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') !== standalone) {
    console.error('standalone.html no está actualizado. Ejecuta npm run build.');
    process.exitCode = 1;
  } else {
    console.log('standalone.html está sincronizado con index.html, CSS y JavaScript.');
  }
} else {
  fs.writeFileSync(destination, standalone);
  console.log('Generado standalone.html (CSS y JavaScript incluidos).');
}
