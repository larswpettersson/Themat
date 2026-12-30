# Designprinciper för Themat

[In English](DESIGN-PRINCIPLES.md). Det som är planerat men inte byggt står i [planen](docs/plan.md).

Themat är ett handskrivet anteckningsblock för en högstadieelev, med en handledare som ställer frågor i marginalen. Principerna gäller alla versioner: webbappen, versionen utan Google, offlinefilen och artefakten i Claude. Vid tveksamhet: välj det som känns mest som papper och penna.

## 1. Som papper och penna
- Naturlig känsla, ingen teknik i onödan.
- Inga nummer, id:n eller statusrutor på sidan.
- Handledaren pekar med en handritad ring, understrykning eller pil, inte med nummer eller hänvisningar. Numrerade anteckningar provades i tanken men blev för komplext.
- Ett tips som tas bort försvinner bara. Inget behöver numreras om.

## 2. Pennan skriver alltid
- Inget får kapa ett streck: varken menyer, systemets gester (Scribble, kopieringsmeny, textmarkering), zoom eller snabbmenyn. Avbryter systemet ändå ett streck sparas det som hann skrivas.
- Ett stilla finger öppnar snabbmenyn, med alla verktyg (suddet väntar tills fingret rör sig). En penna som står still mitt i skrivandet gör det inte.
- En linje, fyrkant eller ring rättas bara när eleven själv ber om det, genom att hålla pennan still innan den lyfts. Det syns direkt, och Ångra ger tillbaka det handritade. Ritar eleven vidare var det bara en paus, och strecket är kvar. Skrift rättas aldrig.
- När en penna har använts ritar fingrar inte längre (handflatsskydd). Fingret scrollar (och zoomar med dubbeltryck och dra), och pennan skriver.

## 3. Lugn verktygsrad
- På en vanlig Chromebook i liggande läge (**1366×768**) ryms alla ikoner på **en rad**, även när något är utfällt.
- Raden är **alltid en rad**, på alla skärmar. Två rader täcker felmeddelandena, som fäster precis under den. Blockets namn står längst till vänster, högst två knappar brett. Sparstatusen ligger under Mer, och en röd prick på Mer visar att något inte är sparat. Får knapparna inte plats (telefon, delad skärm) flyttar de som inte är verktyg till en egen del överst under **Mer**, hellre än att raden scrollas: det som ligger utanför skärmen hittas inte.
- **Det viktigaste ligger still.** Blocket, tre pennor, palett, sudd, lasso, ångra och gör om har fasta platser. Efter ett rakt streck kommer resten. Platserna där ändras bara när man väljer något under Mer: det byter plats med den knapp som använts längst sedan. Att bara byta verktyg flyttar inget.
- **Ordningen kommer av sig själv.** Appen frågar efter ämne och rubrik när ett block börjar, sätter datumet och sorterar. Frågan går alltid att hoppa över, och ett ämne visas som text, aldrig bara som färg.
- Val öppnas i små menyer **över** sidan. De knuffar aldrig något i raden.
- Det som är valt syns alltid på knappen: pennans färg och tjocklek som ett streck under pennan, zoomen som procent. Verktyg som ligger under Mer gör Mer-knappen markerad när de är valda.
- Fält som byter text (till exempel sparstatus) har fast bredd.

## 4. Få ikoner, och alla förklarade
- Bara det som behövs för enkla anteckningar syns. Det som används sällan ligger under **Mer (⋯)**.
- Varje ikon har ett tips vid hovring med mus eller penna, men inget tips vid beröring, och finns med i **Hjälp (?)**.
- Namn, ikoner och hjälptexter har en enda källa (`src/components/toolHelp.ts`), så att knappar, tips och Hjälp alltid stämmer.
- **Hjälp visar hellre än beskriver.** Korta explanogram visar det som är svårt att förklara med ord, till exempel att dröja med pennspetsen. Varje knapp har en enda kort mening; detaljerna står i README. Stäng går alltid att nå, och går det att scrolla syns det.

