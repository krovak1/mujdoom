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
        a.className = 'btn'; a.href = soubor.browser_download_url;
        a.textContent = `${nazev} · ${v.tag_name.replace(/^\D+/, '')}`;
        box.append(a);
        break;
      }
    }
  })
  .catch(() => {});
