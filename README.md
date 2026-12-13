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
| **Android** | `mujdoom-X.Y.Z-android.apk` | stáhnout v telefonu a nainstalovat (povolit instalaci z neznámých zdrojů) |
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
| E | použít (letecký úder na mapě Základna) |
| Esc | pauza a nastavení |
| F11 | celá obrazovka (desktopová verze) |

### Android / dotykové ovládání
Hra se na mobilu drží na šířku a přes celou obrazovku.
- **levá polovina:** joystick (vytlačením nahoru za okraj sprint) · **pravá polovina:** rozhlížení tažením
- **🔥** střelba (dá se jím zároveň táhnout) · **◎** míření · **⤒** skok · **⤓** přikrčení · **R** přebít
- **⇄** zbraň (nebo ťuknout na slot) · **💣** granát · **👊** úder · **🔦** baterka · **II** pauza (i tlačítko Zpět)
- **pomoc s mířením** (lze vypnout v pauze), grafika je na mobilu ve výchozím stavu NÍZKÁ

Stejné ovládání funguje i v mobilním prohlížeči (`?touch=1` ho vynutí i na PC).

## Mapy
Volí se v hlavním menu tlačítkem **Mapa**.
- **PARK – NOC:** noční park pod mateřskou lodí, polární záře, hořící auta, krystaly, trosky UFO
- **POUŠTNÍ MĚSTO – DEN:** opevněné pouštní město – náměstí se studnou a čtyřmi oblouky, hlavní ulice, staré město s úzkými uličkami a schody na střechy, dvůr s havarovaným UFO, dva průchozí sklady, trh
- **ZÁKLADNA – ZÁPAD SLUNCE:** vojenská základna v kaňonu – dvě protilehlé betonové budovy s pochozími střechami, lávka podél skály, kontejnery, vrak tanku a bunkr s tlačítkem **leteckého úderu** ([E] / ☢ na mobilu): po 10 s sirény bombardéry rozbombardují vše venku – ufouny i tebe, pokud se neschováš pod střechu (dobíjení 90 s)

Ufouni hledají cestu k hráči po navigační mřížce (obcházejí domy, chodí uličkami a oblouky).

## Co ve hře je
- **Ufouni:** Šedivec (plazmová pistole), Lovec (rychlý, skáče a kouše), Dron (létá a krouží), Kolos (těžký kanón, dupnutí) a **VLÁDCE** – boss každou 5. vlnu
- **Zbraně:** pistole P226, M4A1 s kolimátorem, brokovnice M870, ukořistěná plazmová puška, raketomet RL-4, granáty, úder pažbou
- **Vylepšení mezi vlnami** – vybíráš 1 ze 3 (poškození, zdraví, zásobníky, regenerace, upírství, odemčení zbraní…)
- **Obtížnost** REKRUT / LEHKÁ / NORMÁLNÍ / TĚŽKÁ – lze měnit kdykoli v pauze
- série zabití s násobičem bodů, zásahy do hlavy, čísla poškození, roztrhání výbuchem
- bloom, stíny, PBR textury zbraní s odrazy, oheň, kouř, paprsky únosu, dynamická světla
- hudba i všechny zvuky syntetizované za běhu (Web Audio)
- nastavení kvality grafiky pro slabší PC

![Pouštní město](docs/poust.jpg)

![Základna](docs/zakladna.jpg)

![Zbraně](docs/zbrane.jpg)

## Vývoj
```bash
npm install          # Electron + electron-builder
npm start            # spustí desktopovou verzi
sh src/build.sh      # po úpravě src/*.js sestaví game/game.js
npm run dist:linux   # deb + rpm + AppImage do dist/
npm run dist:win     # setup.exe + portable.exe (na Windows, nebo Linux s Wine)
npm run android      # APK (potřebuje JDK 17 + Android SDK) → android/app/build/outputs/apk/release/
```
Hra v prohlížeči bez instalace: `./start.sh` (Linux, python3) nebo `start.bat` (Windows, PowerShell).

Nové vydání: zvyš `version` v `package.json` a pushni commit se slovem `[release]` ve zprávě (nebo pushni tag `v*`, případně Actions → *Sestavení a vydání* → Run workflow). GitHub Actions sestaví všechny balíčky a vytvoří Release.

### Struktura
```
game/            hra (index.html, style.css, game.js, lib/three + addons)
src/             zdrojové části game.js (core, textury, svět, efekty, zbraně, ufouni, hra)
electron/        desktopový obal
android/         Android projekt (Capacitor)
build/           ikony
.github/         automatické sestavení balíčků
```

Three.js © three.js authors, licence MIT.