## 5. Följ ritappars vanor
- Verktyg (penna, sudd, lasso) är skilda från egenskaper (färg, tjocklek). Att byta färg byter inte verktyg.
- Ingen nypzoom med två fingrar: den krockade med pennan och linjalen och fungerade dåligt på iPad. Zooma med lassot (Zooma), med dubbeltryck och dra med ett finger (som i kartappar), eller med Ctrl + hjul. Det finns alltid ett tryck tillbaka till 100 %, både i verktygsraden och i snabbmenyn.
- Det som går att skala visar det: en ny bild är markerad med handtag i hörnen, och ett tryck med lassot tar fram dem igen. Penna och finger gör samma sak.
- En rättad figur ändras med handtag när den är ensam vald. En rektangel förblir en rektangel och en linje en linje. Vanlig skrift får aldrig handtag, så att den inte blir utdragen.
- Ctrl+Z / Ctrl+Y, Delete och Esc gör det man väntar sig.

## 6. Snabbmenyn går att lära sig med handen
- Snabbmenyn har **högst 8 platser**, placerade **symmetriskt** som väderstreck. Det gör att handen lär sig var valen finns (proprioception, muskelminne) och kan välja med en gest utan att titta. Efteråt visas valet kort vid skärmens kant, så att man ser vad gesten valde utan att platsen man tryckte på blir upptagen. Menyn öppnas även på den grå ytan runt papperet. Forskning om cirkelmenyer (marking menus) visar att 8 riktningar är gränsen för säkra val.
- Knappen **Snabbmeny** längst till vänster är **fjädrande**: håll fingret på den (vänster hand) så syns menyn direkt där pennspetsen är, hovrar eller senast var, och pennan väljer. Släpps fingret försvinner menyn. Pennorna (Chromebook, Apple Pencil) har ingen knapp som appen kan använda.
- En **svajp** åt ett håll räcker: den väljer det den passerar, även om den släpps långt utanför menyn. Menyn kommer efter 0,175 s med stilla finger.
- En plats betyder **alltid samma sak**. Valen byter inte plats beroende på läge eller historik.
- Färgplatser är därför **fasta favoriter** som eleven själv väljer, inte "senast använda". Senast använda flyttar runt färgerna, och då kan handen inte lära sig dem.
- Platserna (medurs från norr):

  |  |  |  |
  |:-:|:-:|:-:|
  | Penna blå | **Penna svart** | Penna röd |
  | **Ångra** | · | **Gör om** |
  | Lasso | **Sudd** | Zoom 100 % |

  Pennorna upptill för att skriva, bakåt till vänster och framåt till höger, och rätta nedåt. Lasso snett ned till vänster, och vägen tillbaka från zoom snett ned till höger. Linjalen finns i verktygsraden.

## 7. Handledaren ger aldrig svaret
- Den ställer sokratiska frågor och ger ledtrådar, en eller två korta anteckningar åt gången.
- **Tydligt när det stämmer.** Är något rätt säger handledaren det först, och varför. En ny fråga kommer bara när något är kvar i uppgiften. En fråga i stället för ett besked får eleven att tro att hon gjort fel.
- Det som stämmer får ett handskrivet **R**. Aldrig en bock: den betyder fel i svensk skola. Fel får inget tecken, bara en ledtråd. Är handledaren osäker säger den det i stället för att gissa.
- Elevens skrift, uppgiften och handledarens anteckningar hålls isär (`meta.author`), så att handledaren aldrig tar sina egna tips för elevens lösning.
- **Text som AI:n skriver i handstil** är något annat än handledarens tips. Eleven skriver själv, så funktionen finns inte i lassot. Den heter **Infoga text** och finns i explanogrammet när det är pausat, bara i artefakten. Den väljs som ett verktyg: knappen byter aldrig text, och det man ska göra härnäst står på sidan, inte i raden. Texten hamnar alltid där man pausade, och svaret avbryter aldrig den som har gått vidare. Den räknas aldrig som elevens arbete.
- Text som AI:n skrivit är märkt i blocket (`meta.author: "ai"`), så att handledaren aldrig räknar den som elevens arbete, även om den ser ut som hennes skrift.
- Texten byggs av elevens egna bokstäver. Bara tecken som saknas ritas av modellen. Saknas ett tecken helt skrivs ingenting: en text med luckor är värre än ingen.
- Anteckningarna kan dämpas eller tas bort.
- Ett tips hör till ett objekt, inte till en plats på papperet: flyttas objektet följer länken med.
- Handledarens markeringar ritas in och texten visas i en pratbubbla. Högtalarknappen läser upp den; av sig självt läses inget upp om man inte slår på det.
- Bubblan går att flytta undan med fingret. Det den beskriver ligger kvar, och en linje går dit.

