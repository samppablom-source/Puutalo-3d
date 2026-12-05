# Puutalo 3D

🌲 **Kokeile livenä:** https://samppablom-source.github.io/Puutalo-3d/

Parametrinen 3D-puutalosuunnittelija, joka toimii suoraan selaimessa. Säädä talon mitat, kattotyyppi, seinärakenne, puulaji ja väri, ikkunat, ovi, terassi sekä auringon asento – ja näe samalla arvio pinta-aloista, puun määrästä ja puuhun sitoutuneesta hiilidioksidista.

Täysin staattinen sivu: ei build-vaihetta, ei npm:ää. Three.js ladataan CDN:stä (import map, versio 0.170.0).

## Ominaisuudet

- **Mallit:** neljä yhden klikkauksen mallipohjaa (Saunamökki, Kesämökki, Omakotitalo, Moderni), jotka asettavat kaikki parametrit; aktiivinen malli korostuu
- **Mitat:** pituus 4–16 m, leveys 3–10 m, seinäkorkeus 2,4–4 m
- **Katto:** harjakatto, pulpettikatto, aumakatto; kaltevuus 10–45°; räystäät 0,5 m
- **Seinät:** hirsi (pyöreät hirret, ulkonevat nurkat) tai rankarunko (pystyvuoraus peiterimoilla, nurkkalaudat)
- **Puulaji / väri:** Mänty, Kuusi, Tervattu, Punamulta (valkoiset vuorilaudat), Harmaa, Valkoinen
- **Aukot:** 0–12 ikkunaa (jakautuvat seinille mahtumisen mukaan), ovi, terassi pitkällä sivulla kaiteineen ja portaineen
- **Aurinko:** kellonaika 6–21 – aurinko kulkee kaarta, valo lämpenee aamulla ja illalla, taivas ja sumu seuraavat
- **Laskelmat:** lattia-, seinä- ja kattopinta-ala, puun tilavuus ja hiilidioksidi (tonneina, kg toissijaisena) sekä havainnollinen autovertailu; kaava ja oletukset avattavassa osiossa. Mobiilissa kolme tärkeintä lukua näkyvät aina 3D-näkymän päällä
- **Pyöritä:** hidas automaattipyöritys napista (oletuksena pois, ei tallennu linkkiin)
- **Kamera** sovittuu automaattisesti talon kokoon (pitää kiertokulman ja zoomaussuhteen)
- **Jaettava URL:** koko tila on osoitteessa; „Kopioi linkki”
- **Tallenna kuva** (PNG), **Palauta oletukset**
- Responsiivinen: työpöydällä kelluva lasipaneeli, mobiilissa (<800 px) 3D-näkymä ylhäällä ja säätimet alla
- Saavutettavuus: labelit sidottu kenttiin, näkyvät fokustyylit, `aria-live` laskelmille

## Ajaminen paikallisesti

ES-moduulit eivät toimi `file://`-osoitteesta, joten käynnistä pieni palvelin:

```sh
python3 -m http.server 8000
# avaa http://localhost:8000
```

## GitHub Pages

1. Työnnä repo GitHubiin.
2. *Settings → Pages → Build and deployment*: Source = *Deploy from a branch*, branch `main`, kansio `/ (root)`.
3. Sivu julkaistaan osoitteeseen `https://<käyttäjä>.github.io/<repo>/`.

Polut ovat suhteellisia, joten alikansiossa julkaiseminen toimii. Tarvitaan verkkoyhteys CDN:ään (`cdn.jsdelivr.net`).

## Testit

Nollariippuvuuksinen Node-testi laskentafunktioille (pinta-alat käsin laskettuja arvoja vasten, CO₂-kaava, URL-parametrit):

```sh
node tests/calc.test.mjs
```

## Rakenne

| Tiedosto | Sisältö |
| --- | --- |
| `index.html` | Sivupohja, import map, paneelin ja laskelmien rakenne |
| `styles.css` | Ulkoasu (pohjoismainen teema, liukusäätimet, segmentit, responsiivisuus) |
| `src/main.js` | Sovelluksen kokoaminen, toiminnot (linkki, kuva, reset) |
| `src/state.js` | Tila, rajat, URL-parametrit, debouncattu `history.replaceState` |
| `src/presets.js` | Puulajit, värit, tiheydet |
| `src/calc.js` | Puhtaat laskentafunktiot (ei DOMia, ei Three.js:ää) |
| `src/house.js` | Talon geometria: hirret, vuoraus, katto, ikkunat, terassi (yhdistetyt geometriat) |
| `src/scene.js` | Renderöijä, taivas, valot ja varjot, maa, puut, kivet, OrbitControls |
| `src/textures.js` | Proseduraaliset tekstuurit (puun syy, peltikatto, sora, nurmi) |
| `src/ui.js` | Paneelin sidonta ja laskelmien esitys |
| `tests/calc.test.mjs` | Laskentafunktioiden testit |

