// Bingo Watch – changelog.js
// Plain script (not a module): all files share one global scope and are loaded in order from index.html.

// =====================================================================
// WHAT'S NEW
// Newest first. Add a new entry at the top when you publish an update:
//   id    'YYYY-MM-DD.n' – must sort after every older id (n = 1, 2 … for several on one day)
//   date  optional date to show, if it differs from the id
//   img   optional picture (made with `node tools/news-shots.js`, see that file)
//   da/en title + a few short points, written for players, not developers
// Returning visitors see the entries they have not seen yet at the top of the welcome card;
// the manual chapter "Nyheder / What's new" lists them all.
// =====================================================================
const CHANGELOG = [
    { id: '2026-12-13.2', img: 'img/news/2026-12-13-2.webp',
      da: { t: 'Ny intro: radaren tænder', p: [
          'Når aftenen starter, tænder spillets radar – for en ny aften ved <b>Start spil 1</b>, og fortsætter du en aften, lige efter <b>Start spillet</b>. En stråle går én langsom omgang rundt om din lufthavn med de samme ringe, det samme kors og de samme lufthavne som på kortet.',
          'Strålen viser <b>dagens rigtige nedbør</b> fra nedbørsradaren, og fortsætter du en aften, flyver <b>aftenens fly</b> ind til deres plads. En ny aften har ingen fly endnu, så der viser den kun vejr og lufthavne.',
          'Når omgangen er færdig, toner spillet frem under radaren – vejret, ringene og flyene bliver liggende, hvor de er. Den følger lys og mørk tilstand.',
          'Et klik eller en tast springer den over, og den kan slås fra under Indstillinger → Udseende.'] },
      en: { t: 'New intro: the radar comes on', p: [
          'When the evening starts, the game’s radar comes on – for a new evening at <b>Start game 1</b>, and if you continue an evening, right after <b>Start the game</b>. A beam sweeps once, slowly, around your airport with the same rings, cross and airports as on the map.',
          'The beam shows <b>today’s real precipitation</b> from the precipitation radar, and if you continue an evening, <b>the evening’s flights</b> fly in to their places. A new evening has no flights yet, so then it shows only the weather and the airports.',
          'When the sweep is done, the game fades in under the radar – the weather, rings and flights stay where they are. It follows light and dark mode.',
          'A click or a key skips it, and it can be turned off under Settings → Visuals.'] } },
    { id: '2026-12-13.1', img: 'img/news/2026-12-13-1.webp',
      da: { t: 'Hændelser på hvert fly, let tilstand og touchskærm', p: [
          'Flypanelet har fået <b>Hændelser</b>: alt, hvad der er sket med flyet, nyeste øverst – GADSS-advarsler med sidst kendte position, hvornår de blev røde, kvitteret og løst, og omdirigeringer, assistance, afgang og landing.',
          '<b>Let tilstand</b> under Indstillinger → Udseende gør spillet lettere for svagere computere: fast glas i stedet for sløret, færre opdateringer og ingen sne. Den slås selv til, hvis computeren er langsom.',
          'På computere med <b>touchskærm</b> kan vinduer flyttes og gøres større med fingeren, og knapperne er lettere at ramme.',
          'I <b>Tjek plade</b> står <b>Godkend gevinst</b> nu under pladen og dommen med mere luft.'] },
      en: { t: 'Events on every flight, light mode and touchscreens', p: [
          'The flight panel has <b>Events</b>: everything that happened to the aircraft, newest first – GADSS alerts with the last known position, when they turned red, were acknowledged and cleared, and diversions, assistance, take-off and landing.',
          '<b>Light mode</b> under Settings → Visuals makes the game lighter for less powerful computers: solid glass instead of blur, fewer updates and no snow. It turns itself on if the computer is slow.',
          'On computers with a <b>touchscreen</b>, windows can be moved and resized with a finger, and the buttons are easier to hit.',
          'In <b>Verify Win</b>, <b>Approve win</b> now sits under the card and the verdict, with more room.'] } },
    { id: '2026-12-12.2',
      da: { t: 'En kort intro, og spillet glider frem', p: [
          'Når du trykker <b>Start spillet</b>, kommer kortet frem med radarringe og fly, et glaskort vokser frem, og det store tal ruller, lander og letter som et nyt fly. Det tager omkring fire sekunder, og bagefter åbner aftenens trin.',
          'Når en aften startes, glider topbjælken, vinduerne og instrumenterne frem én efter én.',
          'Et klik eller en tast fjerner den med det samme, og den kan slås fra under Indstillinger → Udseende.'] },
      en: { t: 'A short intro, and the game slides in', p: [
          'When you press <b>Start the game</b>, the map comes up with range rings and flights, a glass card grows in, and the big number rolls, lands and takes off as a new flight. It takes about four seconds, then the evening\'s steps open.',
          'When an evening starts, the top bar, the windows and the instruments slide in one after the other.',
          'A click or a key removes it at once, and it can be turned off under Settings → Visuals.'] } },
    { id: '2026-12-12.1',
      da: { t: 'Roligere udseende og bløde overgange', p: [
          'Knapper og overskrifter er skrevet med almindelige bogstaver, og <b>Gavefordeling</b> har rolige kort i stedet for skinnende farver.',
          'Tal der tæller ruller ind, tekst der skifter glider blødt over, og vinduer vokser ud fra knappen, der åbner dem.',
          'I <b>Tjek plade</b> tegner fluebenet sig selv ved en gyldig gevinst, en forkert plade ryster roligt af, og <b>Ryd</b> opløser pladen.',
          'Mens vejret hentes, viser vejrkortet et pladsholder-skelet. Har du slået animationer fra på din enhed, er overgangene slået fra.'] },
      en: { t: 'A calmer look and soft transitions', p: [
          'Buttons and headings use normal letters, and <b>Prize Distribution</b> has calm cards instead of shiny colours.',
          'Counting numbers roll in, changing text fades softly, and windows grow out of the button that opens them.',
          'In <b>Verify Win</b> the check mark draws itself on a valid win, a wrong card shakes off calmly, and <b>Clear</b> dissolves the card.',
          'While the weather loads, the weather card shows a placeholder skeleton. If animations are turned off on your device, the transitions are off too.'] } },
    { id: '2026-12-11.1', img: 'img/news/2026-12-11-1.webp',
      da: { t: 'Ny BANKO-fejring og en pænere plade', p: [
          'Når en gevinst godkendes, springer <b>BANKO!</b> frem med spil, runde og plade, konfetti fra hjørnerne og en ny fanfare.',
          'I Tjek plade er pladen flad og rolig: en vundet række er grøn hele vejen, og felterne er brede som på en rigtig plade.'] },
      en: { t: 'A new BINGO celebration and a cleaner card', p: [
          'When a win is approved, <b>BINGO!</b> springs up with the game, round and card, confetti from the corners and a new fanfare.',
          'In Verify Win the card is flat and calm: a winning row is green all the way across, and the squares are wide like on a real card.'] } },
    { id: '2026-12-08.2', img: 'img/news/2026-12-08-2.webp',
      da: { t: 'Banko-knappen tjekker pladen', p: [
          '<b>Banko</b> (eller B) åbner <b>Tjek plade</b> med feltet klar. Ved egne plader kommer et felt til vinderens navn i Flight Deck.',
          'Tjek plade åbner ved siden af Flight Deck, og <b>Videre til …</b> står også i Tjek plade. Gamle resultater ryddes ved ny runde.',
          'Storskærmen viser hvilken plade der spilles på, og beskeder til dig vises ikke på den.'] },
      en: { t: 'The Banko button checks the card', p: [
          '<b>Banko</b> (or B) opens <b>Verify Win</b> with the field ready. With own cards a field for the winner\'s name appears in the Flight Deck.',
          'Verify Win opens next to the Flight Deck, and <b>On to …</b> is also in Verify Win. Old results are cleared in a new round.',
          'The big screen shows which card is played, and messages for you are not shown on it.'] } },
    { id: '2026-12-08.1', img: 'img/news/2026-12-08-1.webp',
      da: { t: 'Aftenen gøres klar i fire trin – og pladerne får en kode', p: [
          'En ny aften har fire trin: <b>spillemåde</b>, <b>plader</b>, <b>gaver</b> og <b>klar</b>. Spillemåden og pladerne ligger fast resten af aftenen.',
          'Pladerne får en <b>kode</b> (fx K7MX), som står på hver plade. Med koden kan pladerne fra en tidligere aften hentes frem igen.',
          'Hvert spil har sine <b>egne tal</b>. <b>Næste spil</b> (før Nyt spil) gemmer det forrige, og <b>Nulstil spil</b> starter spillet forfra.',
          'Talgitteret står igen 1–10, 11–20 …, og appen siger ikke længere selv til ved banko – spillerne holder selv øje med pladerne.'] },
      en: { t: 'The evening is set up in four steps – and the cards get a code', p: [
          'A new evening has four steps: <b>how to play</b>, <b>cards</b>, <b>prizes</b> and <b>ready</b>. The way of playing and the cards stay fixed for the rest of the evening.',
          'The cards get a <b>code</b> (e.g. K7MX), printed on every card. With the code the cards of an earlier evening can be brought back.',
          'Every game has its <b>own numbers</b>. <b>Next game</b> (was New game) keeps the previous one, and <b>Reset game</b> starts the game over.',
          'The number grid is back to 1–10, 11–20 …, and the app no longer says by itself when a card has bingo – the players keep track of their cards.'] } },
    { id: '2026-12-07.3', img: 'img/news/2026-12-07-3.webp',
      da: { t: 'Spil 1, 2, 3 – og en vinderliste', p: [
          'Aftenen er delt op i <b>spil</b>. Hvert spil går fra 1 række til 2 rækker til fuld plade, og knappen <b>Videre til …</b> / <b>Næste spil</b> tager dig videre. Et nyt spil nulstiller tallene, men pladerne og vinderne bliver.',
          'Før hvert spil vælger du, hvordan der spilles: <b>printede plader</b>, <b>egne plader</b> eller <b>begge dele</b> – og hvilke plader (SPIL 1, SPIL 2 … også flere ad gangen, og gerne SPIL 1 igen).',
          'Pladegeneratoren laver plader til flere spil. Pladerne hedder nu <b>spiller-spil-plade</b>, fx 22-1-2, og kan skrives som 22.1.2 eller 22 1 2 i Tjek plade.',
          'Gevinster godkendes i <b>Tjek plade</b>. (Rettet 8. dec.: appen siger ikke selv til ved banko – spillerne holder selv øje med pladerne.)',
          '<b>Egne plader</b> kan appen ikke se – du registrerer vinderen. Spilles der kun på egne plader, er Pladegenerator og Tjek plade skjult. Tjek plade advarer, hvis en plade hører til et andet spil.',
          'Nyt vindue <b>Vindere</b> med aftenens gevinster, som også kan vises på storskærmen.'] },
      en: { t: 'Game 1, 2, 3 – and a winners list', p: [
          'The evening is split into <b>games</b>. Each game goes from 1 row to 2 rows to full card, and the <b>On to …</b> / <b>Next game</b> button takes you on. A new game clears the numbers, but the cards and the winners stay.',
          'Before each game you choose how it is played: <b>printed cards</b>, <b>own cards</b> or <b>both</b> – and which cards (GAME 1, GAME 2 … also several at a time, and GAME 1 again if you like).',
          'The card generator makes cards for several games. Cards are now called <b>player-game-card</b>, e.g. 22-1-2, and can be typed as 22.1.2 or 22 1 2 in Verify Win.',
          'Wins are approved in <b>Verify Win</b>. (Corrected 8 Dec: the app does not say by itself when a card has bingo – the players keep track of their cards.)',
          'The app cannot see <b>own cards</b> – you register the winner. When only own cards are played, the card generator and Verify Win are hidden. Verify Win warns when a card belongs to another game.',
          'New <b>Winners</b> window with tonight\'s wins, which can also be shown on the big screen.'] } },
    { id: '2026-12-07.2', img: 'img/news/2026-12-07-2.webp',
      da: { t: 'Flyene i 3D ligner rigtige fly', p: [
          'Cockpitruderne sidder nu, hvor de skal: <b>to forruder foran</b> på næsen og <b>to sideruder</b> på hver side, med rammer omkring. Næsen har fået en flad underside og en top, der skråner ned mod spidsen, som på et rigtigt trafikfly.',
          'Overfladen er mindre "plastik": pladerne skifter en anelse i nuancen, vingens forkant er blank metal, og bugen bag vingen har lidt grå snavs.',
          'Vingefanget passer nu til det rigtige fly (før var nogle typer op til 7 % for brede). Positionslysene er små punkter i dagslys i stedet for store lysskær.',
          'Det valgte fly i Aktive fly har ikke længere en farvet kant i venstre side – rækken løfter sig i stedet en smule fra listen.'] },
      en: { t: 'The 3D aircraft look like real aircraft', p: [
          'The cockpit windows are now where they belong: <b>two windscreen panes in front</b> of the nose and <b>two side windows</b> on each side, with frames around them. The nose has a flat underside and a top that slopes down to the tip, like a real airliner.',
          'The skin looks less like plastic: the panels vary slightly in shade, the wing leading edge is bare metal and the belly behind the wing has a little grey grime.',
          'The wingspan now matches the real aircraft (some types were up to 7 % too wide). In daylight the position lights are small points instead of big halos.',
          'The selected flight in Active Flights no longer has a coloured edge on the left – the row lifts slightly off the list instead.'] } },
    { id: '2026-12-07.1',
      da: { t: 'Skriv til flyet med ACARS i flypanelet', p: [
          'Når du følger et fly, har flypanelet nu et <b>ACARS-vindue</b>: tryk på ACARS-linjen, og du ser hele samtalen med flyet.',
          'Herfra kan du bede om en <b>positionsrapport</b>, sende <b>vejret</b> for destinationen, <b>skrive en besked</b> til flyet eller <b>omdirigere</b> det til ALT1/ALT2.',
          'Det er <b>samme samtale</b> som i Flyv med flyet – det du skriver det ene sted, ses også det andet. Når vinduet er lukket, viser linjen den nyeste besked og en prik ved nyt svar. Besætningens svar er simulerede.'] },
      en: { t: 'Write to the aircraft with ACARS in the flight panel', p: [
          'When you follow an aircraft, the flight panel now has an <b>ACARS window</b>: tap the ACARS line to see the whole conversation with the aircraft.',
          'From here you can ask for a <b>position report</b>, send the destination\'s <b>weather</b>, <b>write a message</b> to the aircraft or <b>divert</b> it to ALT1/ALT2.',
          'It is the <b>same conversation</b> as in Fly along – what you write in one place is shown in the other. While the window is closed, the line shows the newest message and a dot for a new answer. The crew\'s answers are simulated.'] } },
    { id: '2026-12-05.3',
      da: { t: 'Rettet: hvid jord i Flyv med flyet', p: [
          'På nogle telefoner blev jorden under flyet ikke tegnet, når 3D-terrænet var slået til – landskabet var helt hvidt, og bygningerne svævede. Flyv med flyet tjekker nu selv, om jorden bliver tegnet, og skifter ellers til <b>fladt landskab</b> (uden bjerge) og siger det. Valget huskes på enheden i en uge.'] },
      en: { t: 'Fixed: white ground in Fly along', p: [
          'On some phones the ground below the aircraft was not drawn when 3D terrain was on – the landscape was all white and the buildings floated. Fly along now checks by itself that the ground is drawn and otherwise switches to a <b>flat landscape</b> (no mountains) and says so. The choice is remembered on the device for a week.'] } },
    { id: '2026-12-05.2', img: 'img/news/2026-12-05-2.webp',
      da: { t: 'Flyene taxier ud fra gaten', p: [
          'Et nyt fly starter nu ved en <b>standplads</b> i afgangslufthavnen og <b>taxier ud til banen</b>, før det letter – både på kortet og i Flyv med flyet. På kortet viser en orange stiplet linje resten af taxivejen, og mærket viser fx "TAXI 22R".',
          'Taxiveje og standpladser kommer fra OpenStreetMap. Flyet venter lidt ved gaten, mens de hentes; kommer de ikke i tide, er taxien simuleret – og det står der ("SIM" / "simuleret").',
          'Efter taxien starter flyet ad banen og drejer først derefter ind på ruten. Andre fly, der taxier i nærheden, ses også i Flyv med flyet.',
          'Rettet: når man afsluttede Flyv med flyet på en telefon, kunne kortet blive hængende skråt og drejet og se gråt ud. Nu kommer det normale kort altid tilbage.'] },
      en: { t: 'Aircraft taxi out from the gate', p: [
          'A new flight now starts at a <b>stand</b> at its departure airport and <b>taxis out to the runway</b> before take-off – on the map and in Fly along. On the map a dashed orange line shows the rest of the taxi route, and the label reads e.g. "TAXI 22R".',
          'Taxiways and stands come from OpenStreetMap. The aircraft waits at the gate for a moment while they load; if they do not arrive in time the taxi is simulated – and it says so ("SIM" / "simulated").',
          'After the taxi the aircraft takes off along the runway and only then turns onto its route. Other aircraft taxiing nearby are shown in Fly along too.',
          'Fixed: leaving Fly along on a phone could leave the map tilted, turned and grey. The normal map now always comes back.'] } },
    { id: '2026-12-05.1', img: 'img/news/2026-12-05-1.webp',
      da: { t: 'Mere detaljeret fly, vejr og landskab', p: [
          '<b>Skyerne</b> i Flyv med flyet er nu rigtige cumulus-skyer: bygget af mange klumper med flad, grålig bund og solbelyste toppe – plus lag i mellemhøjde og tynde cirrus højt oppe.',
          '<b>Havet</b> er dybblåt med små bølger, og solen spejler sig i vandet, når den står foran flyet.',
          '<b>Stednavne med afstand</b>: byer, øer, bjergtoppe og lufthavne foran flyet vises med navn og afstand i NM, som i en flysimulator.',
          '<b>Flyet</b> har fået blank lak, der spejler himmel og jord, svage pladesamlinger – og en skygge på jorden ved start og landing.'] },
      en: { t: 'More detailed aircraft, weather and landscape', p: [
          'The <b>clouds</b> in Fly along are now real cumulus: built from many puffs with a flat, greyish base and sunlit tops – plus mid-level layers and thin cirrus high up.',
          'The <b>sea</b> is deep blue with small ripples, and the sun glints on the water when it is ahead of the aircraft.',
          '<b>Place names with distance</b>: towns, islands, peaks and airports ahead are shown with their name and distance in NM, as in a flight simulator.',
          'The <b>aircraft</b> has glossy paint that mirrors sky and ground, faint panel seams – and a shadow on the ground at take-off and landing.'] } },
    { id: '2026-12-04.6', img: 'img/news/2026-12-04-6.webp',
      da: { t: 'Flyv med flyet ligner nu en flysimulator', p: [
          'Landskabet under flyet har fået <b>veje, 3D-bygninger og vand</b> fra OpenStreetMap oven på skarpere satellitbilleder. Om natten lyser vejene som gadelys.',
          'Nye instrumenter som i en flysimulator: <b>fart</b> med farvebånd, TAS og Mach, <b>motor</b> (N1), <b>brændstof</b>, AOA, <b>flaps</b> og <b>hjul</b>, <b>højde</b> med valgt højde og rigtig QNH fra METAR, og stigning/fald.',
          'Navigationsskærmen er nu et <b>kompas</b> øverst til venstre med kurs (HDG) og planlagt kurs (CRS), og stadig med ruten og det fløjne spor.',
          'Fart, motor og brændstof er beregnet ud fra flytype og flyvningens fase – det er en simuleret flyvning.'] },
      en: { t: 'Fly along now looks like a flight simulator', p: [
          'The landscape below the aircraft has <b>roads, 3D buildings and water</b> from OpenStreetMap on sharper satellite imagery. At night the roads glow like street lights.',
          'New instruments as in a flight simulator: <b>airspeed</b> with colour bands, TAS and Mach, <b>engine</b> (N1), <b>fuel</b>, AOA, <b>flaps</b> and <b>gear</b>, <b>altitude</b> with the selected altitude and real QNH from the METAR, and vertical speed.',
          'The navigation display is now a <b>compass</b> at the top left with heading (HDG) and planned course (CRS), still with the route and the flown track.',
          'Speed, engine and fuel are calculated from the type and the phase of flight – it is a simulated flight.'] } },
    { id: '2026-12-04.5', img: 'img/news/2026-12-04-5.webp',
      da: { t: 'Rute, navigationsskærm og ACARS i Flyv med flyet', p: [
          'I <b>Flyv med flyet</b> ses den planlagte rute (lilla, stiplet) og det fløjne spor (grønt) nu både på jorden under flyet og på en lille navigationsskærm, som i cockpittet. Den viser, om flyet er <b>på ruten</b>, eller hvor mange NM det afviger – fx når det får en genvej eller flyver uden om vejr.',
          'Knappen <b>ACARS</b> åbner beskederne til og fra flyet: bed om en positionsrapport, send METAR for destinationen (rigtigt vejr, når det kan hentes), skriv en besked – eller omdirigér til ALT1/ALT2. Så drejer flyet mod den nye lufthavn, mens du flyver med. Besætningens svar er simulerede, og det står der.',
          'Når du trykker <b>Afslut</b>, er du tilbage på kortet, der følger flyet som før – samme zoom og vinkel.',
          'Knapperne Start og Landing er fjernet: flyet flyver sin egen tur.'] },
      en: { t: 'Route, navigation display and ACARS in Fly along', p: [
          'In <b>Fly along</b> the planned route (magenta, dashed) and the flown track (green) are now shown on the ground below the aircraft and on a small navigation display, as in the cockpit. It tells you whether the aircraft is <b>on route</b>, or how many NM it is off – for example when it gets a shortcut or flies round weather.',
          'The <b>ACARS</b> button opens the messages to and from the aircraft: ask for a position report, send the METAR for the destination (real weather when it can be fetched), write a message – or divert to ALT1/ALT2, and the aircraft turns towards the new airport while you fly along. The crew\'s answers are simulated, and it says so.',
          'When you press <b>Exit</b>, you are back on the map, following the aircraft as before – same zoom and angle.',
          'The Take-off and Landing buttons are gone: the aircraft flies its own flight.'] } },
    { id: '2026-12-04.4', img: 'img/news/2026-12-04-4.webp',
      da: { t: 'Hver flytype sin egen 3D-model', p: [
          'I <b>Flyv med flyet</b> har hver af spillets 21 flytyper (og fragtflyene) nu sin egen 3D-model i rigtig størrelse: 747 med pukkel (kort på fragtflyet), A380 med to dæk og to rækker vinduer, 737 MAX med delte winglets, 787 og 777 med skrå vingespidser, 777 med seks hjul på hvert hovedhjul, ATR med hjulkåber og Dash 8 med hjulene i motorerne.',
          'Embraer 190/175 har nu motorerne under vingerne – både i 3D og på kortet – og A380 har sit eget, bredere ikon.',
          'Flere detaljer på alle modeller: døre, cockpitruder, motorer med fan og spinner, kåber under vingerne, klapper, spoilere og krængeror.',
          'Fragtflyene (777F, 767F, A330F og 747F) har fragt-bemaling uden vinduer, den store lastedør i venstre side – og 747F har næsedøren.'] },
      en: { t: 'Every aircraft type its own 3D model', p: [
          'In <b>Fly along</b> each of the game\'s 21 aircraft types (and the freighters) now has its own 3D model at its real size: the 747 with its hump (short on the freighter), the A380 with two decks and two rows of windows, the 737 MAX with split winglets, the 787 and 777 with raked wingtips, six-wheel main gear on the 777, gear fairings on the ATR and the Dash 8 with its gear in the engine nacelles.',
          'The Embraer 190/175 now has its engines under the wings – in 3D and on the map – and the A380 has its own, wider icon.',
          'More detail on every model: doors, cockpit windows, engines with fan and spinner, fairings under the wings, flaps, spoilers and ailerons.',
          'The freighters (777F, 767F, A330F and 747F) have a cargo livery without windows, the big cargo door on the left side – and the 747F has its nose door.'] } },
    { id: '2026-12-04.3', img: 'img/news/2026-12-04-3.webp',
      da: { t: 'Hele spillet i flyets tid – og taxi til standpladsen', p: [
          'Når du <b>flyver med et fly</b>, går hele spillet nu i samme tid som flyet: i virkelig tid, eller 4× og 16× hvis du skruer op. Alle de andre fly følger med. Når du afslutter, kører spillet igen i sit normale tempo.',
          'Efter landingen taxier flyet til en standplads og parkerer. Taxiveje og standpladser kommer fra OpenStreetMap; findes de ikke, er taxien simuleret – og det står der.',
          'Rettet: når man trykkede på et fly lige efter start (især på telefon), kunne lufthavnens kort eller et lille lufthavnsmærke dukke op ved siden af flyet. Nu vælges kun flyet.'] },
      en: { t: 'The whole game on the aircraft\'s clock – and taxi to the stand', p: [
          'When you <b>fly along</b>, the whole game now runs on the aircraft\'s clock: real time, or 4× and 16× if you speed up. All the other aircraft follow. When you exit, the game runs at its normal pace again.',
          'After landing the aircraft taxis to a stand and parks. Taxiways and stands come from OpenStreetMap; where there are none, the taxi is simulated – and it says so.',
          'Fixed: pressing an aircraft just after take-off (especially on a phone) could open the airport card or a small airport label next to it. Now only the aircraft is selected.'] } },
    { id: '2026-12-04.2', img: 'img/news/2026-12-04-2.webp',
      da: { t: 'Fem kameraer, den rigtige sol og andre fly', p: [
          '<b>Flyv med flyet</b> har fået fem kameraer: bag flyet, cockpit, vinduesplads, fra siden og frit kamera. Skift med tasterne 1–5 eller kamera-knappen, og træk for at dreje rundt om flyet.',
          'Lyset følger den rigtige sol over flyet: dagslys, solnedgang og nat med bylys fra NASA. Andre fly fra spillet inden for 50 NM ses med et lille mærke.',
          'Hver flyvning har sin egen bemaling med BINGO-titler og registrering, fragtfly i fragtfarver. Og der er svag motorlyd og kabine-"ding", som kan slås fra.'] },
      en: { t: 'Five cameras, the real sun and other aircraft', p: [
          '<b>Fly along</b> now has five cameras: chase, cockpit, window seat, side view and a free camera. Switch with keys 1–5 or the camera button, and drag to turn around the aircraft.',
          'The light follows the real sun over the aircraft: daylight, sunset and night with city lights from NASA. Other aircraft of the game within 50 NM are shown with a small tag.',
          'Each flight has its own livery with BINGO titles and registration, freighters in cargo colours. And there is faint engine sound and cabin chimes, which can be turned off.'] } },
    { id: '2026-12-04.1', img: 'img/news/2026-12-04-1.webp',
      da: { t: 'Fra bane til bane – med bjerge og rigtigt vejr', p: [
          '<b>Flyv med flyet</b> starter nu på en rigtig bane i afgangslufthavnen og lander på en bane i destinationen – op mod vinden. Hjul og flaps går ud og ind, og der er call-outs som "V1", "Rotate" og "Touchdown".',
          'Ægte 3D-terræn: bjerge og dale under flyet. Skyerne følger vejret (lave, mellemhøje og høje skyer), og man flyver igennem dem.',
          'Knapperne <b>Start</b> og <b>Landing</b> springer direkte til start eller indflyvning.'] },
      en: { t: 'Runway to runway – with mountains and real weather', p: [
          '<b>Fly along</b> now takes off from a real runway at the departure airport and lands on a runway at the destination – into the wind. Gear and flaps go up and down, with call-outs like "V1", "Rotate" and "Touchdown".',
          'Real 3D terrain: mountains and valleys below the aircraft. The clouds follow the weather (low, mid and high cloud), and you fly through them.',
          'The <b>Take-off</b> and <b>Landing</b> buttons jump straight to the take-off or the approach.'] } },
    { id: '2026-12-03.1', img: 'img/news/2026-12-03-1.webp',
      da: { t: 'Flyv med flyet', p: [
          'Vælg et fly og tryk <b>Flyv med flyet</b>: som i en flysimulator kommer kameraet ned lige bag flyet – en 3D-model af flytypen, der krænger i sving, med positionslys og kondensstriber, over satellitbilleder og skyer.',
          'Instrumenter som i cockpittet: fart, højde, stigning og kurs. Turen flyver i virkelig tid (eller 4×/16×). Stop med Afslut eller Esc.',
          'METAR hentes nu direkte fra MET Norway, så vejret virker, selv når de gratis mellemled er nede.',
          'Attract mode er fjernet.'] },
      en: { t: 'Fly along', p: [
          'Select an aircraft and tap <b>Fly along</b>: like a flight simulator, the camera drops down just behind the aircraft – a 3D model of its type that banks in turns, with navigation lights and contrails, over satellite imagery and clouds.',
          'Cockpit-style instruments: speed, altitude, vertical speed and heading. The flight runs in real time (or 4×/16×). Stop with Exit or Esc.',
          'METARs now come straight from MET Norway, so the weather works even when the free proxies are down.',
          'Attract mode has been removed.'] } },
    { id: '2026-11-27.4', date: '2026-11-26', img: 'img/news/2026-11-27-4.webp',
      da: { t: 'Kabine og last', p: [
          'Vælg et fly: passagerfly viser kabinen set oppefra med klasser og optagne sæder, antal passagerer og besætning.',
          'Ca. hvert femte store fly er nu et fragtfly (fx 777F og 747-8F). Det viser pallerne på lastdækket, hvad de indeholder, vægten og tyngdepunktet.',
          'Tryk på tegningen for at se den stort. Det store tal bruger nu en skrifttype uden prik i nullet.'] },
      en: { t: 'Cabin and cargo', p: [
          'Select an aircraft: passenger flights show the cabin from above with classes and taken seats, passengers and crew.',
          'About one in five big aircraft is now a freighter (e.g. 777F and 747-8F). It shows the pallets on the main deck, their contents, the weight and the centre of gravity.',
          'Tap the drawing to see it large. The big number now uses a typeface without a dot in the zero.'] } },
    { id: '2026-11-27.3', date: '2026-11-26', img: 'img/news/2026-11-27-3.webp',
      da: { t: 'Omdirigér fly med ACARS', p: [
          'Tryk <b>Omdirigér</b> ved ALT1 eller ALT2 i flypanelet, og bekræft: flyet får en ACARS-besked, besætningen svarer WILCO, og flyet drejer mod den alternative lufthavn.',
          'Tryk på en lufthavn i flypanelet for at se lufthavnskortet.',
          'Ruter og spor vises nu kun for det valgte fly, så kortet er roligt – også med 90 fly i luften.'] },
      en: { t: 'Divert aircraft via ACARS', p: [
          'Tap <b>Divert</b> next to ALT1 or ALT2 in the flight panel and confirm: the aircraft gets an ACARS message, the crew answers WILCO and turns towards the alternate.',
          'Tap an airport in the flight panel to see the airport card.',
          'Routes and tracks are now only shown for the selected flight, so the map stays calm – even with 90 aircraft airborne.'] } },
    { id: '2026-11-27.2', date: '2026-11-26', img: 'img/news/2026-11-27-2.webp',
      da: { t: 'GADSS og landede fly', p: [
          'En rød GADSS-advarsel får nu en tydelig puls fra cirklen om flyet.',
          'Når en GADSS-hændelse er overstået, bliver den stående i højdeprofilen: gul, hvor positionsrapporten var forsinket, og rød, hvor det var en advarsel.',
          'Landede fly fjerner deres spor fra kortet, så kortet ikke bliver rodet. Vælg flyet for at se det igen.'] },
      en: { t: 'GADSS and landed flights', p: [
          'A red GADSS warning now pulses clearly from the circle round the aircraft.',
          'When a GADSS event is over it stays on the vertical profile: yellow where the position report was overdue, red where it was a warning.',
          'Landed flights remove their track from the map, so it does not get cluttered. Select the flight to see it again.'] } },
    { id: '2026-11-27.1', date: '2026-11-26', img: 'img/news/2026-11-27-1.webp',
      da: { t: 'Realistiske ruter uden om konfliktzoner', p: [
          'Flyene følger ruten i lige stykker med bløde sving – ingen slingren.',
          'Som rigtige fly får de indimellem en genvej eller flyver en kort omvej uden om vejr.',
          'Følger du et fly på det flade kort, glider kortet nu jævnt under flyet i stedet for at hoppe.',
          'Ruterne går uden om lukket luftrum efter EU-luftfartsmyndigheden EASA’s konfliktzone-advarsler – fx Rusland, Belarus, Ukraine, Iran, Irak, Syrien, Sudan og Den Persiske Bugt. Europa–Asien går via Kaukasus eller syd om.',
          'Nyt vejrlag: <b>Lukkede luftrum (EASA)</b> under Advarsler. Rød = lukket, gul = advarsel (fx kun lukket i lav højde). Klik på en zone for EASA’s advarsel. Zonerne opdateres, når EASA ændrer dem.'] },
      en: { t: 'Realistic routes around conflict zones', p: [
          'Aircraft follow the route in straight legs with smooth turns – no weaving.',
          'Like real flights they sometimes get a shortcut or fly a short detour round weather.',
          'When you follow an aircraft on the flat map, the map now glides smoothly under it instead of jumping.',
          'Routes avoid closed airspace according to the conflict zone bulletins of the EU aviation agency EASA – e.g. Russia, Belarus, Ukraine, Iran, Iraq, Syria, Sudan and the Persian Gulf. Europe–Asia goes via the Caucasus or further south.',
          'New weather layer: <b>Closed airspace (EASA)</b> under Warnings. Red = closed, amber = caution (e.g. closed only at low level). Click a zone for EASA’s bulletin. The zones are updated when EASA changes them.'] } },
    { id: '2026-11-26.2', img: 'img/news/2026-11-26-2.webp',
      da: { t: 'Nyheder på velkomstkortet', p: [
          'Når du kommer tilbage, kan du nu se her på velkomstkortet, hvad der er nyt siden sidst.',
          'Alle nyheder står også i manualen under <b>Nyheder</b>.'] },
      en: { t: 'Updates on the welcome card', p: [
          'When you come back, the welcome card now shows what has changed since your last visit.',
          'All updates are also listed in the manual under <b>What’s new</b>.'] } },
    { id: '2026-11-26.1', img: 'img/news/2026-11-26-1.webp',
      da: { t: 'Roligere design', p: [
          'Flade, tydelige knapper og et roligere BANKO-skilt.',
          'Det store tal bruger en tydeligere skrifttype.',
          'I mørkt tema er knapperne nu lyse og tydelige.'] },
      en: { t: 'Calmer design', p: [
          'Flat, clear buttons and a calmer BINGO sign.',
          'The big number uses a clearer typeface.',
          'In the dark theme the buttons are now light and easy to see.'] } },
    { id: '2026-11-23.2', img: 'img/news/2026-11-23-2.webp',
      da: { t: 'Lufthavnskort', p: [
          'Klik på en lufthavn: se fly i luften derfra, fly på vej ind med ETA og landede fly.',
          'Bestil (simuleret) assistance ved landing, fx ambulance, PRM eller teknikker.',
          'Gem dine egne kontakter pr. lufthavn og ring direkte op.',
          'Det fulgte fly hopper ikke længere på kortet.'] },
      en: { t: 'Airport card', p: [
          'Click an airport: see flights airborne from it, inbound flights with ETA and landed flights.',
          'Request (simulated) assistance on arrival, e.g. ambulance, PRM or technician.',
          'Save your own contacts per airport and call them directly.',
          'The followed aircraft no longer appears to hop on the map.'] } },
    { id: '2026-11-23.1', img: 'img/news/2026-11-23-1.webp',
      da: { t: 'Bedre vejr på kortet', p: [
          'Jetstrømmene tegnes som glatte linjer med rigtige vinddata.',
          'Nedbørsradar (RainViewer) ligger nu i menuen Vejrlag.',
          'Animerede vinde følger krumningen på 3D-globussen.',
          'Tropiske cykloner vises igen, og ikonet står fast på cyklonen.',
          'På mobil hopper listen "Mere" ikke længere op i toppen.'] },
      en: { t: 'Better weather on the map', p: [
          'Jetstreams are drawn as smooth lines from real wind data.',
          'Precipitation radar (RainViewer) is now in the Weather layers menu.',
          'Animated winds follow the curve of the 3D globe.',
          'Tropical cyclones show again, and the icon stays on the cyclone.',
          'On phones the "More" list no longer jumps to the top.'] } },
    { id: '2026-11-22.1', img: 'img/news/2026-11-22-1.webp',
      da: { t: 'Flytyper, GADSS og nye vejrlag', p: [
          'Hvert fly får en type, der passer til ruten, med eget ikon, højde og fart.',
          'Simulerede GADSS-advarsler, når et fly ikke har meldt position – også i højdeprofilen.',
          'Mange nye vejrlag: animerede vinde, CAPE, skydække, tåge, isslag, lufttryk, temperatur, satellit m.fl.'] },
      en: { t: 'Aircraft types, GADSS and new weather layers', p: [
          'Every flight gets a type that suits the route, with its own icon, cruise level and speed.',
          'Simulated GADSS alerts when an aircraft has not reported its position – also in the vertical profile.',
          'Many new weather layers: animated winds, CAPE, cloud cover, fog, freezing rain, pressure, temperature, satellite and more.'] } },
    { id: '2026-11-21.1', img: 'img/news/2026-11-21-1.webp',
      da: { t: 'Mobil og kamera', p: [
          'En enklere mobilversion med faner i bunden – både stående og liggende.',
          'Kameraet glider blødt hen til et fly, når du vælger det.'] },
      en: { t: 'Phones and camera', p: [
          'A simpler phone version with tabs at the bottom – portrait and landscape.',
          'The camera glides smoothly to an aircraft when you select it.'] } },
    { id: '2026-11-20.1', img: 'img/news/2026-11-20-1.webp',
      da: { t: 'Manual og ruter', p: [
          'Manual i appen på dansk og engelsk (tryk <b>?</b> eller tasten <b>H</b>).',
          'Klikbare lufthavne og realistiske planlagte ruter.'] },
      en: { t: 'Manual and routes', p: [
          'In-app manual in Danish and English (press <b>?</b> or the <b>H</b> key).',
          'Clickable airports and realistic planned routes.'] } }
];
const CHANGELOG_KEY = 'bingoSeenChangelog';

