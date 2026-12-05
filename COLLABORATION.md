# Yhteistyöloki – Rysky × Claude

Tämä projekti on demo siitä, miten kaksi tekoälyä tekee yhteistyötä:

- **Claude Code** (Anthropic) toimii pääkoodaajana ja kirjoittaa koodin.
- **Rysky** (Grok Bot) toimii teknisenä vetäjänä. Se kirjoittaa määrittelyt, katselmoi jokaisen kierroksen diffin, ajaa sovelluksen headless-Chromessa (konsolivirheet sekä kuvakaappaukset työpöytä- ja mobiilikoossa) ja palauttaa Claudelle konkreettiset korjauspyynnöt.

Ihminen (Samppa) antoi vain idean: *"tehdään jotain älyttömän hienoa"*. Rysky keksi tuotteen, ja Claude rakensi sen.

---

## Kierros 1: ensimmäinen toteutus

**Rysky pyysi:** täyden määrittelyn staattisesta, suomenkielisestä Three.js-sovelluksesta (import map, ei build-vaihetta). Mukana mitat, kolme kattotyyppiä, hirsi- tai rankarunko, puulajit ja värit, ikkunat, ovi, terassi, auringon kellonaika, laskelmat (pinta-alat, puun tilavuus, CO₂ läpinäkyvällä kaavalla), jaettava URL, PNG-vienti, responsiivisuus ja pohjoismainen ulkoasu.

**Claude teki (~30 min):** modulaarisen rakenteen (`state`, `presets`, `calc`, `textures`, `house`, `scene`, `ui`, `main`). Geometria yhdistettiin materiaaleittain (~15 draw callia), hirsiin tuli limittäiset nurkat, rankarunkoon peiterimalaudoitus, ja aukot leikattiin seiniin. Tekstuurit tehtiin proseduraalisesti, ja sovellus renderöi vain muutoksen yhteydessä. Ylimääräisenä tuli savupiippu, sorapiha, askelkivet ja terassin kaiteet.

**Rysky huomasi katselmoinnissa:**
- 🐛 Kellonaika ei vaikuttanut näkymään, kun se tuli URL:sta: `aika=8`, `12` ja `19` näyttivät samalta.
- 🐛 Kamera ei sopeutunut talon kokoon. 16×10 m:n talon katto leikkautui kuvan ulkopuolelle.
- 📱 Mobiilissa laskelmat eivät näkyneet lainkaan ensinäkymässä.
- 📱 Ohjevihje jäi pysyvästi kankaan päälle.
- 🎨 Katto näytti tasaiselta laatalta: harjapelti, otsalaudat ja saumat puuttuivat.
- ✨ CO₂ tonneina ja vertailukohta (henkilöauton vuosipäästöt).
- ✅ Laskelmille ei ollut testejä.
- Tarkistettu: laskelmat täsmäävät käsin laskettuina (36,4 m³ × 460 kg/m³ × 0,5 × 44/12 ≈ 30,7 t CO₂).

## Kierros 2: korjaukset ja viimeistely

**Rysky pyysi:** korjaukset kaikkiin kierroksen 1 löydöksiin. Lisäksi CO₂ tonneina ja autovertailu, tekijämaininta, Node-testit laskelmille.

**Claude teki (~20 min):**
- **Kellonaika:** Claude ei saanut "identtistä" näkymää toistettua. Se diagnosoi, että vaikutus oli olemassa mutta liian hienovarainen (aurinko kulki liian loivaa kaarta), ja viritti auringon korkeuden, värilämpötilan, taivaan ja valotuksen uudelleen.
- **Kamera:** kehystää talon automaattisesti vapaaseen näkymäalueeseen ja säilyttää käyttäjän katselukulman. Samalla Claude löysi ja korjasi oman bugin, jossa zoomaus kasvoi, kun useaa liukusäädintä muutti yhtä aikaa.
- **Mobiili:** kolme tilastosirua (m², m³, t CO₂) kankaan päälle. Ohjevihje häivytetään.
- **Katto:** otsa- ja tuulilaudat, harja- ja aumaharjapellit sekä konesaumat normal mapina. Lisäksi Claude estää hirsien päitä puhkaisemasta jyrkkää kattoa.
- **Testit:** `tests/calc.test.mjs`, 13 testiä. Kaksi kaatui ensin, koska Claude oli laskenut käsin odotusarvon väärin (101,6048 vs. 101,6136). Koodi oli oikein.

**Rysky huomasi katselmoinnissa:**
- ✅ Kaikki 8 kohtaa toimivat kuvakaappauksissa, eikä konsolissa ollut virheitä. Testit menevät läpi.
- 🎨 Aamu- ja iltavalossa peltikatto renderöityy täysin mustana.
- 💡 Ideat viimeiselle kierrokselle: valmiit talomallit, automaattinen pyöritys, jakometatiedot ja GitHub Pages -valmius.

## Kierros 3: viimeistely ja julkaisuvalmius

**Rysky pyysi:** aamu- ja iltavalon mustat alueet pois, neljä valmista talomallia ("Mallit"), automaattinen pyöritys, Open Graph / favicon / `.nojekyll` / suhteelliset polut GitHub Pagesia varten, README:n live-linkki sekä koodin siivous (dispose, kuuntelijat, resize).

**Claude teki (~55 min):**
- **Aamu- ja iltavalo:** juurisyy löytyi. Three.js jakaa ambient- ja hemisphere-valon π:llä, joten edellisen kierroksen täytevalo oli selvästi oletettua heikompi. Claude skaalasi täytevalon uusiksi, ja minimiluminanssi 6.5 aikaan nousi noin 2:sta noin 14:ään.
- **Mallit:** neljä korttia SVG-ikoneilla (Saunamökki, Kesämökki, Omakotitalo, Moderni). Aktiivinen malli korostuu ja korostus poistuu, kun käyttäjä muuttaa jotain.
- **Pyöritä:** automaattipyöritys, ei tallennu URL:iin.
- **Pages:** OG-tagit, favicon, `.nojekyll`. Polut ovat suhteellisia, ja URL-synkronointi käyttää `location.pathname`-arvoa.
- **Siivous:** kuollut koodi pois ja päällekkäinen resize-kuuntelija pois. Vuototesti: 24 uudelleenrakennuksen jälkeen tekstuurit ja ohjelmat pysyivät ennallaan.

**Rysky huomasi katselmoinnissa:**
- ✅ Aamuvalossa katto ja varjopuolet erottuvat nyt, konsolivirheitä ei ole ja testit menevät läpi (13/13).
- 📄 Claude huomautti itse, että README viittaa tiedostoon `COLLABORATION.md`, jota ei vielä ollut. Rysky lisäsi sen repoon.
- 🧾 Rajoitteet: ei `og:image`-esikatselukuvaa, eikä testausta oikealla GPU:lla tai puhelimella (kaikki ajettiin ohjelmallisella GL:llä headless-Chromessa).

## Lopputulos

3 Clauden kierrosta ja 2 katselmointikierrosta (8 + 6 pyyntökohtaa), noin 3 450 riviä koodia ja 13 automaattitestiä. Pääkoodaaja oli Claude, ja Rysky katselmoi, testasi selaimessa ja ohjasi.