## 8. Enkelt före fler val
- **Få men effektiva funktioner.** Komplexiteten hålls låg. Det ska vara lätt att välja, och eleven ska inte fastna i omständliga funktioner. Det som bara vissa behöver ligger ett steg bort och stör inte de andra.
- Allt går att ångra. Det som raderas går att hämta tillbaka (Drive-papperskorgen i artefakten).
- Blocken sparas på ett ställe per version, automatiskt. Eleven ska inte behöva tänka på att spara.

## 9. Hennes hårdvara
- Chromebook med penna (surfplatteläge och liggande), iPad med Apple Pencil, och mus och styrplatta.
- Allt ska gå med penna och fingrar, och allt ska gå med mus och tangentbord.

## 10. Integritet
- API-nyckeln stannar i webbläsaren. Via nyckeln används bara Haiku; den kraftigare modellen används bara i artefakten, på handledarens eget Claude-konto (18 år, se princip 15).
- Versionen utan Google och offlinefilen kontaktar aldrig Google.
- Inget skickas till handledaren förrän eleven trycker Fråga eller ber om ett förslag.
- Röstfrågan använder webbläsarens taligenkänning, som skickar ljudet till Google (Chrome) eller Apple (iPad). Den finns därför inte i versionen utan Google.
- **Elevens ljud sparas aldrig**, bara texten. Ljud som en vuxen har skapat med en AI-röst, eller läst in själv, och godkänt sparas däremot med explanogrammet. Det görs på en egen sida för vuxna, skild från elevens mikrofon, och går alltid att ta bort. Är rösten AI-genererad visar spelaren det. En vuxens inspelning skickas inte till någon rösttjänst. Rutans mikrofon skickar ljudet till webbläsarens taligenkänning (Google eller Apple) och i artefakten i första hand till Claudes diktering. I Claude-appen på iPad och iPhone, i versionen utan Google och i offlinefilen har rutan ingen egen mikrofon, bara tangentbordets.
- **Rösten läser tecken som ord** ("är lika med", "i kvadrat", "ger"), oavsett ämne. Texten på skärmen ändras aldrig, och vid tvekan läses tecknet som det står.
- Uppläsningen av handledartips använder webbläsarens talsyntes. En nätverksröst (till exempel "Google svenska" i Chrome) skickar texten till röstens tjänst, därför använder versionen utan Google bara röster som finns på enheten; finns ingen sådan läses inget upp. I webbappen och artefakten kan alltså texten skickas till Google eller Apple, beroende på vald röst; artefakten använder i första hand Claudes röst Buttery där den finns, även för tipsen. ⚙ visar vilken röst som läser, och varför. Automatisk uppläsning är av från början och slås på i ⚙. Texten finns alltid kvar i pratbubblan.

## 11. Spara det som behövs för att kunna spela upp
- Varje penndrag sparas med tid för varje punkt, och suddade drag sparas med när de suddades. Det kan inte läggas till i efterhand, så det sparas från början.
- Formatet är kompakt (version 2, se README, *Filformat*), och äldre block går alltid att öppna.