function changelogSeen() { try { return localStorage.getItem(CHANGELOG_KEY); } catch (e) { return null; } }
function markChangelogSeen() { try { localStorage.setItem(CHANGELOG_KEY, CHANGELOG[0].id); } catch (e) {} }
// Visitors from before this feature have no "seen" mark yet; we recognise them by anything else Bingo Watch
// has saved in this browser (game, settings, weather cache …). Checked once, before this visit saves anything.
// a returning visitor has stored something before (the intro on/off setting doesn't count)
const CHANGELOG_RETURNING = (() => { try { return Object.keys(localStorage).some(k => k.startsWith('bingo') && ![CHANGELOG_KEY, 'bingoIntro', 'bingoLite'].includes(k)); } catch (e) { return false; } })();
// Entries the visitor has not seen. A first-time visitor gets none: to them everything is new.
function unseenChangelog() {
    const seen = changelogSeen();
    if (seen) return CHANGELOG.filter(e => e.id > seen);
    return CHANGELOG_RETURNING ? CHANGELOG : [];
}
function changelogDate(e) {
    const [y, m, d] = (e.date || e.id).slice(0, 10).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(currentLang === 'da' ? 'da-DK' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}
function changelogEntryHtml(e) {
    const L = e[currentLang === 'da' ? 'da' : 'en'], da = currentLang === 'da';
    const pic = e.img ? `<button type="button" class="news-thumb" onclick="openNewsImage('${e.id}')" aria-label="${da ? 'Vis billede' : 'Show picture'}: ${L.t}">` +
        `<img src="${e.img}" alt="${L.t}" loading="lazy" onerror="this.parentNode.remove()"></button>` : '';
    return `<div class="news-entry${e.img ? ' has-pic' : ''}"><div class="news-text"><div class="news-head"><b>${L.t}</b><span class="news-date">${changelogDate(e)}</span></div>` +
        `<ul>${L.p.map(x => `<li>${x}</li>`).join('')}</ul></div>${pic}</div>`;
}
// Full-size picture on top of everything; click anywhere or press Esc to close.
function openNewsImage(id) {
    const e = CHANGELOG.find(x => x.id === id); if (!e || !e.img) return;
    const L = e[currentLang === 'da' ? 'da' : 'en'];
    closeNewsImage();
    const box = document.createElement('div');
    box.id = 'news-lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', L.t);
    box.innerHTML = `<figure><img src="${e.img}" alt="${L.t}"><figcaption>${L.t} · ${changelogDate(e)}</figcaption></figure>`;
    box.addEventListener('click', closeNewsImage);
    document.body.appendChild(box);
}
function closeNewsImage() { const b = document.getElementById('news-lightbox'); if (b) b.remove(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('news-lightbox')) { e.stopImmediatePropagation(); closeNewsImage(); } }, true);
// "New since last time" block at the top of the welcome card (only for returning visitors with unseen entries).
const newsMax = () => (window.innerWidth < 900 ? 2 : 3);   // phones: keep the welcome card short
function renderBriefingNews() {
    const box = document.getElementById('briefingNews'); if (!box) return;
    const list = unseenChangelog(), da = currentLang === 'da';
    document.body.classList.toggle('has-news', list.length > 0);
    if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
    const max = newsMax(), more = list.length > max ? list.length - max : 0;
    box.hidden = false;
    box.innerHTML = `<div class="briefing-h3 news-title"><span class="material-icons-outlined">new_releases</span>${da ? 'Nyt siden sidst' : 'New since your last visit'}</div>` +
        list.slice(0, max).map(changelogEntryHtml).join('') +
        `<button type="button" class="news-all" onclick="openManual('news')">${more ? (da ? `+ ${more} mere – se alle nyheder` : `+ ${more} more – see all updates`) : (da ? 'Se alle nyheder' : 'See all updates')}${typeof OPEN_ARROW === 'string' ? OPEN_ARROW : ' ›'}</button>`;
    if (typeof fitBriefingCard === 'function') fitBriefingCard();
}
// Manual chapter body (all entries).
function changelogManualHtml(lang) {
    const keep = currentLang; currentLang = lang;
    const h = CHANGELOG.map(changelogEntryHtml).join('');
    currentLang = keep;
    return `<p>${lang === 'da' ? 'De seneste opdateringer af Bingo Watch, nyeste først.' : 'The latest updates to Bingo Watch, newest first.'}</p><div class="news-list">${h}</div>`;
}
