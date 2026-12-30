// Copies the real screens of Firepad and Slipfeed into the site, so visitors can use them in the browser: node play.cjs
// play-src/firepad.js and play-src/slipfeed.js answer for the parts of the apps that need Windows. Run this again after an app changes.
const fs = require('fs'), path = require('path'), to = path.join(__dirname, 'site/play'), FP = path.join(__dirname, '../FIREPAD'), AF = path.join(__dirname, '../APP FACTORY'), read = f => fs.readFileSync(f, 'utf8');
const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.writeFileSync(path.join(to, f), s); }, copy = (from, f) => put(f, fs.readFileSync(from));
const page = s => s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">');
fs.rmSync(to, { recursive: true, force: true });
for (const f of ['style.css', 'model.js', 'fire.js', 'app.js']) copy(path.join(FP, 'src/ui', f), 'firepad/' + f); copy(path.join(FP, 'src/ui/assets/inter.woff2'), 'firepad/assets/inter.woff2');
// the sheets with plans and usage counts belong to the installed app
put('firepad/index.html', page(read(path.join(FP, 'src/ui/index.html'))).replace(/<dialog id="plans"[\s\S]*?<\/dialog>\s*/, '').replace(/<dialog id="share"[\s\S]*?<\/dialog>\s*/, '').replace('<script src="model.js">', '<script src="web.js"></script><script src="model.js">').replace(/<script src="plans.js"><\/script>\s*<script src="share.js"><\/script>/, '<script src="after.js"></script>'));
const [web, after] = read(path.join(__dirname, 'play-src/firepad.js')).split('/* ---- after the app ---- */'); put('firepad/web.js', web); put('firepad/after.js', after);
for (const f of ['app.js', 'look.css', 'style.css', 'fonts/public-sans.woff2']) copy(path.join(AF, 'apps/slipfeed/ui', f), 'slipfeed/' + f); for (const f of ['icons.js', 'kit.js', 'kit.css', 'assets/inter.woff2']) copy(path.join(AF, 'kit/ui', f), 'slipfeed/' + f);
put('slipfeed/index.html', page(read(path.join(AF, 'apps/slipfeed/ui/index.html'))).replace('<script src="icons.js">', '<script src="web.js"></script><script src="icons.js">').replace('<script src="app.js"></script>', '<script src="app.js"></script><script src="after.js"></script>'));
const [w2, a2] = read(path.join(__dirname, 'play-src/slipfeed.js')).split('/* ---- after the app ---- */'); put('slipfeed/web.js', w2); put('slipfeed/after.js', a2);
fs.cpSync(path.join(__dirname, 'play-src/papers'), path.join(to, 'slipfeed/papers'), { recursive: true });
console.log('Copied the screens of both apps to site/play.');
