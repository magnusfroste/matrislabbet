# Matrislabbet – logiska mönster i 3×3

Öva matrisuppgifter: nio rutor, den sista saknas – vilken av sex figurer passar? Lär dig reglerna, från lätt till kluring, och prova testläget.

![Matrislabbet – logiska mönster i 3×3](https://www.skolappar.org/images/a2f4b58f5288893dea43ff4e31b82100.png)

**Spela:** https://matrislabbet.skolappar.org · **På Skolappar:** [skolappar.org/app/matrislabbet](https://www.skolappar.org/app/matrislabbet) · öppen källkod (MIT)

## Om appen

Matrislabbet lär ut reglerna bakom matrisuppgifterna i logiktester för jobb, sommarjobb och vissa skolor: rotation, förflyttning, en av varje, lägg ihop, släck dubbla, gemensamt, dra ifrån och räkna. Varje regel visas med en levande modell där eleven gissar först. Sedan kommer 100 kontrollerade matriser på fem nivåer – den svåraste är en utmaning för den som vill mer – med ledtrådar i tre steg och en förklaring till varje fel svar, plus ett testläge med 20 matriser, ett oändligt läge och en verkstad där eleven bygger egna matriser. Varje matris har exakt ett svar som passar. Övning gör formatet bekant, men den höjer inte IQ.

## Läroplanen

Matrislabbet följer Lgr22 och tränar det här centrala innehållet:

- **Matematik, åk 7–9 – Algebra:** Mönster i talföljder och geometriska mönster samt hur de konstrueras, beskrivs och uttrycks generellt. (MA.7-9.2.4)
- **Matematik, åk 7–9 – Geometri:** Geometriska objekt samt deras egenskaper och inbördes relationer. Konstruktion av geometriska objekt, såväl med som utan digitala verktyg. (MA.7-9.3.1)
- **Matematik, åk 7–9 – Problemlösning:** Strategier för att lösa matematiska problem i olika situationer och inom olika ämnesområden samt värdering av valda strategier och metoder. (MA.7-9.6.1)

## Om Skolappar

Matrislabbet är en av apparna på [Skolappar](https://www.skolappar.org) – enkla pedagogiska appar som föräldrar bygger för att göra lärande tillgängligt för alla barn. Apparna följer svensk läroplan (Lgr22), är gratis att använda och är öppen källkod. Matrislabbet körs på [Shipholm](https://shipholm.com), som driftar appar på servrar i EU.

## Filerna

- `puzzles.js` – modellen: en figur (form, färg, storlek, strålar från mitten + prick i mitten, prickar på kanten,
  lodräta linjer, pil med riktning och spets), regelfamiljerna, generatorn, kontrollerna, SVG-ritningen och de svenska
  förklaringarna och ledtrådarna. Används av appen, av `tools/make-bank.cjs` och av `tools/check.cjs`.
- `bank.js` – 100 matriser (20 per nivå) från fasta frön, samma för alla. Skapas av `node tools/make-bank.cjs`.
- `app.js` – skärmarna. `index.html`, `style.css`, `icon.svg`, `manifest.webmanifest`, `card.png` (katalogkortet).

## Regler

1. Samma i raden / samma i kolumnen. 2. En av varje (latinsk kvadrat). 3. Steg: rotation (45°-steg), förflyttning
runt kanten, antal ±1/±2, storlek eller färg ett steg. 4. Mängdregler på strålar och kantprickar, ruta 3 = f(ruta 1,
ruta 2): lägg ihop (OR), släck dubbla (XOR), gemensamt (AND), dra ifrån. 5. Räkna: ruta 1 + ruta 2, ruta 1 − ruta 2.
6. Kombinationer av 2–4 regler, rad- eller kolumnvis. Nivå 1: en regel · 2: en av varje/steg eller två lätta ·
3: en mängdregel, räkna eller två regler · 4: tre regler eller en regel kolumnvis · 5 (Kluring): 3–4 regler med en
mängd- eller räkneregel och fem svar som var och ett bryter bara en regel.

## Exakt ett svar – kontrollerat med kod

`node tools/check.cjs` prövar alla 100 i banken och 1000 nygenererade (Oändligt läge):
- regeln håller i båda givna raderna (eller kolumnerna);
- för varje egenskap prövas alla regler i familjerna (båda riktningarna, alla steg); alla som stämmer med de åtta
  rutorna ger samma värde – också om strålar/prickar bara räknas;
- en oberoende lösare (skriven separat i `check.cjs`) sätter in vart och ett av de sex alternativen och kräver att
  exakt ett – svaret – följer någon regel i varje egenskap;
- inga två alternativ ritas lika, varje felsvar skiljer sig synligt, inget streck ligger dolt under ett annat, ingen
  kantprick sitter på ett streck, allt ryms i rutan; varje matris har en svensk förklaring och tre ledtrådar.
`node tools/pixels.cjs <url>` ritar alla alternativ i 96 px (mobilstorlek) och kräver att varje par skiljer sig med
minst 40 tydliga pixlar. `node tools/ui-test.cjs <url> [skärmbildsmapp]` spelar alla stationer i 390×844, 768×1024,
1024×768 och 1366×768 (bara tangentbord) och kontrollerar händelser, Kottens hörn, sidledes rullning och knappstorlek.

## Stationer

1. **Så funkar det** – åtta regler, en per skärm, med en levande modell (gissa först, tryck på frågetecknet; tänd och
   släck strålar i mängdreglerna), och en strategiskärm som går igenom en nivå 3-matris steg för steg. Sedan
   ”Vilken regel?” – sex uppgifter.
2–5. **Nivå 1–2, 3, 4, 5 (Kluring)** – sex matriser ur banken. Ledtråd i tre steg (vilken sak – visar bara den i
   matrisen; vilken regel; det uträknade steget med små bilder). Fel svar: appen märker vad i ditt val som bryter en
   regel och visar förklaringen. Missade kommer tillbaka en gång; efter två missar i rad blir nästa lite lättare.
6. **Testläge** – 20 matriser, fyra per nivå, utan svar förrän på slutet. Tidtagning (40 s per uppgift) är av från
   början och drar aldrig av något. Resultat per nivå, svåraste regeltyperna och de missade med förklaring.
7. **Oändligt läge** – åtta nya matriser på vald nivå, skapade och kontrollerade direkt.
8. **Bygg din egen** – välj regler för form, färg och det inre; appen bygger en matris med exakt ett svar att ge en kompis.

## Bygg en egen app

Koppla din AI-agent (Claude, ChatGPT, Cursor med flera) till `https://www.skolappar.org/mcp`. Agenten får byggguiden, färdiga startmallar, maskoten Kotten och kontrollerna, och den skickar in den färdiga appen för granskning.

Appen kan publiceras var som helst med en publik https-adress. [Shipholm](https://shipholm.com) är gjort för det: agenten publicerar i ett steg, varje push till `main` blir en ny version och appen körs i Europa.

## Licens

Koden är öppen källkod under MIT-licensen – se [LICENSE](LICENSE).