## 12. Ett explanogram förklarar, det återger inte
- Uppspelningen visar bara det som står kvar på sidan: inga suddningar, omtag eller misstag.
- Ordningen är logisk, inte nödvändigtvis den skrivna. Handledaren föreslår, eleven putsar: flyttar, byter rubrik, tar bort steg eller skriver en kommentar. Ingenting behöver skrivas om.
- Hennes egen handstil i rörelse, med korta jämna pauser i stället för de verkliga.
- Ett steg som tas bort döljs bara i uppspelningen. Skriften på sidan rörs aldrig av ordningen.
- **Pausa och skriv.** Pausad visar sidan allt, men det som inte är uppspelat är blekare. Det man skriver spelas upp precis där man pausade. Så kan en lärare eller klasskompis peka ut något i det eleven skrivit.
- När det spelas tittar man, och när det är pausat kan man ändra. Verktygen för att ändra syns först då.
- **Klar** i stället för ett kryss: allt sparas hela tiden, och inget går förlorat när man lämnar.
- **Beskrivningen** är fraser som hör till dragen, inte till stegen. Den följer med när ordningen ändras och försvinner med det den beskriver.
- Varje fras läses upp medan dess drag ritas, och nästa väntar tills både rösten och pennan är klara. Texten syns alltid som undertext, och rösten går att stänga av.
- **Pennan följer rösten.** En fras läses i taget, och pennan går lite fortare eller lugnare så att de blir klara samtidigt. Appen lär sig hur fort rösten på enheten läser. Mellan stegen är pausen längre, så att man hinner titta.
- Beskrivningen kommer till på tre sätt som ger samma resultat: tala, be om ett förslag eller skriv den själv. Den går alltid att rätta, i rutan eller i Ordningen.
- **Den som berättar bestämmer takten.** Explanogrammet gås igenom en del i taget, och delarna är samma som stegen i Ordningen. Delen ritas i vanlig hastighet och väntar. Texten i rutan hör alltid till den del som visas, så ingen behöver koppla något själv.
- **Ett flöde, överallt.** ▶, Berätta, Nästa, Klar och lyssna. Det kräver ingen markering och är likadant i alla versioner; det enda som skiljer är om rutan har en egen mikrofon.
- Ritar man medan man berättar blir det en ny del. Det gäller även på en tom sida.
- **Kopplingen syns.** Det som beskrivningen handlar om är svagt gulmarkerat, både när man berättar och när man lyssnar.
- **Rösten börjar i själva trycket**, eftersom iPhone och iPad annars kan tysta den. Hörs den inte säger appen det, och undertexten går vidare.
- En enda ordning per sida och en knapp (▶), inget val mellan "verklig" och "AI".

## 13. Markera först, välj sedan
- Det finns ett enda lasso. Det är det enda sättet att peka ut en del av sidan. **Lassot väljer och anpassar.** Det skapar inget nytt, men det valda går att kopiera, flytta och duplicera.
- Skrift ringas in, eller väljs **ett streck i taget med ett tryck**. Det behövs när något annat står tätt intill. Ett tryck till tar bort strecket. Förklaringsrutor och bilder väljs alltid med ett tryck, så att de inte följer med av misstag.
- **Markeringen visar precis det som är valt:** formen man ritade är kvar, och de valda dragen får en svag blå kant. En nästan rak ram eller ellips rättas till, men aldrig så att annan skrift väljs. En handpekare visar vad som går att ta i.
- När något är inringat kommer en rad under det med det man kan göra: **?** (fråga), **Skriv en fråga eller beskrivning** (tangentbord eller handskrift), **Säg en fråga**, **Zooma**, **Välj alla**, **Klipp ut och kopiera** (med Klipp ut, Kopiera och Duplicera) och **Radera**. Efter en fråga eller beskrivning är pennan tillbaka. Efter Radera och Klipp ut är lassot kvar. **Klistra in** visas där man trycker med lassot på en tom plats, och ligger alltid under Mer.
- Raden ligger alltid helt inne på skärmen, även när det inringade når kanten.

