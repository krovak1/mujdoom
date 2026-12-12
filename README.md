# MUJDOOM: INVAZE 👽

FPS střílečka z pohledu první osoby. Noční park pod obří mateřskou lodí, ufouni se snášejí v paprscích a ty je musíš odrážet vlnu za vlnou.
Napsáno v JavaScriptu nad [Three.js](https://threejs.org), běží v prohlížeči i jako desktopová aplikace (Electron) pro **Windows a Linux**.

![Hra](docs/gameplay.jpg)

## Stažení
Hotové balíčky najdeš v **[Releases](https://github.com/krovak1/mujdoom/releases)**:

| Systém | Soubor | Instalace |
|---|---|---|
| Windows | `mujdoom-X.Y.Z-setup.exe` | instalátor |
| Windows | `mujdoom-X.Y.Z-portable.exe` | spustit bez instalace |
| Fedora / RHEL / openSUSE | `mujdoom-X.Y.Z-x86_64.rpm` | `sudo dnf install ./mujdoom-*.rpm` |
| Ubuntu / Debian / Mint | `mujdoom-X.Y.Z-amd64.deb` | `sudo apt install ./mujdoom-*.deb` |
| jakýkoli Linux | `mujdoom-X.Y.Z-x86_64.AppImage` | `chmod +x` a spustit |
| prohlížeč | `mujdoom-web-*.zip` | `start.sh` / `start.bat` |

## Ovládání
| Klávesa | Akce |
|---|---|
| W A S D | pohyb |
| myš / LMB / RMB | rozhlížení / střelba / míření |
| R | přebít |
| 1–5, kolečko | zbraně (4 a 5 se odemykají vylepšením) |
| G | granát |
| V / Q | úder pažbou |
| F | baterka |
| Mezerník / Shift / C | skok / sprint / přikrčení |
| Esc | pauza a nastavení |
| F11 | celá obrazovka (desktopová verze) |

## Co ve hře je
- **Ufouni:** Šedivec (plazmová pistole), Lovec (rychlý, skáče a kouše), Dron (létá a krouží), Kolos (těžký kanón, dupnutí) a **VLÁDCE** – boss každou 5. vlnu
- **Zbraně:** pistole P226, M4A1 s kolimátorem, brokovnice M870, ukořistěná plazmová puška, raketomet RL-4, granáty, úder pažbou
- **Vylepšení mezi vlnami** – vybíráš 1 ze 3 (poškození, zdraví, zásobníky, regenerace, upírství, odemčení zbraní…)
- **Obtížnost** REKRUT / LEHKÁ / NORMÁLNÍ / TĚŽKÁ – lze měnit kdykoli v pauze
- série zabití s násobičem bodů, zásahy do hlavy, čísla poškození, roztrhání výbuchem
- bloom, stíny, PBR textury zbraní s odrazy, oheň, kouř, paprsky únosu, dynamická světla
- hudba i všechny zvuky syntetizované za běhu (Web Audio)
- nastavení kvality grafiky pro slabší PC

![Zbraně](docs/zbrane.jpg)

## Vývoj
```bash
npm install          # Electron + electron-builder
npm start            # spustí desktopovou verzi
sh src/build.sh      # po úpravě src/*.js sestaví game/game.js
npm run dist:linux   # deb + rpm + AppImage do dist/
npm run dist:win     # setup.exe + portable.exe (na Windows, nebo Linux s Wine)
```
Hra v prohlížeči bez instalace: `./start.sh` (Linux, python3) nebo `start.bat` (Windows, PowerShell).

Nové vydání: zvyš `version` v `package.json` a pushni commit se slovem `[release]` ve zprávě (nebo pushni tag `v*`, případně Actions → *Sestavení a vydání* → Run workflow). GitHub Actions sestaví všechny balíčky a vytvoří Release.

### Struktura
```
game/            hra (index.html, style.css, game.js, lib/three + addons)
src/             zdrojové části game.js (core, textury, svět, efekty, zbraně, ufouni, hra)
electron/        desktopový obal
build/           ikony
.github/         automatické sestavení balíčků
```

Three.js © three.js authors, licence MIT.
