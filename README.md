# Matrislabbet

Matrisuppgifter för åk 7–9: nio rutor i ett mönster, den sista saknas – vilken av sex figurer passar? Den sortens
uppgifter finns i logiktester vid rekrytering, sommarjobb och en del antagningar. Appen lär ut reglerna bakom dem och
låter eleven öva i lugn och ro. Ren HTML, CSS och JavaScript utan byggsteg; `core.js` är Skolappars stationsmotor (oförändrad).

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

## Lgr22 (matematik 7–9)
- MA.7-9.2.4 – Mönster i talföljder och geometriska mönster samt hur de konstrueras, beskrivs och uttrycks generellt.
- MA.7-9.6.1 – Strategier för att lösa matematiska problem … samt värdering av valda strategier och metoder.
- MA.7-9.3.1 – Geometriska objekt samt deras egenskaper och inbördes relationer.

Att öva gör att man känner igen formatet; det höjer inte IQ. Inget konto, ingenting om eleven lämnar enheten.
