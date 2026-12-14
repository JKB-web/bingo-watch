// Bingo Watch – manual.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// MANUAL (in-app help, Danish + English)
// =====================================================================
const K = k => `<kbd>${k}</kbd>`;
const I = i => `<span class="material-icons-outlined mi">${i}</span>`;
const MANUAL = [
    { id: 'start', icon: 'rocket_launch',
      da: { t: 'Kom godt i gang', h: `
        <p>Bingo Watch er en banko-opråber med et levende flykort. Hvert trukket tal bliver til et fly, der letter fra en lufthavn og flyver en realistisk rute hen over kortet.</p>
        <h4>Sådan kører du et spil</h4>
        <ol>
          <li>Vælg <b>Dansk</b> eller <b>English</b> i velkomstvinduet og tryk <b>Bekræft &amp; start</b>. Er det en ny aften, åbner aftenens trin med det samme. Radaren tænder, når aftenen starter (<b>Start spil 1</b>) – eller lige efter Start, hvis du fortsætter en aften: en stråle går én gang rundt om din lufthavn og viser dagens nedbør, lufthavnene og aftenens fly (en ny aften har ingen endnu). Så toner spillet frem under den. Et klik eller en tast springer den over.</li>
          <li>Vælg hvad der spilles om øverst i <b>Flight Deck-kontrol</b>: <i>1 række</i>, <i>2 rækker</i> eller <i>Fuld plade</i>.</li>
          <li>Tryk <b>Træk nummer</b> eller ${K('Mellemrum')}. Tallet ruller, lander og et nyt fly letter.</li>
          <li>Når nogen råber banko: tryk <b>Banko</b> i topbjælken (eller ${K('B')}). <b>Tjek plade</b> åbner med feltet klar – skriv plade-ID'et og tryk <b>Godkend gevinst</b>. Bagefter trykker du <b>Videre til …</b>.</li>
          <li>Til næste spil trykker du <b>Næste spil</b>. Skal det samme spil startes forfra, trykker du <b>Nulstil spil</b>.</li>
        </ol>
        <div class="tip">${I('tips_and_updates')} Har du en projektor eller et TV: læg hovedskærmen derop, og åbn <b>Opråber-skærmen</b> (${K('O')}) på din egen skærm. Så styrer du spillet derfra.</div>
        <h4>Skærmens dele</h4>
        <ul>
          <li><b>Topbjælken</b>: logo, Banko (tjek en plade), Næste spil, Nulstil spil, UTC-ur, opråber-skærm, sæson, lys/mørk og indstillinger.</li>
          <li><b>Sidemenuen</b> til venstre: åbner og lukker vinduerne (${I('menu')} folder den ud med navne).</li>
          <li><b>Kortet</b> i baggrunden med fly, ruter, lufthavne og vejrlag.</li>
          <li><b>Værktøjslinjen</b> til højre: zoom, globus, ringe, radar, vejrlag og sol.</li>
          <li><b>De runde knapper</b> nederst til højre: fuldskærm, lyd, fortryd og autopilot.</li>
          <li><b>Statistik</b> nederst i midten: trukket, tilbage og flyvetid.</li>
        </ul>` },
      en: { t: 'Getting started', h: `
        <p>Bingo Watch is a bingo caller with a live flight map. Every number drawn becomes an aircraft that takes off from an airport and flies a realistic route across the map.</p>
        <h4>Running a game</h4>
        <ol>
          <li>Choose <b>English</b> or <b>Dansk</b> in the welcome window and press <b>Confirm &amp; launch</b>. For a new evening, the evening's steps open straight away. The radar comes on when the evening starts (<b>Start game 1</b>) – or right after Start if you continue an evening: a beam sweeps once around your airport and shows today's precipitation, the airports and the evening's flights (a new evening has none yet). Then the game fades in under it. A click or a key skips it.</li>
          <li>Choose what is being played for at the top of <b>Flight Deck Control</b>: <i>1 row</i>, <i>2 rows</i> or <i>Full card</i>.</li>
          <li>Press <b>Draw number</b> or ${K('Space')}. The number rolls, lands and a new aircraft takes off.</li>
          <li>When someone calls bingo: press <b>Banko</b> in the top bar (or ${K('B')}). <b>Verify Win</b> opens with the field ready – type the card ID and press <b>Approve win</b>. Then press <b>On to …</b>.</li>
          <li>For the next game press <b>Next game</b>. To start the same game over, press <b>Reset game</b>.</li>
        </ol>
        <div class="tip">${I('tips_and_updates')} With a projector or TV: put the main screen up there and open the <b>caller screen</b> (${K('O')}) on your own monitor to run the game from there.</div>
        <h4>The parts of the screen</h4>
        <ul>
          <li><b>Top bar</b>: logo, Banko (check a card), Next game, Reset game, UTC clock, caller screen, season, light/dark and settings.</li>
          <li><b>Side menu</b> on the left: opens and closes the windows (${I('menu')} expands it with names).</li>
          <li><b>The map</b> in the background with aircraft, routes, airports and weather layers.</li>
          <li><b>Toolbar</b> on the right: zoom, globe, rings, radar, weather layers and sun.</li>
          <li><b>Round buttons</b> bottom right: fullscreen, sound, undo and autopilot.</li>
          <li><b>Stats</b> bottom centre: drawn, remaining and flight time.</li>
        </ul>` } },
    { id: 'news', icon: 'new_releases',
      da: { t: 'Nyheder', get h() { return changelogManualHtml('da'); } },
      en: { t: 'What\u2019s new', get h() { return changelogManualHtml('en'); } } },
    { id: 'deck', icon: 'flight_takeoff',
      da: { t: 'Flight Deck – træk tal', h: `
        <ul>
          <li><b>Der spilles om</b>: 1 række, 2 rækker eller Fuld plade. Bruges af <i>Tjek plade</i> og vises på storskærmen.</li>
          <li><b>Det store tal</b> er det senest trukne. Under det står <b>Forrige</b> med de fem tal før, og et kaldenavn for tallet (fx “Den tykke dame”).</li>
          <li><b>Træk nummer</b> / ${K('Mellemrum')} trækker et tilfældigt tal blandt dem, der er tilbage. Man kan ikke komme til at trække to på én gang, og der trækkes aldrig et tal to gange.</li>
          <li>${I('dvr')} åbner <b>Opråber-skærmen</b>, ${I('tv')} åbner <b>Storskærmen</b>.</li>
        </ul>
        <h4>Autopilot</h4>
        <p>${I('hdr_weak')} eller ${K('A')} trækker automatisk med det interval, du vælger under Indstillinger → Generelt (standard 5 sek.). Tryk igen for at stoppe. Autopilot stopper også, når du trykker BANKO!.</p>
        <h4>Fortryd og fejl</h4>
        <ul>
          <li>${I('undo')} <b>Fortryd</b> fjerner det sidste tal igen – også flyet og linjen i Aktive fly.</li>
          <li>I <b>manuel tilstand</b> kan du fjerne et hvilket som helst tal ved at klikke på det i talgitteret (du bliver spurgt først).</li>
        </ul>
        <h4>Spillet bliver gemt</h4>
        <p>Alt gemmes løbende i browseren: trukne tal, flyvetid, runde, sprog og flyene. Lukker browseren, eller opdaterer nogen siden, kommer spillet tilbage, og flyene er fløjet videre imens.</p>
        <h4>Aftenen gøres klar</h4>
        <p>Første gang – og når du trykker <b>Start ny aften</b> – går du gennem fire trin:</p>
        <ol>
          <li><b>Spillemåde</b>: printede plader, egne plader eller begge dele – og om hver spiller spiller én eller flere plader ad gangen.</li>
          <li><b>Plader</b> (ikke ved egne plader): antal spillere og spil. <b>Lav og print plader</b> laver pladerne og sender dem til print. Pladerne får en <b>kode</b> på fire tegn (fx K7MX), som står på hver plade. Vil du bruge plader fra en tidligere aften, vælger du aftenen på listen eller skriver koden fra pladerne og trykker <b>Hent</b>.</li>
          <li><b>Gaver</b>: antal små og store gaver til gavefordelingen.</li>
          <li><b>Klar</b>: et overblik, og <b>Start spil 1</b>. Først her nulstilles den forrige aften.</li>
        </ol>
        <p>Spillemåden og pladerne ligger fast resten af aftenen. ${I('tune')} ved spilnummeret viser aftenen og dens kode, kan printe pladerne igen og starte en ny aften.</p>
        <div class="tip">${I('tips_and_updates')} Alle printede plader gemmes i browseren med deres kode – også hvis du lukker trinene uden at starte. Kommer du til at starte en ny aften med nye plader, kan du altid hente de gamle frem igen med koden. Pladerne gemmes kun på den computer og i den browser, hvor de blev lavet (de 40 nyeste).</div>
        <h4>Spil 1, 2, 3 …</h4>
        <p>Øverst i Flight Deck står hvilket <b>spil</b> der kører. Et spil går fra 1 række til 2 rækker til fuld plade på de samme tal. Spil 1 spilles på <i>SPIL 1</i>-pladerne, spil 2 på <i>SPIL 2</i> osv.; når pladerne er brugt, starter det forfra med SPIL 1.</p>
        <p>Hvert spil har sine <b>egne tal</b>. Kommer du til at skifte spil med pilene ved spilnummeret, er tallene der stadig, når du går tilbage – og det nye spil får ikke det gamle spils tal.</p>
        <ul>
          <li>Appen holder ikke selv øje med pladerne – det gør spillerne. Når nogen råber banko, trykker du <b>Banko</b> i topbjælken eller <b>Tjek plade</b> i Flight Deck, skriver pladens ID, og er den gyldig, trykker du <b>Godkend gevinst</b>. Tjek plade åbner ved siden af Flight Deck, og knappen <b>Videre til …</b> står både der og i Flight Deck.</li>
          <li>Spilles der kun på <b>egne plader</b>, åbner <b>Banko</b> i stedet et felt i Flight Deck: skriv vinderens navn eller pladenummer (eller lad det stå tomt) og tryk <b>Godkend gevinst</b>.</li>
          <li>Når der er en vinder i runden, kommer knappen <b>Videre til 2 rækker</b> → <b>Videre til fuld plade</b> → <b>Næste spil</b>. Det nye spil starter med en tom tavle – det forrige spils tal gemmes, og vinderlisten bliver.</li>
          <li>Spiller nogen på <b>egne plader</b>, kan appen ikke se dem. Så siger den aldrig, at der ikke er nogen vinder – du tjekker pladen og registrerer gevinsten.</li>
        </ul>
        <h4>Vindere</h4>
        <p>${I('emoji_events')} <b>Vindere</b> viser aftenens gevinster pr. spil: runde, plade, tallet der gav banko og hvor mange tal der var trukket. ✕ fjerner en gevinst, der er godkendt ved en fejl. <b>Vis på storskærm</b> viser listen for salen. <b>Start ny aften</b> åbner trinene til en ny aften.</p>
        <h4>Næste spil</h4>
        <p><b>Næste spil</b> i topbjælken eller ${K('R')} går videre til det næste spil efter alle de spil, der er spillet. Spillet, du forlader, gemmes med sine tal, og du kan gå tilbage til det med pilene ved spilnummeret. Står du på et tomt spil, sker der ingenting.</p>
        <h4>Nulstil spil</h4>
        <p><b>Nulstil spil</b> i topbjælken (på telefonen under <b>Mere</b>) starter det spil, du står på, forfra – fx efter en falsk start. Spillets tal, fly og vindere slettes, og runden går tilbage til 1 række. De andre spil røres ikke. Du bliver spurgt først.</p>` },
      en: { t: 'Flight Deck – drawing', h: `
        <ul>
          <li><b>Playing for</b>: 1 row, 2 rows or Full card. Used by <i>Verify Win</i> and shown on the big screen.</li>
          <li><b>The big number</b> is the latest draw. Below it, <b>Previous</b> shows the five before, plus a nickname for the number.</li>
          <li><b>Draw number</b> / ${K('Space')} draws a random number from those left. You cannot draw two at once, and a number is never drawn twice.</li>
          <li>${I('dvr')} opens the <b>caller screen</b>, ${I('tv')} opens the <b>big screen</b>.</li>
        </ul>
        <h4>Autopilot</h4>
        <p>${I('hdr_weak')} or ${K('A')} draws automatically at the interval set under Settings → General (default 5 s). Press again to stop. Autopilot also stops when you press BANKO!.</p>
        <h4>Undo and mistakes</h4>
        <ul>
          <li>${I('undo')} <b>Undo</b> removes the last number – including its aircraft and its line in Active Flights.</li>
          <li>In <b>manual mode</b> you can remove any number by clicking it in the number grid (you are asked first).</li>
        </ul>
        <h4>The game is saved</h4>
        <p>Everything is saved in the browser as you go: numbers, flight time, round, language and aircraft. If the browser closes or the page is reloaded, the game comes back and the aircraft have kept flying.</p>
        <h4>Setting up the evening</h4>
        <p>The first time – and when you press <b>Start a new evening</b> – you go through four steps:</p>
        <ol>
          <li><b>How to play</b>: printed cards, own cards or both – and whether each player plays one or several cards at a time.</li>
          <li><b>Cards</b> (not with own cards): the number of players and games. <b>Make and print cards</b> makes the cards and sends them to print. The cards get a four-character <b>code</b> (e.g. K7MX), printed on every card. To use the cards of an earlier evening, pick the evening in the list or type the code from the cards and press <b>Find</b>.</li>
          <li><b>Prizes</b>: the number of small and big prizes for the prize draw.</li>
          <li><b>Ready</b>: an overview, and <b>Start game 1</b>. Only now is the previous evening cleared.</li>
        </ol>
        <p>The way of playing and the cards stay fixed for the rest of the evening. ${I('tune')} next to the game number shows the evening and its code, can print the cards again and start a new evening.</p>
        <div class="tip">${I('tips_and_updates')} All printed cards are kept in the browser with their code – also if you close the steps without starting. If you start a new evening with new cards by mistake, you can always get the old ones back with the code. The cards are kept only on the computer and in the browser where they were made (the 40 newest).</div>
        <h4>Game 1, 2, 3 …</h4>
        <p>The top of the Flight Deck shows which <b>game</b> is running. A game goes from 1 row to 2 rows to full card on the same numbers. Game 1 is played on the <i>GAME 1</i> cards, game 2 on <i>GAME 2</i> and so on; when the cards are used up it starts over with GAME 1.</p>
        <p>Every game has its <b>own numbers</b>. If you switch game by mistake with the arrows next to the game number, the numbers are still there when you go back – and the new game does not get the old game's numbers.</p>
        <ul>
          <li>The app does not watch the cards itself – the players do. When someone shouts bingo, press <b>Banko</b> in the top bar or <b>Check card</b> in the Flight Deck, type the card ID, and if it is valid press <b>Approve win</b>. Verify Win opens next to the Flight Deck, and the <b>On to …</b> button is both there and in the Flight Deck.</li>
          <li>When only <b>own cards</b> are played, <b>Banko</b> opens a field in the Flight Deck instead: type the winner's name or card number (or leave it empty) and press <b>Approve win</b>.</li>
          <li>Once the round has a winner, the button <b>On to 2 rows</b> → <b>On to full card</b> → <b>Next game</b> appears. The new game starts with an empty board – the previous game's numbers are kept, and so is the winners list.</li>
          <li>When people play on <b>their own cards</b> the app cannot see them, so it never says there is no winner – you check the card and register the win.</li>
        </ul>
        <h4>Winners</h4>
        <p>${I('emoji_events')} <b>Winners</b> lists tonight's wins per game: round, card, the number that gave bingo and how many numbers were drawn. ✕ removes a win approved by mistake. <b>Show on big screen</b> shows the list to the room. <b>Start a new evening</b> opens the steps for a new evening.</p>
        <h4>Next game</h4>
        <p><b>Next game</b> in the top bar or ${K('R')} goes on to the next game after all games played. The game you leave is kept with its numbers, and you can go back to it with the arrows next to the game number. On an empty game nothing happens.</p>
        <h4>Reset game</h4>
        <p><b>Reset game</b> in the top bar (on a phone under <b>More</b>) starts the game you are on over – e.g. after a false start. The game's numbers, aircraft and winners are deleted and the round goes back to 1 row. The other games are not touched. You are asked first.</p>` } },
    { id: 'grid', icon: 'grid_on',
      da: { t: 'Talgitter og manuel tilstand', h: `
        <p><b>Talgitteret</b> viser 1–90. Trukne tal er markeret, og det seneste er fremhævet med accentfarven.</p>
        <h4>Manuel tilstand (fysiske kugler)</h4>
        <p>Bruger du rigtige kugler, så slå <b>Manuel tilstand</b> til under Indstillinger → Generelt. Klik derefter på tallet i gitteret, når kuglen kommer ud. Klik på et markeret tal for at fjerne det igen.</p>
        <p>Klik ignoreres, mens en automatisk trækning ruller, så der aldrig kommer to tal på én gang.</p>` },
      en: { t: 'Number grid and manual mode', h: `
        <p>The <b>number grid</b> shows 1–90. Drawn numbers are marked and the latest is highlighted in the accent colour.</p>
        <h4>Manual mode (physical balls)</h4>
        <p>If you use real balls, turn on <b>Manual mode</b> under Settings → General. Then click the number in the grid when the ball comes out. Click a marked number to remove it again.</p>
        <p>Clicks are ignored while an automatic draw is rolling, so two numbers never arrive at once.</p>` } },
    { id: 'flights', icon: 'radar',
      da: { t: 'Aktive fly', h: `
        <p>Hvert trukket tal bliver flyet <b>BNGO + tal</b> (fx BNGO24) mellem to af 112 lufthavne verden over.</p>
        <ul>
          <li><b>Listen</b> viser fly, afgangstid (STD), afgang, destination og ankomst (ETA) med en lille fremdriftsbjælke. Landede fly bliver grå.</li>
          <li><b>Klik på en række</b> for detaljer, og for at vælge flyet på kortet.</li>
          <li><b>Søg</b> på flynummer, lufthavn eller by.</li>
          <li><b>Flytyper</b>: hvert fly får en type, der passer til ruten – turboprop og regionaljets på korte ture, mellemjets på mellemdistance og store to- og firemotorers fly på langdistance. Ikonet på kortet viser typen (Embraer-jets med motorerne under vingerne, CRJ med motorerne bagpå, A380 bredere end 747), og flyvehøjde og fart følger den.</li>
          <li>${I('print')} printer en liste over de trukne tal med kaldenavne.</li>
        </ul>` },
      en: { t: 'Active flights', h: `
        <p>Every number drawn becomes flight <b>BNGO + number</b> (e.g. BNGO24) between two of 112 airports worldwide.</p>
        <ul>
          <li><b>The list</b> shows flight, departure time (STD), origin, destination and arrival (ETA) with a small progress bar. Landed flights turn grey.</li>
          <li><b>Click a row</b> for details and to select the aircraft on the map.</li>
          <li><b>Search</b> by flight number, airport or city.</li>
          <li><b>Aircraft types</b>: every flight gets a type that suits the route – turboprops and regional jets on short hops, medium jets on medium range and big twin and four-engine aircraft on long haul. The map icon shows the type (Embraer jets with the engines under the wings, the CRJ with them on the tail, the A380 wider than the 747), and cruise level and speed follow it.</li>
          <li>${I('print')} prints a list of the drawn numbers with their nicknames.</li>
        </ul>` } },
    { id: 'map', icon: 'public',
      da: { t: 'Kortet', h: `
        <h4>Fly og ruter</h4>
        <ul>
          <li>Den <b>stiplede linje</b> er flyets planlagte rute. Flyet følger den i lige stykker med bløde sving. Indimellem får det en genvej direkte til et punkt længere fremme, eller det flyver en kort omvej uden om vejr – som et rigtigt fly.</li>
          <li>Ruterne går <b>uden om lukket luftrum</b> efter EU-luftfartsmyndigheden EASA’s konfliktzone-advarsler (CZIB) og forbuddene i Rusland og Belarus. Spillets fly opfører sig som et europæisk flyselskab, så fly mellem Europa og Asien flyver via Kaukasus og Centralasien eller syd om. Slå zonerne til under ${I('layers')} Vejrlag → Advarsler → <i>Lukkede luftrum (EASA)</i>: <b>rød</b> er lukket (ruterne går uden om), <b>gul</b> er en advarsel, fx når et område kun er lukket under en vis højde – der må flyene krydse i marchhøjde. Klik på en zone for EASA’s advarsel, nummer og dato. Zonerne opdateres automatisk, når EASA ændrer deres liste.</li>
          <li>Det <b>farvede spor</b> bag flyet viser, hvor det har fløjet. Farven viser højden: lyseblå tæt ved jorden, mørkegrøn i marchhøjde. Ruten og sporet vises kun for det <b>valgte fly</b> – med 90 fly ville kortet ellers blive et virvar.</li>
          <li><b>Klik på et fly</b> for at vælge det (se “Flypanel og højdeprofil”). Klik et tomt sted på kortet for at fravælge det igen.</li>
        </ul>
        <h4>Lufthavne</h4>
        <p>De små prikker er lufthavne. <b>Hold musen over</b> en prik for navn, antal fly til og fra, og afstand fra den valgte lufthavn. <b>Klik</b> (eller tryk på mobilen) for lufthavnskortet:</p>
        <ul>
          <li><b>Trafik</b>: fly i luften herfra, fly på vej hertil med ETA, og fly der er landet. Tryk på et fly for at vælge det.</li>
          <li><b>Assistance ved landing</b>: tryk ${I('add_alert')} ud for et indgående fly og vælg ambulance, kørestol/PRM, brandberedskab, tekniker eller hurtig tankning. Flyet får et lille <b>+</b>, flypanelet viser bestillingen, og når flyet lander, får du besked om, at hjælpen står klar (simuleret).</li>
          <li><b>Kontakter</b>: gem dine egne telefonnumre (OPS/handling, ambulance, brand & redning, brændstof) og en note for hver lufthavn. De gemmes kun i denne browser, og numrene kan ringes op direkte fra mobilen. <b>Find online</b> søger efter lufthavnens kontaktoplysninger.</li>
          <li><b>Vejr her</b> skifter til lufthavnen og viser vejret i vejrvinduet.</li>
        </ul>
        <h4>Værktøjslinjen til højre</h4>
        <ul>
          <li>${I('add_circle_outline')} ${I('remove_circle_outline')} zoom ind og ud.</li>
          <li>${I('my_location')} centrér på den valgte lufthavn.</li>
          <li>${I('public')} skift mellem 2D-kort og 3D-globus.</li>
          <li>${I('track_changes')} rækkeviddecirkler og lufthavne.</li>
          <li>${I('layers')} vejrlag (se “Vejr”).</li>
          <li>${I('wb_sunny')} sol og dag/nat-grænse.</li>
        </ul>
        <p>Træk i kortet for at flytte det, scroll for at zoome. Koordinaterne for musen står nederst til venstre.</p>` },
      en: { t: 'The map', h: `
        <h4>Aircraft and routes</h4>
        <ul>
          <li>The <b>dashed line</b> is the planned route. The aircraft follows it in straight legs with smooth turns. Now and then it gets a shortcut direct to a fix further ahead, or flies a short detour round weather – like a real aircraft.</li>
          <li>Routes keep <b>out of closed airspace</b> according to the conflict zone bulletins (CZIB) of the EU aviation agency EASA and the Russian and Belarusian bans. The game’s aircraft behave like a European airline, so flights between Europe and Asia go via the Caucasus and Central Asia or further south. Show the zones under ${I('layers')} Weather layers → Warnings → <i>Closed airspace (EASA)</i>: <b>red</b> is closed (routes go round it), <b>amber</b> is caution, e.g. when an area is only closed below a certain level – aircraft may cross it at cruise level. Click a zone for EASA’s bulletin, number and date. The zones are updated automatically when EASA changes its list.</li>
          <li>The <b>coloured track</b> behind the aircraft shows where it has flown. The colour shows altitude: light blue near the ground, dark green at cruise. The route and track are only shown for the <b>selected flight</b> – with 90 aircraft the map would otherwise be a tangle.</li>
          <li><b>Click an aircraft</b> to select it (see “Flight panel and profile”). Click an empty spot on the map to deselect.</li>
        </ul>
        <h4>Airports</h4>
        <p>The small dots are airports. <b>Hover</b> a dot for its name, flights to and from it, and distance from the selected airport. <b>Click</b> (or tap on a phone) for the airport card:</p>
        <ul>
          <li><b>Traffic</b>: aircraft airborne from here, aircraft inbound with ETA, and aircraft that have landed. Tap a flight to select it.</li>
          <li><b>Assistance on arrival</b>: tap ${I('add_alert')} next to an inbound flight and choose ambulance, wheelchair/PRM, fire standby, technician or quick refuel. The aircraft gets a small <b>+</b>, the flight panel shows the request, and when it lands you are told that help is standing by (simulated).</li>
          <li><b>Contacts</b>: save your own phone numbers (OPS/handling, ambulance, fire & rescue, fuel) and a note for each airport. They are kept in this browser only, and the numbers can be called straight from a phone. <b>Look up</b> searches for the airport's contact details.</li>
          <li><b>Weather here</b> switches to the airport and shows its weather in the weather window.</li>
        </ul>
        <h4>Toolbar on the right</h4>
        <ul>
          <li>${I('add_circle_outline')} ${I('remove_circle_outline')} zoom in and out.</li>
          <li>${I('my_location')} centre on the selected airport.</li>
          <li>${I('public')} switch between the 2D map and the 3D globe.</li>
          <li>${I('track_changes')} range rings and airports.</li>
          <li>${I('layers')} weather layers (see “Weather”).</li>
          <li>${I('wb_sunny')} sun and day/night line.</li>
        </ul>
        <p>Drag the map to move it, scroll to zoom. The mouse coordinates are shown bottom left.</p>` } },
    { id: 'focus', icon: 'flight',
      da: { t: 'Flypanel og højdeprofil', h: `
        <p>Når du vælger et fly, åbner et panel i højre side, og en <b>højdeprofil</b> vises i bunden. Kortet og vinduerne rykker til side, så intet dækker hinanden.</p>
        <ul>
          <li><b>Flyvning</b>: ATC ID, registrering, dato, STD, afgang, destination, to alternative lufthavne (ALT1/ALT2) og ruten. Tryk på en lufthavn for at åbne lufthavnskortet.</li>
          <li><b>Omdirigér</b> ved ALT1/ALT2: bekræft, og der sendes en ACARS-besked til flyet (”DIVERT …”). Besætningen svarer WILCO efter et øjeblik, og flyet drejer mod den alternative lufthavn med ny rute (uden om lukket luftrum), ny ETA og nedstigning dertil. Den oprindelige destination står i panelet og i Aktive fly (↪).</li>
          <li><b>ACARS</b> i flypanelet: tryk på ACARS-linjen for at åbne vinduet med hele samtalen med flyet. Herfra kan du bede om en positionsrapport, sende METAR for destinationen, skrive en fri besked eller omdirigere til ALT1/ALT2. Det er de samme beskeder som i Flyv med flyet – skriver du det ene sted, ses det også det andet. Når vinduet er lukket, viser linjen den nyeste besked og en prik ved nyt svar. Besætningens svar er simulerede.</li>
          <li><b>Kabine</b> (passagerfly): kabinen set oppefra med klasserne First, Business, Premium og Economy – fyldte sæder er optaget. Antal passagerer pr. klasse, besætning og hvad der er i lastrummet (bagage, post, fragt). <b>Last</b> (fragtfly – ca. hvert femte store fly): pallerne på hoveddækket farvet efter indhold, vægt, samlet last mod flyets maksimum og tyngdepunktet inden for grænserne. Tryk på tegningen for at se den stort. Alt er simuleret.</li>
          <li><b>Live</b>: fase (stiger, marchhøjde, daler, landet), afgang, landing, højde, vertikal hastighed, kurs, hastighed, anslået brændstof, squawk, sim-tid, distance tilbage og position.</li>
          <li><b>Højdeprofilen</b>: den stiplede kurve er planen, den farvede er det fløjne. Hold musen over grafen for tid, højde og distance.</li>
          <li><b>Følg fly</b> får kameraet til at følge flyet. Træk i kortet for at slippe det.</li>
          <li><b>Flyv med flyet</b>: som i en flysimulator – kameraet kommer ned lige bag flyet, der vises som en 3D-model af netop den flytype – i rigtig størrelse, med 747'erens pukkel, A380'erens to dæk, 737 MAX'ens delte winglets, 787'erens skrå vingespidser, døre, cockpitruder, ror og klapper – over satellitbilleder med veje, 3D-bygninger og vand med bølger og solglimt (OpenFreeMap/OpenStreetMap) og ægte 3D-terræn (bjerge). Kan en enhed ikke tegne 3D-terrænet, skifter den selv til fladt landskab og siger det. Byer, øer, bjergtoppe og lufthavne foran flyet vises med navn og afstand i NM, og tæt ved banen ses flyets skygge på jorden. Flyet krænger i sving, har positions- og landingslys, kondensstriber i marchhøjde, og hjul og flaps går ud og ind. Turen går fra bane til bane: start fra en rigtig bane i afgangslufthavnen, ruten, indflyvning og landing på en bane i destinationen – op mod vinden, når den er kendt. Skyerne – cumulus med flad bund og solbelyste toppe, lag i mellemhøjde og tynde cirrus højt oppe – følger vejret (skydække lavt, mellem og højt fra Open-Meteo); uden vejrdata er de simulerede, og det står i bunden. Instrumenterne ligner en flysimulators: <b>fart</b> (indikeret fart med farvebånd for laveste og højeste fart, TAS, GS og Mach), <b>motor</b> (N1, TRQ på propelfly), <b>brændstof</b> (anslået ud fra flytype og distance tilbage), AOA, <b>flaps</b> og <b>hjul</b>, <b>højde</b> med den valgte højde (cyan) og højdemålerindstilling – rigtig QNH fra lufthavnens METAR under 6000 fod, ellers STD – og stigning/fald. Fart, motor og brændstof er beregnet, ikke målt. Turen flyver i virkelig tid (kan sættes til 4× eller 16×), og <b>hele spillet følger med</b>: mens du flyver med, flyver alle de andre fly også i virkelig tid (eller 4×/16×). Når du afslutter, kører spillet igen i sit normale, hurtige tempo. Et nyt fly starter ved en standplads og taxier ud til banen, før det letter – også på kortet, hvor en orange stiplet linje viser resten af taxivejen. Efter landingen taxier flyet ad taxivejene til en stand og parkerer – med rigtige taxiveje og standpladser fra OpenStreetMap, når de kan hentes; ellers en simuleret taxivej, og det står i bunden. <b>Kameraer</b>: tasterne ${K('1')}–${K('5')} eller kamera-knappen skifter mellem bag flyet, cockpit, vinduesplads, fra siden og frit kamera – træk med musen eller fingeren for at dreje rundt om flyet, og zoom med hjulet eller to fingre. Lyset følger den rigtige sol over flyet: dag, solnedgang og nat med bylys. Andre fly fra spillet inden for 50 NM vises med et lille mærke (afstand og højdeforskel i hundrede fod). Hver flyvning har sin egen bemaling, og fragtfly har fragtfarver uden vinduer, den store lastedør i siden og (747F) næsedøren. Svag motorlyd og kabine-"ding" følger appens lyd-knap og kan slås fra med knappen <b>Lyd til/fra</b> i instrumentlinjen (huskes til næste gang). Kompasset (navigationsskærmen) øverst til venstre – nederst på telefon – med kurs (HDG) og planlagt kurs (CRS), viser den planlagte rute (lilla, stiplet) og det fløjne spor (grønt) set fra flyet – de ses også på jorden under flyet – og om flyet er <b>på ruten</b> eller hvor mange NM det afviger (tryk på skærmen for at skifte rækkevidde). <b>ACARS</b> åbner beskederne til og fra flyet: positionsrapport, METAR for destinationen, fri tekst og omdirigering til ALT1/ALT2 (flyet drejer, mens du flyver med); besætningens svar er simulerede. Stop med <b>Afslut</b> eller ${K('Esc')} – så er du tilbage på kortet, der følger flyet som før.</li>
          <li><b>Luk</b>, et klik på flyet igen, eller et klik et tomt sted fravælger flyet og zoomer ud igen.</li>
        </ul>
        <p class="note">Flyene er fiktive: registrering, squawk, højdeprofil og brændstof er simuleret.</p>` },
      en: { t: 'Flight panel and profile', h: `
        <p>When you select an aircraft, a panel opens on the right and a <b>vertical profile</b> appears at the bottom. The map and windows move aside so nothing covers anything else.</p>
        <ul>
          <li><b>Flight</b>: ATC ID, registration, date, STD, origin, destination, two alternates (ALT1/ALT2) and the route. Tap an airport to open the airport card.</li>
          <li><b>Divert</b> next to ALT1/ALT2: confirm, and an ACARS message is sent to the aircraft (“DIVERT …”). The crew answers WILCO after a moment, and the aircraft turns towards the alternate with a new route (round closed airspace), new ETA and descent there. The original destination is shown in the panel and in Active Flights (↪).</li>
          <li><b>ACARS</b> in the flight panel: tap the ACARS line to open the window with the whole conversation with the aircraft. From here you can ask for a position report, send the destination's METAR, write a free message or divert to ALT1/ALT2. These are the same messages as in Fly along – what you write in one place is shown in the other. While the window is closed, the line shows the newest message and a dot for a new answer. The crew's answers are simulated.</li>
          <li><b>Cabin</b> (passenger flights): the cabin from above with First, Business, Premium and Economy – filled seats are taken. Passengers per class, crew and what is in the hold (bags, mail, freight). <b>Cargo</b> (freighters – about one in five big aircraft): the main-deck pallets coloured by contents, weights, total payload against the aircraft’s maximum and the centre of gravity within its limits. Tap the drawing to see it large. All simulated.</li>
          <li><b>Live</b>: phase (climbing, cruise, descending, landed), takeoff, landing, altitude, vertical speed, track, speed, estimated fuel, squawk, sim time, distance remaining and position.</li>
          <li><b>Vertical profile</b>: the dashed curve is the plan, the coloured one is what has been flown. Hover the chart for time, altitude and distance.</li>
          <li><b>Follow aircraft</b> makes the camera follow it. Drag the map to let go.</li>
          <li><b>Fly along</b>: like a flight simulator – the camera drops down just behind the aircraft, shown as a 3D model of that very type – at its real size, with the 747's hump, the A380's double deck, the 737 MAX's split winglets, the 787's raked wingtips, doors, cockpit windows, control surfaces and flaps – over satellite imagery with roads, 3D buildings and water with ripples and sun glint (OpenFreeMap/OpenStreetMap) and real 3D terrain (mountains). If a device cannot draw the 3D terrain, it switches to a flat landscape by itself and says so. Towns, islands, peaks and airports ahead are shown with their name and distance in NM, and close to the runway you see the aircraft's shadow on the ground. It banks in turns, has navigation and landing lights, contrails at cruise, and gear and flaps go up and down. The flight goes runway to runway: take-off from a real runway at the departure airport, the route, approach and landing on a runway at the destination – into the wind when it is known. The clouds – cumulus with flat bases and sunlit tops, mid-level layers and thin cirrus high up – follow the weather (low, mid and high cloud cover from Open-Meteo); without weather data they are simulated, as shown at the bottom. The instruments look like a flight simulator's: <b>airspeed</b> (indicated airspeed with colour bands for the lowest and highest speed, TAS, GS and Mach), <b>engine</b> (N1, TRQ on turboprops), <b>fuel</b> (estimated from the type and the distance to go), AOA, <b>flaps</b> and <b>gear</b>, <b>altitude</b> with the selected altitude (cyan) and the altimeter setting – real QNH from the airport's METAR below 6000 ft, otherwise STD – and vertical speed. Speed, engine and fuel are calculated, not measured. The flight runs in real time (can be set to 4× or 16×), and <b>the whole game follows</b>: while you fly along, all the other aircraft also fly in real time (or 4×/16×). When you exit, the game runs at its normal, faster pace again. A new flight starts at a stand and taxis out to the runway before take-off – on the map too, where a dashed orange line shows the rest of the taxi route. After landing the aircraft taxis along the taxiways to a stand and parks – on real taxiways and stands from OpenStreetMap when they can be fetched; otherwise on a simulated taxi route, as shown at the bottom. <b>Cameras</b>: keys ${K('1')}–${K('5')} or the camera button switch between chase, cockpit, window seat, side view and a free camera – drag with the mouse or a finger to turn around the aircraft, and zoom with the wheel or two fingers. The light follows the real sun over the aircraft: day, sunset and night with city lights. Other aircraft of the game within 50 NM are shown with a small tag (distance and height difference in hundreds of feet). Each flight has its own livery, and freighters have cargo colours without windows, the big cargo door on the side and (747F) the nose door. Faint engine sound and cabin chimes follow the app's sound button and can be turned off with the <b>Sound on/off</b> button in the instrument bar (remembered for next time). The compass (navigation display) at the top left – at the bottom on a phone – with heading (HDG) and planned course (CRS), shows the planned route (magenta, dashed) and the flown track (green) seen from the aircraft – they are also drawn on the ground below it – and whether the aircraft is <b>on route</b> or how many NM it is off (tap the display to change the range). <b>ACARS</b> opens the messages to and from the aircraft: position report, METAR for the destination, free text and diversion to ALT1/ALT2 (the aircraft turns while you fly along); the crew's answers are simulated. Stop with <b>Exit</b> or ${K('Esc')} – you are back on the map, following the aircraft as before.</li>
          <li><b>Close</b>, clicking the aircraft again, or clicking an empty spot deselects it and zooms back out.</li>
        </ul>
        <p class="note">The aircraft are fictional: registration, squawk, profile and fuel are simulated.</p>` } },
    { id: 'gadss', icon: 'crisis_alert',
      da: { t: 'GADSS-advarsler', h: `
        <p>GADSS er ICAO's system til at holde øje med fly, der holder op med at sende deres position. Bingo Watch simulerer det for sjov – sjældent og stille, så det ikke forstyrrer spillet: ca. én gang hvert 4.–5. minut stopper et fly i marchhøjde med at rapportere, og der er aldrig mere end én advarsel ad gangen.</p>
        <ul>
          <li><b>Forsigtighed (gul)</b>: ingen positionsrapport i 10 minutter. Flyet får en svag gul glorie på kortet, og rækken i Aktive fly bliver gul. Ingen lyd. De fleste forsvinder igen her.</li>
          <li><b>Advarsel (rød)</b>: ingen rapport i 15 minutter eller mere. Glorien bliver rød, en rød ring pulserer ud fra cirklen om flyet, og der lyder et enkelt blødt signal.</li>
          <li>I <b>højdeprofilen</b> er strækningen siden sidste positionsrapport farvet gul eller rød, og sidste rapport er markeret med en prik. Når advarslen er overstået, bliver strækningen stående: gul, hvor rapporten var forsinket, og rød, hvor det var en advarsel.</li>
          <li><b>Advarselsbjælken</b> øverst på kortet viser alle aktive advarsler. Klik på en for at vælge flyet, eller tryk ✓ for at kvittere.</li>
          <li>I <b>flypanelet</b> står advarslen øverst med en <b>Kvittér</b>-knap. Kvitterede advarsler pulserer roligere.</li>
          <li>Når flyet melder sig igen, forsvinder advarslen stille.</li>
          <li><b>Hændelser</b> i flypanelet viser alt, hvad der er sket med flyet, nyeste øverst og med flyets sim-tid: hvornår advarslen blev gul (med sidst kendte position og højde), hvornår den blev rød, hvornår du kvitterede, og hvornår rapporterne kom igen – og hvor længe de manglede i alt. Omdirigeringer, bestilt assistance, afgang og landing står der også. Klikker du på en advarsel i bjælken, åbner flyet med hændelserne i syne. Historikken gemmes med spillet.</li>
        </ul>
        <p>Slå simuleringen fra under Indstillinger → Generelt (eller Mere på mobil). 1 minut i simuleringen svarer til ca. 3 sekunder.</p>` },
      en: { t: 'GADSS warnings', h: `
        <p>GADSS is ICAO's system for keeping track of aircraft that stop sending their position. Bingo Watch simulates it for fun – rarely and quietly, so it does not disturb the game: about once every 4–5 minutes an aircraft in cruise stops reporting, and there is never more than one alert at a time.</p>
        <ul>
          <li><b>Caution (yellow)</b>: no position report for 10 minutes. The aircraft gets a soft yellow glow on the map and its row in Active Flights turns yellow. No sound. Most clear again at this stage.</li>
          <li><b>Warning (red)</b>: no report for 15 minutes or more. The glow turns red, a red ring pulses out from the circle round the aircraft and a single soft chime sounds.</li>
          <li>In the <b>vertical profile</b> the stretch since the last position report is shaded yellow or red, and the last report is marked with a dot. When the alert is over the stretch stays: yellow where the report was overdue, red where it was a warning.</li>
          <li>The <b>alert bar</b> at the top of the map lists every active alert. Click one to select the aircraft, or press ✓ to acknowledge.</li>
          <li>In the <b>flight panel</b> the alert is shown at the top with an <b>Acknowledge</b> button. Acknowledged alerts pulse more calmly.</li>
          <li>When the aircraft reports again, the alert quietly disappears.</li>
          <li><b>Events</b> in the flight panel show everything that happened to the aircraft, newest first and in the flight's sim time: when the alert turned yellow (with the last known position and altitude), when it turned red, when you acknowledged it and when the reports came back – and how long they were missing in total. Diversions, requested assistance, take-off and landing are listed too. Clicking an alert in the bar opens the aircraft with its events in view. The history is saved with the game.</li>
        </ul>
        <p>Turn the simulation off under Settings → General (or More on mobile). One simulated minute is about 3 seconds.</p>` } },
    { id: 'weather', icon: 'cloud',
      da: { t: 'Vejr', h: `
        <h4>Vejrvinduet</h4>
        <p>Skriv en by eller en ICAO-kode (fx <i>Odense</i> eller <i>EKOD</i>) og tryk ${I('search')}. Du får vind, temperatur, sigtbarhed, QNH og den rå METAR. Vejret opdateres hvert 10. minut; ${I('refresh')} henter med det samme. Findes der ingen officiel METAR, vises modeldata fra Open-Meteo, tydeligt markeret.</p>
        <h4>Vejrlag på kortet (${I('layers')})</h4>
        <p>Lagene er delt i grupper i menuen. Farvelag får en lille forklaring nederst til venstre.</p>
        <ul>
          <li><b>Vind og højde</b>: <i>Animerede vinde</i> (bevægelige strømlinjer, farvet efter fart – vælg niveau SFC, FL180, FL300 eller FL340), jetstrømme, vindfaner, turbulens i klar luft (CAT) og tropopause.</li>
          <li><b>Skyer og konvektion</b>: nedbørsradar fra RainViewer (jordbaserede radarer – dækker ikke hele verden, fx næsten ikke Afrika), samlet skydække, CAPE og lifted index (hvor tordenvejr kan opstå), konvektive skytoppe (anslået højde) og satellitbillede (dagens sidste hele mosaik).</li>
          <li><b>Farer</b>: isdannelse under flyvning, isslag-sandsynlighed, tåge-sandsynlighed, sigtbarhed og støv.</li>
          <li><b>Jordoverflade</b>: lufttryk som isobarer med høj- og lavtryk (H/L), trykændring over 3 timer og temperatur 2 m over jorden.</li>
          <li><b>Advarsler</b>: tropiske cykloner, vulkaner, SIGMET og lukkede luftrum fra EASA (rød = lukket, gul = advarsel).</li>
        </ul>
        <p class="note">Data kommer fra et groft globalt net (Open-Meteo, NASA GIBS for satellit, Open-Meteo luftkvalitet for støv). Tåge, isslag og skytoppe er beregnet ud fra disse data og er kun vejledende. Kan data ikke hentes, bruges en indbygget model; statuslinjen nederst i menuen fortæller hvilken.</p>` },
      en: { t: 'Weather', h: `
        <h4>The weather window</h4>
        <p>Type a city or an ICAO code (e.g. <i>Odense</i> or <i>EKOD</i>) and press ${I('search')}. You get wind, temperature, visibility, QNH and the raw METAR. Weather refreshes every 10 minutes; ${I('refresh')} fetches now. If there is no official METAR, Open-Meteo model data is shown, clearly marked.</p>
        <h4>Weather layers on the map (${I('layers')})</h4>
        <p>The layers are grouped in the menu. Colour layers get a small legend bottom left.</p>
        <ul>
          <li><b>Wind and altitude</b>: <i>Animated winds</i> (moving streamlines coloured by speed – choose level SFC, FL180, FL300 or FL340), jetstreams, wind barbs, clear air turbulence (CAT) and tropopause.</li>
          <li><b>Cloud and convection</b>: precipitation radar from RainViewer (ground radars – does not cover the whole world, e.g. hardly any of Africa), total cloud cover, CAPE and lifted index (where thunderstorms can develop), convective cloud tops (estimated height) and satellite imagery (latest complete daily mosaic).</li>
          <li><b>Hazards</b>: in-flight icing, freezing rain probability, fog probability, visibility and dust.</li>
          <li><b>Surface</b>: mean sea level pressure as isobars with highs and lows (H/L), 3-hour pressure tendency and temperature 2 m above ground.</li>
          <li><b>Warnings</b>: tropical cyclones, volcanoes, SIGMET and closed airspace from EASA (red = closed, amber = caution).</li>
        </ul>
        <p class="note">Data comes from a coarse global grid (Open-Meteo, NASA GIBS for satellite, Open-Meteo air quality for dust). Fog, freezing rain and cloud tops are derived from that data and are guidance only. If data cannot be fetched a built-in model is used; the status line at the bottom of the menu says which.</p>` } },
    { id: 'cards', icon: 'grid_view',
      da: { t: 'Bankoplader og Tjek plade', h: `
        <h4>Pladegenerator</h4>
        <p>Pladerne laves, når aftenen gøres klar (se Flight Deck). Hver plade har et ID: <b>spiller-spil-plade</b>. Spiller 3 får <i>3-1-1</i> (SPIL 1), <i>3-2-1</i> (SPIL 2) og <i>3-3-1</i> (SPIL 3). Spiller man flere plader ad gangen, får spiller 3 fx både <i>3-1-1</i> og <i>3-1-2</i> til SPIL 1. Der står <b>SPIL 1</b>, <b>SPIL 2</b> … øverst på hver plade. Vinduet <b>Pladegenerator</b> viser aftenens plader og kan printe dem igen. Pladerne følger de almindelige regler: 3 rækker × 9 kolonner, 5 tal pr. række, kolonne 1 = 1–9, kolonne 2 = 10–19 … kolonne 9 = 80–90.</p>
        <p class="note">Pladerne gemmes i den browser, der lavede dem. Nye plader kræver en ny aften.</p>
        <h4>Tjek plade</h4>
        <p>Skriv plade-ID'et og tryk <b>Tjek</b> (eller ${K('Enter')}). Du kan skrive det, som det er hurtigst: <i>22-1-2</i>, <i>22.1.2</i>, <i>22,1,2</i> eller <i>22 1 2</i>. Plader fra en tidligere udgave (fx <i>3-2</i>) virker stadig. Pladen scannes, de trukne tal lyser op, og en fuldført række bliver grøn hele vejen hen over pladen. Resultatet bedømmes efter runden:</p>
        <ul>
          <li><b>Gyldig gevinst</b> – pladen har nok rækker til det, der spilles om.</li>
          <li><b>Ikke nok</b> – fx 1 række, når der spilles om 2 rækker.</li>
          <li><b>Ingen gevinst</b> – med hvor mange tal den bedste række har ud af 5.</li>
          <li><b>Pladen er fra SPIL 2</b> – pladen er ikke med i det spil, der kører nu.</li>
        </ul>
        <p>Er gevinsten gyldig, kan du trykke <b>Godkend gevinst</b>, så kommer den på vinderlisten: skærmen viser <b>BANKO!</b> med spil, runde og plade, konfetti og en fanfare (klik for at lukke), og knappen <b>Videre til …</b> kommer frem. Resultatet ryddes, når runden eller spillet skifter.</p>
        <h4>Egne plader</h4>
        <p>Ved <b>Begge dele</b> (se Flight Deck): plader folk selv har med, kender appen ikke, og den kan ikke afgøre om de har banko. Du kan skrive pladens tal i feltet (fx <i>4 18 33 52 71</i>) – appen viser hvilke der ikke er trukket. Tryk <b>Godkend egen plade</b> for at sætte gevinsten på vinderlisten. Skriver du et navn i stedet for tal, kommer navnet med på listen.</p>` },
      en: { t: 'Bingo cards and Verify Win', h: `
        <h4>Card generator</h4>
        <p>The cards are made when the evening is set up (see Flight Deck). Each card has an ID: <b>player-game-card</b>. Player 3 gets <i>3-1-1</i> (GAME 1), <i>3-2-1</i> (GAME 2) and <i>3-3-1</i> (GAME 3). When several cards are played at a time, player 3 gets e.g. both <i>3-1-1</i> and <i>3-1-2</i> for GAME 1. <b>GAME 1</b>, <b>GAME 2</b> … is printed at the top of each card. The <b>Card generator</b> window shows tonight's cards and can print them again. Cards follow the usual rules: 3 rows × 9 columns, 5 numbers per row, column 1 = 1–9, column 2 = 10–19 … column 9 = 80–90.</p>
        <p class="note">Cards are stored in the browser that created them. New cards take a new evening.</p>
        <h4>Verify Win</h4>
        <p>Type the card ID and press <b>Check</b> (or ${K('Enter')}). Type it whichever way is quickest: <i>22-1-2</i>, <i>22.1.2</i>, <i>22,1,2</i> or <i>22 1 2</i>. Cards from an earlier version (e.g. <i>3-2</i>) still work. The card is scanned, drawn numbers light up and a complete row turns green all the way across the card. The result follows the round:</p>
        <ul>
          <li><b>Valid win</b> – the card has enough rows for what is being played for.</li>
          <li><b>Not enough</b> – e.g. 1 row while playing for 2 rows.</li>
          <li><b>No win</b> – with how many numbers the best row has out of 5.</li>
          <li><b>The card is from GAME 2</b> – the card is not part of the game being played now.</li>
        </ul>
        <p>When the win is valid, press <b>Approve win</b> to put it on the winners list: the screen shows <b>BINGO!</b> with the game, round and card, confetti and a fanfare (click to close), and the <b>On to …</b> button appears. The result is cleared when the round or the game changes.</p>
        <h4>Own cards</h4>
        <p>With <b>Both</b> (see Flight Deck): the app does not know cards people bring themselves and cannot tell whether they have bingo. You can type the card's numbers in the field (e.g. <i>4 18 33 52 71</i>) – the app shows which are not drawn. Press <b>Approve own card</b> to put the win on the winners list. Type a name instead of numbers and the name goes on the list.</p>` } },
    { id: 'extras', icon: 'redeem',
      da: { t: 'Gavefordeling og konfliktløsning', h: `
        <h4>Gavefordeling</h4>
        <p>Antallet af gaver sættes, når aftenen gøres klar. Ændrer du tallet i feltet, fyldes puljen igen med det nye antal. <b>Træk</b> finder et tilfældigt gavenummer, som fjernes fra puljen. Når puljen er tom, står der “Alle gaver er trukket”. Der er en pulje til små og en til store gaver.</p>
        <h4>Konfliktløsning</h4>
        <p>Har flere banko på samme tal: skriv antal spillere og tryk <b>Afgør</b>. Et hjul ruller og lander på en vinder.</p>` },
      en: { t: 'Prizes and conflict resolution', h: `
        <h4>Prize distribution</h4>
        <p>The number of prizes is set when the evening is set up. Change the number in the field and the pool is filled again with the new number. <b>Draw</b> picks a random prize number and removes it from the pool. When the pool is empty it says “All prizes are drawn”. There is one pool for small and one for big prizes.</p>
        <h4>Conflict resolution</h4>
        <p>When several players call bingo on the same number: type the number of players and press <b>Resolve</b>. A reel rolls and lands on a winner.</p>` } },
    { id: 'caller', icon: 'dvr',
      da: { t: 'Opråber-skærm', h: `
        <p>Opråber-skærmen er dit eget kontrolpanel, mens hovedskærmen med OCC-kortet vises for salen. Åbn den med ${I('dvr')} i topbjælken, i Flight Deck eller med ${K('O')}, og flyt vinduet over på din egen skærm.</p>
        <ul>
          <li><b>Næste nummer</b> (${K('Mellemrum')} / ${K('Enter')}), det aktuelle tal, de seneste fem og hvor mange der er trukket.</li>
          <li>Fortryd (${K('U')}), Autopilot (${K('A')}), Banko (${K('B')} – sætter feltet Tjek plade klar) og runde.</li>
          <li>Øverst: <b>spil og runde</b>. Tjek en plade i feltet <b>Tjek plade</b> og godkend den der; bagefter kommer knappen til næste runde eller næste spil (det næste spil starter på de næste plader). Ved egne plader er der en knap til at registrere vinderen.</li>
          <li><b>Talgitter</b>: klik på et tal for at markere det (til fysiske kugler) – klik igen for at fjerne det.</li>
          <li><b>Tjek plade</b> direkte i vinduet, og <b>Vis på storskærm</b> for at vise tjekket for salen.</li>
          <li>Knap til <b>Storskærm</b> (${K('P')}).</li>
        </ul>
        <p class="note">Åbner du Bingo Watch fra GitHub, fortsætter opråber-skærmen af sig selv, hvis hovedskærmen genindlæses. Åbner du filen lokalt, vises knappen <b>Genforbind opråber-skærm</b> – ét klik åbner et nyt vindue. Tillad pop op-vinduer, hvis browseren blokerer dem.</p>` },
      en: { t: 'Caller screen', h: `
        <p>The caller screen is your own control panel while the main screen with the OCC map is shown to the room. Open it with ${I('dvr')} in the top bar, in the Flight Deck or with ${K('O')}, and move the window to your own monitor.</p>
        <ul>
          <li><b>Next number</b> (${K('Space')} / ${K('Enter')}), the current number, the last five and how many are drawn.</li>
          <li>Undo (${K('U')}), Autopilot (${K('A')}), Banko (${K('B')} – gets the check field ready) and the round.</li>
          <li>At the top: <b>game and round</b>. Check a card in the <b>Verify</b> field and approve it there; then the button to the next round or the next game appears (the next game starts on the next cards). With own cards there is a button to register the winner.</li>
          <li><b>Number grid</b>: click a number to mark it (for physical balls) – click again to remove it.</li>
          <li><b>Verify a card</b> right in the window, and <b>Show on big screen</b> to show the check to the room.</li>
          <li>Button for the <b>big screen</b> (${K('P')}).</li>
        </ul>
        <p class="note">When Bingo Watch is opened from GitHub, the caller screen carries on by itself if the main screen is reloaded. When the file is opened locally, a <b>Reconnect caller screen</b> button appears – one click opens a new window. Allow pop-ups if the browser blocks them.</p>` } },
    { id: 'stage', icon: 'tv',
      da: { t: 'Storskærm', h: `
        <h4>Storskærm</h4>
        <p>${K('P')} eller ${I('tv')} viser en ren visning til projektor/TV i fuld skærm: et kæmpe tal, kaldenavnet, de seneste tal, hele talgitteret, spil og runde, hvilken plade der spilles på (fx <i>brug SPIL 2-pladen</i>) og antal trukne. Beskeder til opråberen vises ikke på storskærmen. ${K('Mellemrum')} trækker stadig, ${K('Esc')} lukker.</p>
        <p><b>Vis på storskærm</b> i Vindere skifter talgitteret ud med aftenens vindere. Luk storskærmen (${K('Esc')}) for at komme tilbage til talgitteret.</p>` },
      en: { t: 'Big screen', h: `
        <h4>Big screen</h4>
        <p>${K('P')} or ${I('tv')} shows a clean full-screen view for a projector/TV: a huge number, its nickname, the last numbers, the whole grid, game and round, which card is played (e.g. <i>use the GAME 2 card</i>) and the count. Messages for the caller are not shown on the big screen. ${K('Space')} still draws, ${K('Esc')} closes.</p>
        <p><b>Show on big screen</b> in Winners swaps the grid for tonight's winners. Close the big screen (${K('Esc')}) to go back to the grid.</p>` } },
    { id: 'seasons', icon: 'celebration',
      da: { t: 'Sæsontilstande', h: `
        <p>Vælg i sæson-menuen i topbjælken eller under Indstillinger → Udseende. <b>Automatisk</b> vælger efter datoen.</p>
        <ul>
          <li><b>Jul</b> – sne, julelys, nissehue, kanebjælder og <i>Jingle Bells</i> ved BANKO. Julemanden flyver rundt om jorden (live juleaften, ellers en øvetur) – klik på ham for at følge ham.</li>
          <li><b>Nytår</b> – guldglimmer og en midnatsbølge vestpå med fyrværkeri over hver by (live nytårsnat, ellers prøvekørsel).</li>
          <li><b>Påske</b> – blomsterblade, flagranke og 12 påskeæg gemt ved lufthavne. Klik og find dem alle.</li>
          <li><b>Halloween</b> – flagermus og spøgelser på kortet. Klik på dem for “BØH!”.</li>
          <li><b>Fest</b> – balloner og en bannertekst, du selv skriver (fx “Tillykke Jonas 50 år”), i topbjælken og på storskærmen.</li>
        </ul>
        <p>Hver sæson har egne farver, lyde, kaldenavne for udvalgte tal og konfetti.</p>` },
      en: { t: 'Season modes', h: `
        <p>Choose in the season menu in the top bar or under Settings → Visuals. <b>Automatic</b> chooses by date.</p>
        <ul>
          <li><b>Christmas</b> – snow, lights, Santa hat, sleigh bells and <i>Jingle Bells</i> on BANKO. Santa flies around the world (live on Christmas Eve, otherwise a practice run) – click him to follow.</li>
          <li><b>New Year</b> – gold glitter and a midnight wave heading west with fireworks over each city (live on New Year's night, otherwise a rehearsal).</li>
          <li><b>Easter</b> – petals, bunting and 12 Easter eggs hidden near airports. Click to find them all.</li>
          <li><b>Halloween</b> – bats and ghosts on the map. Click them for “BOO!”.</li>
          <li><b>Party</b> – balloons and a banner text of your own (e.g. “Happy 50th, Jonas”) in the top bar and on the big screen.</li>
        </ul>
        <p>Each season has its own colours, sounds, nicknames for selected numbers and confetti.</p>` } },
    { id: 'settings', icon: 'settings',
      da: { t: 'Indstillinger', h: `
        <ul>
          <li><b>Generelt</b>: GADSS-simulering, sprog, manuel tilstand, autopilot-interval og <b>Nulstil vindueslayout</b> (${K('L')}).</li>
          <li><b>Lyd</b>: lydstyrke og til/fra for kliklyd, ding-dong og fanfare. ${I('volume_up')} / ${K('M')} slår al lyd fra.</li>
          <li><b>Udseende</b>: intro-animation (radaren når aftenen starter, til/fra), let tilstand (til svagere computere), sæson, bannertekst, tema (lys, nat, matrix), primær- og accentfarve.</li>
          <li><b>Genveje</b>: oversigt over tasterne.</li>
        </ul>
        <p>${I('dark_mode')} i topbjælken skifter hurtigt mellem lyst og mørkt. Vinduerne kan flyttes i titellinjen og gøres større i hjørnet nederst til højre – de lægger sig pænt på et usynligt gitter.</p>` },
      en: { t: 'Settings', h: `
        <ul>
          <li><b>General</b>: GADSS simulation, language, manual mode, autopilot interval and <b>Reset window layout</b> (${K('L')}).</li>
          <li><b>Audio</b>: volume and on/off for click, chime and fanfare. ${I('volume_up')} / ${K('M')} mutes everything.</li>
          <li><b>Visuals</b>: intro animation (the radar when the evening starts, on/off), light mode (for less powerful computers), season, banner text, theme (light, night, matrix), primary and accent colour.</li>
          <li><b>Shortcuts</b>: list of the keys.</li>
        </ul>
        <p>${I('dark_mode')} in the top bar switches quickly between light and dark. Windows can be moved by their title bar and resized from the bottom-right corner – they snap neatly to an invisible grid.</p>` } },
    { id: 'keys', icon: 'keyboard',
      da: { t: 'Tastaturgenveje', h: `
        <table class="keys">
          <tr><td>${K('Mellemrum')}</td><td>Træk næste tal</td></tr>
          <tr><td>${K('A')}</td><td>Autopilot til/fra</td></tr>
          <tr><td>${K('B')}</td><td>Banko – åbner Tjek plade (egne plader: feltet til vinderen)</td></tr>
          <tr><td>${K('M')}</td><td>Lyd til/fra</td></tr>
          <tr><td>${K('R')}</td><td>Næste spil (det forrige spil gemmes)</td></tr>
          <tr><td>${K('P')}</td><td>Storskærm</td></tr>
          <tr><td>${K('O')}</td><td>Opråber-skærm</td></tr>
          <tr><td>${K('H')}</td><td>Denne manual</td></tr>
          <tr><td>${K('F')}</td><td>Fuldskærm</td></tr>
          <tr><td>${K('L')}</td><td>Nulstil vindueslayout</td></tr>
          <tr><td>${K('Esc')}</td><td>Luk storskærm / manual</td></tr>
        </table>
        <p>På opråber-skærmen: ${K('Mellemrum')}/${K('Enter')} næste, ${K('U')} fortryd, ${K('A')} autopilot, ${K('B')} banko, ${K('P')} storskærm.</p>` },
      en: { t: 'Keyboard shortcuts', h: `
        <table class="keys">
          <tr><td>${K('Space')}</td><td>Draw next number</td></tr>
          <tr><td>${K('A')}</td><td>Autopilot on/off</td></tr>
          <tr><td>${K('B')}</td><td>Bingo – opens Verify Win (own cards: the winner field)</td></tr>
          <tr><td>${K('M')}</td><td>Sound on/off</td></tr>
          <tr><td>${K('R')}</td><td>Next game (the previous game is kept)</td></tr>
          <tr><td>${K('P')}</td><td>Big screen</td></tr>
          <tr><td>${K('O')}</td><td>Caller screen</td></tr>
          <tr><td>${K('H')}</td><td>This manual</td></tr>
          <tr><td>${K('F')}</td><td>Fullscreen</td></tr>
          <tr><td>${K('L')}</td><td>Reset window layout</td></tr>
          <tr><td>${K('Esc')}</td><td>Close big screen / manual</td></tr>
        </table>
        <p>On the caller screen: ${K('Space')}/${K('Enter')} next, ${K('U')} undo, ${K('A')} autopilot, ${K('B')} banko, ${K('P')} big screen.</p>` } },
    { id: 'mobile', icon: 'smartphone',
      da: { t: 'Mobil', h: `
        <p>På en telefon er Bingo Watch forenklet: fanebladene i bunden – <b>Kort, Træk, Tal, Fly, Mere</b> – åbner ét vindue ad gangen i fuld bredde. Tryk på samme fane igen for at komme tilbage til kortet. Under <b>Mere</b> finder du vejr, gaver, tjek plade, konfliktløsning, pladegenerator, indstillinger, autopilot og lyd.</p>` },
      en: { t: 'Mobile', h: `
        <p>On a phone Bingo Watch is simplified: the tabs at the bottom – <b>Map, Draw, Numbers, Flights, More</b> – open one window at a time at full width. Tap the same tab again to return to the map. <b>More</b> holds weather, prizes, verify win, conflict resolution, card generator, settings, autopilot and sound.</p>` } },
    { id: 'help', icon: 'help_outline',
      da: { t: 'Tips og fejlfinding', h: `
        <ul>
          <li><b>Internet</b>: kort, vejr, radar og skrifttyper hentes fra internettet. Selve spillet virker videre, hvis forbindelsen falder ud.</li>
          <li><b>Gemt i browseren</b>: spil, plader og indstillinger ligger i den browser og på den computer, du bruger. En anden computer har sine egne.</li>
          <li><b>Pop op-vinduer</b>: opråber-skærm og print åbner nye vinduer – tillad pop op-vinduer for siden.</li>
          <li><b>Ny version vises ikke</b>: tryk ${K('Ctrl')}+${K('F5')} (Mac: ${K('Cmd')}+${K('Shift')}+${K('R')}).</li>
          <li><b>Vinduerne er rodet</b>: Indstillinger → Generelt → Nulstil vindueslayout, eller ${K('L')}.</li>
          <li><b>Kører det tungt</b>: slå <b>Let tilstand</b> til under Indstillinger → Udseende (eller Mere på mobil). Glasset bliver fast i stedet for sløret, flyene flytter sig 30 gange i sekundet, ruterne opdateres én gang i sekundet, kortet tegnes i normal opløsning, vindpartiklerne bliver færre, og sæsonens sne er slået fra. Første gang måler appen selv computeren (kerner, hukommelse og billeder pr. sekund) og slår Let tilstand til, hvis den er svag – det står i en besked, og du kan slå den fra igen. Slå også vindfaner og andre vejrlag fra.</li>
          <li><b>Touchskærm</b>: på en computer med touchskærm kan vinduerne flyttes med fingeren i overskriften og gøres større i hjørnet, knapperne har større trykflader, og højdeprofilen viser tid og højde, når du trækker fingeren hen over den. Musen virker som før ved siden af.</li>
          <li><b>Mindre bevægelse</b>: har computeren “reducér bevægelse” slået til, bliver animationer korte og effekter roligere, og de små overgange (rullende tal, bløde tekstskift, vinduer der vokser frem, opløsning ved Ryd) og intro-animationen er slået fra.</li>
        </ul>` },
      en: { t: 'Tips and troubleshooting', h: `
        <ul>
          <li><b>Internet</b>: map, weather, radar and fonts come from the internet. The game itself keeps working if the connection drops.</li>
          <li><b>Stored in the browser</b>: games, cards and settings live in the browser and computer you use. Another computer has its own.</li>
          <li><b>Pop-ups</b>: the caller screen and printing open new windows – allow pop-ups for the page.</li>
          <li><b>New version not showing</b>: press ${K('Ctrl')}+${K('F5')} (Mac: ${K('Cmd')}+${K('Shift')}+${K('R')}).</li>
          <li><b>Windows are messy</b>: Settings → General → Reset window layout, or ${K('L')}.</li>
          <li><b>Running slowly</b>: turn on <b>Light mode</b> under Settings → Visuals (or More on mobile). The glass becomes solid instead of blurred, the aircraft move 30 times a second, the routes refresh once a second, the map is drawn at normal resolution, there are fewer wind particles and the season's snow is off. The first time, the app measures the computer itself (cores, memory and frames per second) and turns Light mode on if it is weak – a message says so, and you can turn it off again. Also turn off wind barbs and other weather layers.</li>
          <li><b>Touchscreen</b>: on a computer with a touchscreen the windows can be moved with a finger on the title and made bigger at the corner, the buttons have bigger touch areas, and the vertical profile shows time and altitude as you drag a finger across it. The mouse works as before alongside.</li>
          <li><b>Less motion</b>: if the computer has “reduce motion” on, animations are short and effects calmer, and the small transitions (rolling numbers, soft text changes, windows growing in, dissolve on Clear) and the intro animation are off.</li>
        </ul>` } }
];
let manualSection = 'start';
function renderManual() {
    const lang = currentLang === 'da' ? 'da' : 'en';
    const q = (document.getElementById('manualSearch').value || '').trim().toLowerCase();
    const strip = h => h.replace(/<[^>]+>/g, ' ').toLowerCase();
    const hits = MANUAL.filter(s => !q || s[lang].t.toLowerCase().includes(q) || strip(s[lang].h).includes(q));
    document.getElementById('manualToc').innerHTML = hits.map(s => `<button type="button" class="mt-item${s.id === manualSection && !q ? ' on' : ''}" onclick="showManualSection('${s.id}')">${I(s.icon)}<span>${s[lang].t}</span></button>`).join('')
        || `<div class="mt-empty">${lang === 'da' ? 'Ingen resultater' : 'No results'}</div>`;
    const body = document.getElementById('manualBody');
    const list = q ? hits : MANUAL.filter(s => s.id === manualSection);
    body.innerHTML = list.map(s => `<section id="ms-${s.id}"><h3>${I(s.icon)} ${s[lang].t}</h3>${s[lang].h}</section>`).join('<hr>') || '';
    if (q) body.querySelectorAll('section').forEach(sec => highlightIn(sec, q));
    document.getElementById('manualTitle').textContent = lang === 'da' ? 'Manual' : 'Manual';
    document.getElementById('manualSearch').placeholder = lang === 'da' ? 'Søg i manualen…' : 'Search the manual…';
    const idx = MANUAL.findIndex(s => s.id === manualSection);
    document.getElementById('manualPrev').disabled = !!q || idx <= 0;
    document.getElementById('manualNext').disabled = !!q || idx >= MANUAL.length - 1;
    document.getElementById('manualPrev').textContent = '← ' + (idx > 0 ? MANUAL[idx - 1][lang].t : '');
    document.getElementById('manualNext').textContent = (idx < MANUAL.length - 1 ? MANUAL[idx + 1][lang].t : '') + ' →';
}
function highlightIn(root, q) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => { const i = n.nodeValue.toLowerCase().indexOf(q); if (i < 0 || n.parentNode.closest('.mi')) return;
        const m = document.createElement('mark'); const r = n.splitText(i); r.splitText(q.length); m.textContent = r.nodeValue; r.parentNode.replaceChild(m, r); });
}
function showManualSection(id) { manualSection = id; document.getElementById('manualSearch').value = ''; renderManual(); document.getElementById('manualBody').scrollTop = 0; }
function manualStep(d) { const i = MANUAL.findIndex(s => s.id === manualSection); const n = MANUAL[i + d]; if (n) showManualSection(n.id); }
function openManual(id) {
    if (id) manualSection = id;
    document.body.classList.add('manual-open');
    if (isMobileUI()) mobileSetTab('map');
    renderManual();
    setTimeout(() => document.getElementById('manualSearch').focus({ preventScroll: true }), 50);
}
function closeManual() { document.body.classList.remove('manual-open'); }
