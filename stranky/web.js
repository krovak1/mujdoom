// Odkazy na nejnovější soubory z GitHub Releases; bez nich zůstane odkaz na stránku vydání.
const DRUHY = [
  ['Windows – instalátor', /setup\.exe$/], ['Windows – bez instalace', /portable\.exe$/],
  ['Fedora / openSUSE (rpm)', /\.rpm$/], ['Ubuntu / Debian (deb)', /\.deb$/],
  ['Linux (AppImage)', /\.AppImage$/], ['Android (apk)', /\.apk$/],
];
fetch('https://api.github.com/repos/krovak1/mujdoom/releases?per_page=20')
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((vydani) => {
    const box = document.getElementById('soubory');
    for (const [nazev, vzor] of DRUHY) {
      for (const v of vydani) {
        if (v.draft || v.prerelease) continue;
        const soubor = v.assets.find((a) => vzor.test(a.name));
        if (!soubor) continue;
        const a = document.createElement('a');
        a.className = 'tlac'; a.href = soubor.browser_download_url;
        a.textContent = `${nazev} · ${v.tag_name.replace(/^\D+/, '')}`;
        box.append(a);
        break;
      }
    }
  })
  .catch(() => {});

// hvězdy
const platno = document.getElementById('hvezdy'), nebe = document.getElementById('nebe');
function hvezdy() {
  platno.width = nebe.clientWidth; platno.height = nebe.clientHeight;
  const g = platno.getContext('2d');
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.7})`;
    g.beginPath(); g.arc(Math.random() * platno.width, Math.random() * platno.height * 0.8, Math.random() * 1.8, 0, 7); g.fill();
  }
}
hvezdy(); addEventListener('resize', hvezdy);

// ufouni na obloze: klikni a zmizí
const hriste = document.getElementById('hriste'), skore = document.getElementById('skore'), talir = document.getElementById('talir');
const UFONI = [['grey', 100], ['hunter', 120], ['drone', 130], ['brute', 400]];
const MISTA = [[4, 13], [3, 48], [83, 10], [86, 48], [9, 70], [80, 70]]; // procenta, mimo nadpis
let body = 0, dalsi = 0;
function vysad(misto) {
  const [x, y] = MISTA[misto], [jmeno, cena] = UFONI[dalsi++ % UFONI.length];
  const b = document.createElement('button');
  b.className = 'ufon'; b.style.left = x + '%'; b.style.top = y + '%';
  if (innerWidth < 660) { b.style.height = '74px'; b.style.top = (y * 0.75 + 6) + '%'; }
  b.setAttribute('aria-label', 'Sestřelit ufouna');
  b.innerHTML = `<img src="img/alien_${jmeno}.webp" alt="">`;
  b.onclick = () => {
    b.classList.add('pryc'); body += cena; skore.textContent = `Skóre ${body}`;
    const c = document.createElement('span'); c.className = 'cislo'; c.textContent = '+' + cena; c.style.left = b.style.left; c.style.top = b.style.top; hriste.append(c);
    talir.style.left = Math.max(22, Math.min(78, x)) + '%';
    setTimeout(() => { b.remove(); c.remove(); vysad(misto); }, 1400);
  };
  hriste.append(b);
}
(innerWidth < 660 ? [0, 2] : [0, 1, 2, 3]).forEach(vysad);

// přepínače map a zbraní
function prepinac(tlacitka, vyber) {
  tlacitka.forEach((b) => (b.onclick = () => { tlacitka.forEach((o) => o.setAttribute('aria-pressed', String(o === b))); vyber(b); }));
}
const $id = (i) => document.getElementById(i);
prepinac([...document.querySelectorAll('.volby button')], (b) => {
  $id('mapa').src = `img/map_${b.dataset.m}.webp`; $id('mapa').alt = b.dataset.n;
  $id('mapaNazev').textContent = b.dataset.n; $id('mapaPopis').textContent = b.dataset.p;
});
const zbrane = [...document.querySelectorAll('.klavesy button')];
prepinac(zbrane, (b) => { $id('zbran').src = `img/gun_${b.dataset.z}.webp`; $id('zbran').alt = b.textContent.slice(1); $id('zbranPopis').textContent = b.dataset.p; });
addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-6]$/.test(e.key)) zbrane[e.key - 1].click(); });