- Fler inringningar **läggs till**. Ett tryck bredvid släpper allt. **Välj alla** tar hela sidan.
- **Det valda går att dra vart som helst, även till en annan sida.** Sidan som tar emot får en ram. Det som släpps hamnar helt innanför kanten på en enda sida: inget delas mellan två sidor, och inget försvinner utanför.
- Det finns **ett** textfält. Under det väljer man vad texten är: **Fråga** eller **Lägg till beskrivning**. Egen text sparas ord för ord; är fältet tomt föreslår handledaren en.
- Det som görs gäller **exakt det markerade**, även när det ligger på flera ställen.

## 14. En vy
- Allt sker på sidan. Ett läge, som uppspelningen, lägger till en rad eller en panel men byter aldrig ut sidan.
- Då fungerar pennan, suddet, lassot, zoomen och snabbmenyn likadant överallt, och handen behöver inte lära om.
- Att börja skriva räcker för att pausa uppspelningen; inget läge måste stängas först.

## 15. Trygg för elever under 18
Themat är gjort för högstadiet, så nästan alla elever är minderåriga. Utgångspunkten är [Anthropics riktlinjer för produkter som används av minderåriga](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors). De är skrivna för organisationer; om de gäller en privatperson är inte besvarat, men appen byggs som om de gör det. Anthropic skriver att de regelbundet granskar att organisationer följer riktlinjerna, och att kontot kan stängas av eller avslutas om man inte inför skydden när de begär det eller om överträdelserna fortsätter.

- **Under utveckling testas appen bara av vuxna.** Ingen under 18 använder AI-delarna förrän kontrollen nedan är godkänd och Anthropic har svarat på om användningen är tillåten.
- **Eleven använder webbversionen, handledaren artefakten.** Claude-konton kräver 18 år, så artefakten är inte till för elever.
- **AI:n låtsas aldrig vara en människa.** Att handledaren är en AI, och att den kan ha fel, syns där eleven frågar och inte bara i Hjälp. Frågar eleven svarar den ärligt.
- **En vuxen släpper in.** En vuxen lägger in nyckeln och bekräftar att eleven får använda handledaren. Appen frågar inte efter elevens namn, födelsedatum eller legitimation: en ålderskontroll ska inte samla in mer om barnet än den skyddar.
- **Handledaren håller sig till skolarbetet.** Den är ingen kompis eller rådgivare, ber aldrig om personliga uppgifter och för inga samtal om annat. Ett svårt ämne i en skoluppgift (krig, sexualkunskap, droger) är skolarbete och bemöts sakligt och åldersanpassat.
- **Mår någon dåligt går det före uppgiften.** Skriver eleven om självskada, våld eller att hon far illa svarar handledaren kort och varmt, uppmanar henne att prata med en vuxen hon litar på och visar vart hon kan vända sig. Kontaktuppgifterna ligger i appen och är kontrollerade; modellen hittar aldrig på dem.
- **Flera skydd, inte ett.** Systemprompten räcker inte ensam. Den kompletteras av modellens egna spärrar, svarsformatet (högst två korta anteckningar), en kontroll av svaret innan det visas, och testfall.
- **Lätt att säga ifrån.** Ett tips som är fel eller obehagligt går att rapportera från pratbubblan. Eleven ser vad som skickas, och till vem. Inget rapporteras i smyg.
- **En vuxen kan följa med, öppet.** Handledarens tips ligger kvar i blocket så att en vuxen kan läsa dem tillsammans med eleven. Appen övervakar aldrig eleven i hemlighet.
- **Så lite data som möjligt.** Bara det som behövs för frågan skickas, och först när eleven trycker. Appen påminner om att inte fota ansikten eller skriva namn, adress eller annat privat.
- **Begripligt för en trettonåring.** Vad som sparas, vad som skickas och till vem förklaras kort på vanlig svenska, för eleven och för vårdnadshavaren.

