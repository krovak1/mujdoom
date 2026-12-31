# MUJDOOM: INVAZE 👽

FPS střílečka z pohledu první osoby. Noční park pod obří mateřskou lodí, ufouni se snášejí v paprscích a ty je musíš odrážet vlnu za vlnou.
Napsáno v JavaScriptu nad [Three.js](https://threejs.org), běží v prohlížeči i jako desktopová aplikace (Electron) pro **Windows a Linux**.

![Hra](docs/gameplay.jpg)

## 3.2.0

- Nové modely pistole, karabiny, brokovnice, raketometu, plazmové pušky a nože.
- Nové ruce se skutečnou kostrou, prsty drží každou zbraň.
- Hra po síti přímo v prohlížeči bez serveru (pozvánka kódem nebo QR).
- Android: kdo má verzi 3.1.0 nebo starší, musí ji kvůli novému podpisu nejdřív odinstalovat.

## 3.1.1

- Android: nový podpisový klíč, starý byl veřejně v repozitáři. Starou verzi je potřeba jednou odinstalovat, další aktualizace už půjdou normálně.

## 3.1.0

- Nová mapa **Dům na louce**: rodinný dům s patrem, chata, kurník, včelín, hřiště, sad a pole s traktorem. Šedivci a Lovci za tebou dojdou po schodech až do ložnice, Kolos a Vládce čekají venku. Model pochází z projektu [zahrada](https://github.com/krovak1/zahrada).

## 3.0.0

Verze 3.0 přidává nový HUD s ukazateli zdraví, vesty, munice, radarem a dotykovými tlačítky. Verze také přidává skalnaté hřebeny a oblohu z panoramat Poly Haven. Nízká a střední kvalita používají poloviční šířku panoramatu (1024 px), vysoká a ultra 2048 px.

Pro společnou hru použijte na všech zařízeních stejnou verzi. Stabilní vydání zůstává na větvi `main`.

- **Singleplayer** nabízí výběr mapy, obtížnosti a režimu. V Invazi získáš další zbraně vylepšováním. V Náporu je máš od začátku a nepřátelé přicházejí v kratších intervalech.
- **Multiplayer** má vlastní volbu mapy, režimu, limitu a obtížnosti kooperace. Vybrat si můžeš Vojáka, Žoldáka, Chemika nebo Ufouna.
- Výstřel nebo blízký výbuch odpálí červený sud se žlutými pruhy. Na bedny a nízké překážky vyskočíš mezerníkem. Granát může zranit a odhodit i tebe.
- Nůž vybereš klávesou **6**. Pro rychlý útok se stávající zbraní stiskni **V** nebo **Q**. Po smrti kamera krátce přiblíží místo útoku, v multiplayeru sleduje střelce.
- Nastavení → Realistické textury a modely přepíná mezi původními a novými povrchy. Na telefonu při nízké kvalitě uvidíš barevné textury a do devíti metrů nejvýše dvě detailní rekvizity. Vysoká a ultra zapnou také reliéf a drsnost. Vyšší nastavení dovolí až čtyři. Na počítači ve vysoké kvalitě se poblíž kamery zobrazí detailní bedny, dřevěné sudy a nářadí. [Zdroje modelů a textur](game/textures/CREDITS.md)
- Automatický test v GitHub Actions sestaví Android APK a zkontroluje obsah balíčku. Test v Chromu simuluje dotykové ovládání. Rychlost vykreslování závisí na konkrétním zařízení.

## Dřívější změny ve verzi 2.1.0

- RC6 mění Pouštní město a Základnu. Tržiště má pohyblivé plachty a lucerny, kaňon dostal osvětlenou vozovku a kontrolní stanoviště.
- RC5 používá tři střídající se výstřely pro karabinu, nahrávku brokovnice Saiga 12 a samostatný výbuch ručního granátu.
- RC4 přidává živý náhled Parku, české hlasové hlášky a nový zvuk střelby a výbuchů. Hlasitost hlášek lze nastavit samostatně až na nulu.
- RC3 opravuje pohyb v rozích, úzkých průchodech a na schodech. Na západní lávce už cestu neblokují kolize skály.
- Kroky reagují na povrch. Blízké postavy slyšíte prostorově, za zdí tlumeně.
- Park začíná u osvětlené brány P 01 s polární září nad korunami stromů. Nové stanoviště je vidět i na nízkou kvalitu.
- Čtyři profily grafiky. Vysoká a Ultra přidávají reliéf povrchů, přízemní mlhu a světelné paprsky.
- V parku přibyly směrovky, na tržišti praporky a na základně osvětlený heliport.
- Každá z pěti zbraní má vlastní animaci přebíjení. Nepřátelé reagují podle místa zásahu.
- Výbuchy, kouř a prostorový zvuk se přizpůsobují vzdálenosti. Každá mapa má vlastní zvukové prostředí.
- Nepřátelé lépe obcházejí překážky a Vládce přeruší dávku při ztrátě cíle.

### Ověření před vydáním

Na každé mapě vyzkoušejte změnu grafiky, přerušení přebíjení a souboj s Vládcem v páté vlně. Při hře po LAN ověřte připojení druhého zařízení, zvuk vzdálené střelby a návrat do lobby. Při hlášení chyby uveďte platformu, mapu, profil grafiky a postup, jak chybu zopakovat.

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
| 1–6, kolečko | zbraně (4 a 5 se odemykají vylepšením) |
| G | granát |
| V / Q | rychlý útok nožem |
| F | baterka |
| Mezerník / Shift / C | skok / sprint / přikrčení |
| E | použít (letecký úder na mapě Základna) |
| Esc | pauza a nastavení |
| F11 | celá obrazovka (desktopová verze) |

### Android / dotykové ovládání
Hra se na mobilu drží na šířku a přes celou obrazovku.
- **levá polovina:** joystick (vytlačením nahoru za okraj sprint) · **pravá polovina:** rozhlížení tažením
- **🔥** střelba (dá se jím zároveň táhnout) · **◎** míření · **⤒** skok · **⤓** přikrčení · **R** přebít
- **⇄** zbraň (nebo ťuknout na slot) · **💣** granát · **🔪** rychlý útok nožem · **🔦** baterka · **II** pauza (i tlačítko Zpět)
- **pomoc s mířením** (lze vypnout v pauze), grafika je na mobilu ve výchozím stavu NÍZKÁ

Stejné ovládání funguje i v mobilním prohlížeči (`?touch=1` ho vynutí i na PC).

## Mapy
Volí se v hlavním menu tlačítkem **Mapa**.
- **PARK – NOC:** noční park pod mateřskou lodí, polární záře, hořící auta, krystaly, trosky UFO
- **POUŠTNÍ MĚSTO – DEN:** opevněné pouštní město – náměstí se studnou a čtyřmi oblouky, hlavní ulice, staré město s úzkými uličkami a schody na střechy, dvůr s havarovaným UFO, dva průchozí sklady, trh
- **ZÁKLADNA – ZÁPAD SLUNCE:** vojenská základna v kaňonu – dvě protilehlé betonové budovy s pochozími střechami, lávka podél skály, kontejnery, vrak tanku a bunkr s tlačítkem **leteckého úderu** ([E] / ☢ na mobilu): po 10 s sirény bombardéry rozbombardují vše venku – ufouny i tebe, pokud se neschováš pod střechu (dobíjení 90 s)
- **OBCHODNÍ DŮM – ORBIT** · Dvě galerie spojují s atriem čtyři rampy. Z kina Luna dojdeš kolem planetária k jižnímu východu. V každé vlně Invaze se na jedné galerii objeví vesta a u jižního východu munice. Strany se střídají.

Ufouni hledají cestu k hráči po navigační mřížce (obcházejí domy, chodí uličkami a oblouky).

## Multiplayer po LAN (od 1.4.0)
Až **8 hráčů** ve stejné Wi-Fi/síti, křížově **PC ↔ Android ↔ prohlížeč**. Hlavní menu → **Multiplayer**.
- **Režimy:** Deathmatch · Týmový deathmatch (červení × modří) · **Kooperace proti INVAZI** (vlny ufounů pro všechny hráče, síla vln roste s počtem hráčů, vylepšení si volí každý zvlášť)
- **Založit hru může kdokoliv** v aplikaci pro PC (exe/deb/rpm/AppImage) nebo Android. Ostatní hru uvidí v seznamu automaticky (UDP broadcast), nebo se připojí zadáním IP.
- Volí se mapa, režim a limit zabití; DM/TDM má časový limit 10 min. **Tab** = tabulka skóre.
- **V prohlížeči** ([krovak1.github.io/mujdoom](https://krovak1.github.io/mujdoom/)) není potřeba žádný server: hostitel dá **ZALOŽIT** a **POZVAT HRÁČE**, spoluhráč vloží pozvánku přes **PŘIJMOUT POZVÁNKU** a pošle zpátky odpověď (textový kód nebo QR). Jen ve stejné síti.
- Dál funguje i dedikovaný server pro hru z místní složky: `npm install && node electron/relay.js`, ve hře zadej jeho IP a stiskni ZALOŽIT.
- Porty: **TCP 27777** (hra), **UDP 27778** (vyhledávání). Balíčky deb/rpm porty ve firewallu (firewalld/ufw) otevřou samy při instalaci; u AppImage použij v Multiplayeru tlačítko **POVOLIT VE FIREWALLU**, nebo ručně `sudo firewall-cmd --permanent --add-port=27777/tcp --add-port=27778/udp && sudo firewall-cmd --reload`. Na Windows při prvním založení hry povol aplikaci ve firewallu.
- **Boti:** hostitel v lobby přidá boty tlačítky **+ BOT / − BOT / DOPLNIT BOTY** (celkem max. 8 hráčů). Boti fungují ve všech režimech – v kooperaci bojují s ufouny. Když se připojí skutečný hráč a hra je plná, jeden bot odejde. Obtížnost botů (LEHKÁ / NORMÁLNÍ / TĚŽKÁ) se přepíná v lobby – mění přesnost, rychlost reakce, otáčení, kadenci a pohyb.
- Hostitel počítá celou hru – během zápasu nedávej jeho okno/aplikaci do pozadí.

## Grafika (od 1.5.0)
- Hráči v multiplayeru jsou animované postavy (chůze, běh, skok, smrt) se zbraní, kterou právě drží, obarvené podle hráče / týmu.
- Na mapách jsou nové rekvizity: kontejnerové stavby, vodárny, ploty, zátarasy, vraky aut, pneumatiky, sudy, palety, kužely, pouliční světla.
- Park: tráva, květiny, štěrkové cestičky, živé ploty, plot kolem parku, lavičky a koše. Poušť: okenice, parapety, nádrže a klimatizace na střechách, kamínky. Základna: hesco valy, stany, maskovací sítě, strážní věže, světlomety.
- Osvětlení z oblohy (odlesky na kovu), světlejší pancíř ufounů.

## Novinky 1.8.0
- **Ufouni v kresleném stylu** ladí s postavami hráčů: Šedivec (zelený mužíček ve skafandru s tykadly), Lovec (jednooká potvora s ostny), Dron (talíř s ufounem v kopuli), Kolos (tříoký obr v pancíři), Vládce (červeno-zlatý s korunou).
- Postavy už nezapadají do svahů, skal a předmětů (výška země přesně podle terénu, kolize balvanů podle tvaru).

## Novinky 1.7.0
- **Zóny zásahu:** zásahové zóny hráčů se pohybují s animací (hlava = celá helma, trup, pánev, ruce a nohy). Zásah do končetin dává 75 % poškození (u ufounů 80 %). Ufouni mají férové slabé místo na hlavě, kolos a boss navíc svítící jádro na hrudi, dron kopuli a spodní jádro.
- **Skiny zbraní** (Nastavení → SKIN ZBRANÍ): Standard, Poušť, Les, Zima, Tygr, Zlato, UFO.
- **Nový granát** (tříštivý, s pojistkou a blikající diodou, která zrychluje před výbuchem) a ruka s granátem při hodu.
- **Nové zvuky zbraní:** vrstvené výstřely (prásknutí, úder, mechanika, nábojnice), dozvuk a ozvěna podle mapy (v kaňonu dlouhá ozvěna), tlumené vzdálené výstřely, vlastní zvuky přebíjení pro každou zbraň.
- **Mapy:** park – fontány, dětské hřiště, světlušky; poušť – tržní stánky, šňůry s prádlem, poletující prach; základna – heliport s vrtulníkem, otáčející se radar, větrný rukáv, žhavé částice.
- Ufouni se už neobjevují mimo hratelnou oblast (za stěnami kaňonu apod.).

## Licence modelů
Postavy a rekvizity ve složce `game/models` pochází z **Toon Shooter Game Kit** od [Quaternius](https://quaternius.com) – licence **CC0 1.0** (public domain).

## Co ve hře je
- **Ufouni:** Šedivec (plazmová pistole), Lovec (rychlý, skáče a kouše), Dron (létá a krouží), Kolos (těžký kanón, dupnutí) a **VLÁDCE** – boss každou 5. vlnu
- **Zbraně:** pistole P226, M4A1 s kolimátorem, brokovnice M870, ukořistěná plazmová puška, raketomet RL-4, granáty, rychlý útok nožem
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

Testovací balíčky sestaví GitHub Actions po odeslání commitu se značkou `[rc-build]` do `developer`. Po úspěšném sestavení jsou v sekci Artifacts příslušného běhu. Stabilní vydání zůstává beze změny.

Pro stabilní vydání sjednoťte verzi v balíčku, zdrojích, nabídce a dokumentaci, spusťte `npm run build:src` a použijte značku `[release]` ve zprávě commitu do `main`.

### Struktura
```
game/            hra (index.html, style.css, game.js, lib/three + addons)
src/             zdrojové části game.js (core, textury, svět, efekty, zbraně, ufouni, hra)
electron/        desktopový obal
android/         Android projekt (Capacitor)
build/           ikony
.github/         automatické sestavení balíčků
```

Three.js © three.js authors, licence MIT. Modely zbraní a rukou: [autoři a licence](game/models/weapons/CREDITS.md). QR kódy: qrcode-generator (MIT), jsQR (Apache 2.0).

### Zvukové podklady RC5

Pro offline přehrávání jsou výřezy z dodaných nahrávek uložené v souboru `game/weapon-samples.js` jako mono PCM16.

- Karabina – microsammy, `microsammy-ak-47-firing-8760.mp3`
- Brokovnice – sovetsky_rastov72, `sovetsky_rastov72-saiga-12-sound-effect-303483.mp3`
- Ruční granát – `grenade-explosion-sound.mp3`

Licence zdrojových nahrávek se řídí podmínkami jejich autorů.
