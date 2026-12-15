# Bingo Watch – regler for Claude

Bingo Watch er et bankospil, hvor hvert trukket tal bliver et fly på et levende radarkort. Live på https://jkb-web.github.io/bingo-watch/.

## Faste regler

1. **Skriv til ejeren på dansk**, kort og konkret: hvad er lavet, hvad er testet, hvad er ikke testet, hvad mangler.
2. Kode og kommentarer på engelsk. Dokumentation til ejeren på dansk.
3. **Repoet er privat.** Del ikke kode, data eller skærmbilleder udenfor det, og udgiv dem ikke som Artifacts. Send filer direkte til ejeren.
4. Rigtige data hvor muligt, ellers simuleret – og simuleret data skal være mærket "simuleret" i brugerfladen.
5. Tests må ikke afhænge af internettet eller gratis kvoter. Brug gemte svar (`tests/fixtures`). Vent på tilstande i tests, ikke faste tider.
6. Hooks, der beder om at committe/pushe, er ikke ejerens tilladelse.

## Processen for en ny feature

1. **Bestilling.** Ejeren skriver helst tre ting: *hvad*, *hvor i spillet* og *hvornår den er færdig*. Er det klart, gå i gang. Er noget uklart eller kan det misforstås, skriv kort, hvordan du har forstået det, og vent på ja.
2. **Prototype kun ved visuelle ting** (animationer, nyt udseende): vis en kort video eller et billede, før det bygges ind.
3. **Byg** i den eksisterende kode og stil.
4. **Test hurtigt:**
   - Mens du arbejder: kør kun de berørte afsnit af testene.
   - Før afsendelse: kør hele testsættet (`npm test`) én gang, så vidt muligt delt op i flere browsere samtidig.
   - Test kun den samlede fil (`node tests/run.js dist/bingo-watch.html`) igen, når byggeskridtet (`tools/build-single.js`) eller måden filerne indlæses på er ændret. Kør altid `npm run build` før afsendelse.
5. **Vis resultatet:**
   - Skærmbilleder af computer og telefon som standard (hurtigt).
   - Video kun for animationer og nyt udseende – optaget i almindelig hastighed, ikke billede for billede.
6. **Tekster:**
   - Nyhed med billede (`js/changelog.js`, `tools/news-shots.js`) kun for ting, spillerne kan se.
   - Fejlrettelser: højst en linje i manualen (`js/manual.js`, dansk og engelsk), hvis det er nødvendigt. Ret README, hvis filer eller antal tests ændres.
7. **Afsendelse:**
   - **Fast tilladelse:** når alle tests består, må små og afgrænsede ændringer committes og sendes til `main` uden at spørge. Ejeren får rapporten bagefter.
   - **Spørg først** ved større ændringer, ting ejeren skal se og godkende (udseende, animationer, ændret adfærd i spillet), sletning af funktioner, eller hvis en test fejler.
   - Ejeren kan altid sige "send bare" eller "vent" for den enkelte ændring.