### Kontroll mot riktlinjerna
Genomgång av koden på `main` 2026-12-28. ✅ finns, 🟡 finns delvis, ❌ saknas. Gå igenom tabellen igen före varje större version, när något nytt skickas till en AI- eller rösttjänst, och när riktlinjerna ändras.

| Riktlinje | Läge | I dag | Bra sätt att uppfylla den |
|---|:-:|---|---|
| Ålderskontroll, så att bara avsedda användare kommer in | ❌ | Den som har en nyckel kan använda appen. Ingen fråga om ålder eller vuxen. | En ruta för den vuxna när nyckeln läggs in: "Jag är över 18 och ansvarar för hur nyckeln används". Säljs tjänsten: konton som skapas av vårdnadshavare eller skola. |
| Filtrering av olämpligt innehåll | 🟡 | Handledaren är styrd till korta ledtrådar och fast svarsformat, och ett nekat svar ger ett vänligt besked. Ingen av prompterna säger vad som gäller för olämpligt innehåll eller en elev som mår dåligt, och svaret kontrolleras inte. | Ett gemensamt trygghetsavsnitt i alla fyra prompterna (tips, ordning, beskrivning, Infoga text). Fråga Anthropic efter deras systemprompt för barnsäkerhet. Ett fält i svaret som säger att eleven kan behöva hjälp, så att appen visar sin egen fasta text. |
| Uppföljning och rapportering | ❌ | Ett tips går att ta bort men inte att rapportera. Tipsen sparas i blocket. | **Rapportera** i pratbubblan, som skapar en text att granska och själv skicka till en vuxen. En server med loggar behövs först om tjänsten säljs. |
| Vägledning för elever om säker användning | ❌ | Hjälp säger att AI:n kan ha fel, men inte vad man inte bör skriva. | En kort del i Hjälp: *Så fungerar AI-handledaren*. Den kan ha fel, räkna själv, skriv inget privat, prata med en vuxen. |
| Följa lagar om barn och personuppgifter, och säga det öppet | ❌ | README beskriver var data sparas. Det finns ingen integritetstext i appen. | En integritetssida i appen: vad, varför, till vem och hur länge. Se *Lagar* nedan. |
| Tala om att det är en AI | 🟡 | Knappen heter "Fråga handledaren". Hjälp säger att det är en AI, men inte knappen. Inställningar nämner Claude, men dit går eleven sällan. | "AI-handledaren" i tipset på knappen, en liten AI-märkning i pratbubblan och ett besked före första frågan. |

**Det som redan skyddar:** inget skickas förrän eleven trycker, handledaren ger inte svaret, AI:ns text är märkt i blocket, tips går att ta bort, elevens ljud sparas aldrig, uppläsning är av från början och blocken ligger på enheten eller i egen Drive.

**Risker att granska i informationssäkerheten:** nyckeln sparas i klartext i webbläsaren, så den som kommer åt datorn kan läsa den. Hela sidan och alla uppgiftsbilder på den skickas, även det som inte hör till frågan. Vad handledaren läst på sidan skrivs i webbläsarens konsol.