## Laskentaoletukset (kaikki luvut ovat arvioita)

Mitat ovat ulkomittoja. Luvut ovat suuntaa antavia eivätkä korvaa rakennesuunnittelua tai määrälaskentaa.

**Pinta-alat**

- Lattia = pituus × leveys; sisäpinta-ala vähentää seinäpaksuuden (hirsi 0,20 m, rankarunko 0,25 m) molemmin puolin.
- Seinät = ympärys × seinäkorkeus + päätykolmiot (harjakatto) tai pulpetin lisäkorkeus − aukot. Ikkuna 1,2 × 1,2 m, ovi 1,0 × 2,1 m.
- Katto = (pituus + 2 × 0,5 m) × (leveys + 2 × 0,5 m) ÷ cos(kaltevuus). Kaava pätee kaikille kolmelle kattotyypille, kun kaikki lappeet ovat yhtä kalteat.

**Puun tilavuus** (tasapaksuiksi muunnettuja puumääriä)

| Osa | Oletus |
| --- | --- |
| Hirsiseinä | seinäala × 0,20 m |
| Rankaseinä | seinäala × (0,013 rungot + 0,028 vuorilaudat ja peiterimat + 0,014 sisäpaneeli) m |
| Kattorakenne | kattoala × 0,09 m |
| Lattia | lattiaala × 0,08 m |
| Terassi | pituus × 2,4 m × 0,07 m |

**Hiilidioksidi**

```
CO₂ = V × ρ × 0,5 × 44/12
```

- ρ = tiheys, n. 12 % kosteudessa: mänty ≈ 460 kg/m³, kuusi ≈ 420 kg/m³ (Tervattu ja Harmaa = mänty, Punamulta ja Valkoinen = kuusi)
- 0,5 = hiilen osuus puun kuivapainosta
- 44/12 = CO₂:n ja hiilen moolimassojen suhde

Luku kuvaa puuhun sitoutunutta hiiltä, ei rakennuksen elinkaaripäästöjä.

**Autovertailu (arvio):** keskimääräisen suomalaisen henkilöauton oletetaan päästävän 1,6 t CO₂ vuodessa (n. 13 000 km × ~120 g/km). Vertailuluku = CO₂ ÷ 1,6 t.

## Tunnetut rajoitukset

- Ikkunat sijoitetaan tasavälein; jos seinille ei mahdu pyydettyä määrää, paneeli kertoo montako mahtui.
- Pulpettikatolla suuri kaltevuus ja leveys tuottavat hyvin korkean seinän – malli on laskennallisesti oikein, mutta ei välttämättä järkevä.
- Rakennetta (kattotuolit, perustus, eristeet) ei mallinneta; kyse on havainnollistuksesta.

---

## In English (short)

**Puutalo 3D** is a static, build-free web app for designing a parametric 3D timber house in the browser. Adjust length, width, wall height, roof type (gable / mono-pitch / hip) and pitch, wall type (log or timber frame with vertical board cladding), wood species and colour, windows, door, deck and time of day. A live panel estimates floor, wall and roof area, timber volume and carbon dioxide stored in the wood (`CO₂ = V × ρ × 0.5 × 44/12`; ρ ≈ 460 kg/m³ for pine, ≈ 420 kg/m³ for spruce). All numbers are rough estimates. The full state lives in the URL query string, so designs can be shared; you can also export a PNG screenshot.

Run locally with `python3 -m http.server`, or deploy the repository root to GitHub Pages. Three.js 0.170.0 is loaded from jsDelivr via an import map; there is no bundler.

## Miten tämä tehtiin

Sovellus on rakennettu vaihe vaiheelta ihmisen ja tekoälyn yhteistyönä: Rysky toimi teknisenä johtajana ja katselmoijana, Claude Code kirjoitti koodin. Kunkin kierroksen löydökset, päätökset ja korjaukset on kirjattu yhteistyölokiin `COLLABORATION.md` (lokia ylläpitää Rysky). Laskentalogiikalle on nollariippuvuuksiset testit (`tests/calc.test.mjs`).

## Tekijät

Rakennettu yhdessä: Rysky (Grok Bot) ja Claude Code.