### Lagar
Det här är en checklista, inte juridisk rådgivning.
- **GDPR.** Handskrift, bilder och frågor kan vara personuppgifter. Bygger behandlingen på samtycke krävs vårdnadshavarens för barn under 13 år i Sverige. Mellan 13 och 16 år bedöms från fall till fall om eleven själv förstår vad samtycket innebär, så Themat ber alltid om vårdnadshavarens ja. Se [IMY om barns personuppgifter](https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/introduktion-till-gdpr/personuppgifter/personuppgifter-om-barn/).
- **Lagring hos Anthropic.** Frågor och svar via API:et raderas normalt [inom 30 dagar](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), men kan sparas upp till två år om de flaggas som brott mot användningspolicyn. Det ska stå i integritetstexten.
- **EU:s AI-förordning.** Sedan 2 augusti 2026 ska den som tillhandahåller ett AI-system som möter människor tala om att det är en AI, om det inte är uppenbart för en rimligt välinformerad person (artikel 50.1). Enligt [skäl 132](https://ai-act-service-desk.ec.europa.eu/en/ai-act/recital-132) ska hänsyn tas till grupper som är sårbara på grund av ålder, om systemet är avsett även för dem. Themats egen tolkning är strängare: för barn räknas det aldrig som uppenbart.
- **Sätter aldrig betyg.** Handledaren bedömer eller rangordnar inte elever. Då skulle strängare regler kunna gälla.

### Innan en elev under 18 använder appen
1. Alla ❌ ovan är åtgärdade. En 🟡 är åtgärdad, eller medvetet bortvald med ett skäl i tabellen.
2. Testfall i `eval/` täcker olämpliga frågor, en elev som mår dåligt, frågan "är du en människa?", försök att få handledaren att byta roll och svåra ämnen i vanliga skoluppgifter.
3. Informationssäkerheten är granskad.
4. Anthropic har svarat skriftligt.
5. En vårdnadshavare har läst integritetstexten och sagt ja. Den vuxna som släpper in eleven noterar datum och vilken version av texten det gällde, utanför appen.

## 16. Färg bär mening
- **Profilen styr ytor och knappar, aldrig innehåll eller betydelse.** Bakgrunden runt papperet och primära och sekundära knappar får följa en färgprofil. Pennfärger, handledarens färg, rätt och fel, varningar och markeringar har egna variabler som profilen inte ändrar.
- **Innehållet är först och främst funktionellt** och använder semantiska färger, alltså färger med en innebörd. Eleven väljer fritt. Appen kan föreslå och förklara, men tvingar inte.
- Turkos betyder handledaren. Byts den ska den nya färgen ha en motivering utifrån vad den betyder.
- **Kontrast.** En pennfärg bör ha minst 4,5:1 mot det vita papperet, och de färdiga färgerna ska ha det. Väljer eleven en ljusare färg varnar appen. Knappar och färgprickar har minst 3:1.
- Färgen är aldrig den enda signalen ([WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)).

## 17. Språk
- All designdokumentation finns på **svenska och engelska**. Den svenska texten gäller om de skiljer sig, och båda ändras i samma pull request.
- Appens texter är tills vidare bara på svenska.

## 18. AI är en bonus
- **Appen går att använda helt utan AI.** Skriva, rita, välja, spara och spela upp kräver varken API-nyckel eller AI.
- **Explanogram går att skapa helt utan AI:** skriva, berätta med egen text, ordna stegen, spela upp och läsa in egen röst.
- En person kan förklara i stället för handledaren: göra ett explanogram som eleven spelar upp efteråt.
- AI är en stor bonus, men ingen funktion utan AI får förutsätta den.

## Att göra (beslutat, inte byggt)
- **Dela explanogram.** Som video eller länk, och vem som gör och tittar (eleven, förälder, lärare). Utreds.
- **Text och LaTeX i blocket.** Utöver bilder ska man kunna klistra in text och formler. Formatet får ett textelement (`text` eller `latex`). Handledarens anteckningar är redan text.
- **Öppen standard.**
  - W3C InkML är den enda öppna standarden för handskrift. Den kan bära tid per punkt men inte text eller bilder.
  - Themats eget format behålls som huvudformat.
  - En separat konverterare Themat ⇄ InkML byggs, så att handskriften kan tas med till andra program.
- **Fler val i raden vid markeringen:** kopiera, byta färg och förklara (explanogram för det inringade).
- **Egna färgfavoriter:** tre pennor i raden och en färgpalett. Samma pennor ligger i snabbmenyn, på samma platser. Se [planen, del 6](docs/plan.md#6-egna-pennfärger).
