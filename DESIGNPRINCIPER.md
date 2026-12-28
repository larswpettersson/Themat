# Designprinciper för Themat

Themat är ett handskrivet anteckningsblock för en högstadieelev, med en handledare som ställer frågor i marginalen. Principerna gäller alla versioner: webbappen, versionen utan Google, offlinefilen och artefakten i Claude. Vid tveksamhet: välj det som känns mest som papper och penna.

## 1. Som papper och penna
- Naturlig känsla, ingen teknik i onödan.
- Inga nummer, id:n eller statusrutor på sidan.
- Handledaren pekar med en handritad ring, understrykning eller pil, inte med nummer eller hänvisningar. Numrerade anteckningar provades i tanken men blev för komplext.
- Ett tips som tas bort försvinner bara. Inget behöver numreras om.

## 2. Pennan skriver alltid
- Inget får kapa ett streck: varken menyer, systemets gester (Scribble, kopieringsmeny, textmarkering), zoom eller snabbmenyn. Avbryter systemet ändå ett streck sparas det som hann skrivas.
- Ett stilla finger öppnar snabbmenyn, med alla verktyg (suddet väntar tills fingret rör sig). En penna som står still mitt i skrivandet gör det inte.
- När en penna har använts ritar fingrar inte längre (handflatsskydd). Fingret scrollar (och zoomar med dubbeltryck och dra), och pennan skriver.

## 3. Lugn verktygsrad
- På en vanlig Chromebook i liggande läge (**1366×768**) ryms alla ikoner på **en rad**, även när något är utfällt.
- Ikoner dyker inte upp och försvinner beroende på läge. Samma knappar syns med alla verktyg.
- Val öppnas i små menyer **över** sidan. De knuffar aldrig något i raden.
- Det som är valt syns alltid på knappen: färgen som en prick, tjockleken som ett streck, zoomen som procent. Verktyg som ligger under Mer gör Mer-knappen markerad när de är valda.
- Fält som byter text (till exempel sparstatus) har fast bredd.

## 4. Få ikoner, och alla förklarade
- Bara det som behövs för enkla anteckningar syns. Det som används sällan ligger under **Mer (⋯)**.
- Varje ikon har ett tips vid hovring med mus eller penna, men inget tips vid beröring, och finns med i **Hjälp (?)**.
- Namn, ikoner och hjälptexter har en enda källa (`src/components/toolHelp.ts`), så att knappar, tips och Hjälp alltid stämmer.

## 5. Följ ritappars vanor
- Verktyg (penna, sudd, lasso) är skilda från egenskaper (färg, tjocklek). Att byta färg byter inte verktyg.
- Ingen nypzoom med två fingrar: den krockade med pennan och linjalen och fungerade dåligt på iPad. Zooma med lassot (Zooma), med dubbeltryck och dra med ett finger (som i kartappar), eller med Ctrl + hjul. Det finns alltid ett tryck tillbaka till 100 %, både i verktygsraden och i snabbmenyn.
- Det som går att skala visar det: en ny bild är markerad med handtag i hörnen, och ett tryck med lassot tar fram dem igen. Penna och finger gör samma sak.
- Ctrl+Z / Ctrl+Y, Delete och Esc gör det man väntar sig.

## 6. Snabbmenyn går att lära sig med handen
- Snabbmenyn har **högst 8 platser**, placerade **symmetriskt** som väderstreck. Det gör att handen lär sig var valen finns (proprioception, muskelminne) och kan välja med en gest utan att titta. Efteråt visas valet kort där menyn var, så att man ser vad gesten valde. Forskning om cirkelmenyer (marking menus) visar att 8 riktningar är gränsen för säkra val.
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
- Elevens skrift, uppgiften och handledarens anteckningar hålls isär (`meta.author`), så att handledaren aldrig tar sina egna tips för elevens lösning.
- **Text som AI:n skriver i handstil** är något annat än handledarens tips. Eleven skriver själv, så funktionen finns inte i lassot. Den heter **Infoga text** och finns i explanogrammet när det är pausat, bara i artefakten. Texten hamnar alltid där man pausade, och svaret avbryter aldrig den som har gått vidare. Den räknas aldrig som elevens arbete.
- Text som AI:n skrivit är märkt i blocket (`meta.author: "ai"`), så att handledaren aldrig räknar den som elevens arbete, även om den ser ut som hennes skrift.
- Texten byggs av elevens egna bokstäver. Bara tecken som saknas ritas av modellen. Saknas ett tecken helt skrivs ingenting: en text med luckor är värre än ingen.
- Anteckningarna kan dämpas eller tas bort.
- Ett tips hör till ett objekt, inte till en plats på papperet: flyttas objektet följer länken med.
- Handledarens markeringar ritas in och texten visas i en pratbubbla. Högtalarknappen läser upp den; av sig självt läses inget upp om man inte slår på det.
- Bubblan går att flytta undan med fingret. Det den beskriver ligger kvar, och en linje går dit.

## 8. Enkelt före fler val
- Allt går att ångra. Det som raderas går att hämta tillbaka (Drive-papperskorgen i artefakten).
- Blocken sparas på ett ställe per version, automatiskt. Eleven ska inte behöva tänka på att spara.

## 9. Hennes hårdvara
- Chromebook med penna (surfplatteläge och liggande), iPad med Apple Pencil, och mus och styrplatta.
- Allt ska gå med penna och fingrar, och allt ska gå med mus och tangentbord.

## 10. Integritet
- API-nyckeln stannar i webbläsaren. Via nyckeln används bara Haiku; den kraftigare modellen används bara i artefakten, på elevens eget Claude-konto.
- Versionen utan Google och offlinefilen kontaktar aldrig Google.
- Inget skickas till handledaren förrän eleven trycker Fråga eller ber om ett förslag.
- Röstfrågan använder webbläsarens taligenkänning, som skickar ljudet till Google (Chrome) eller Apple (iPad). Den finns därför inte i versionen utan Google.
- **Ljud sparas aldrig**, bara texten. Rutans mikrofon skickar ljudet till webbläsarens taligenkänning (Google eller Apple) och i artefakten i första hand till Claudes diktering. I Claude-appen på iPad och iPhone, i versionen utan Google och i offlinefilen har rutan ingen egen mikrofon, bara tangentbordets.
- **Rösten läser tecken som ord** ("är lika med", "i kvadrat", "ger"), oavsett ämne. Texten på skärmen ändras aldrig, och vid tvekan läses tecknet som det står.
- Uppläsningen av handledartips använder webbläsarens talsyntes. En nätverksröst (till exempel "Google svenska" i Chrome) skickar texten till röstens tjänst, därför använder versionen utan Google bara röster som finns på enheten; finns ingen sådan läses inget upp. I webbappen och artefakten kan alltså texten skickas till Google eller Apple, beroende på vald röst; artefakten använder i första hand Claudes röst Buttery där den finns på svenska, även för tipsen. Automatisk uppläsning är av från början och slås på i ⚙. Texten finns alltid kvar i pratbubblan.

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
- Det finns ett enda lasso. Det är det enda sättet att peka ut en del av sidan. **Lassot väljer och anpassar, det skapar aldrig något.**
- Skrift ringas in. Förklaringsrutor och bilder väljs med ett tryck, så att de inte följer med av misstag.
- **Markeringen visar precis det som är valt:** formen man ritade är kvar, och de valda dragen får en svag blå kant. En nästan rak ram eller ellips rättas till, men aldrig så att annan skrift väljs. En handpekare visar vad som går att ta i.
- När något är inringat kommer en rad under det med det man kan göra: **?** (fråga), **Skriv en fråga eller beskrivning** (tangentbord eller handskrift), **Säg en fråga**, **Zooma**, **Välj alla** och **Radera**. Efteråt är pennan tillbaka.
- Raden ligger alltid helt inne på skärmen, även när det inringade når kanten.

- Fler inringningar **läggs till**. Ett tryck bredvid släpper allt. **Välj alla** tar hela sidan.
- Det finns **ett** textfält. Under det väljer man vad texten är: **Fråga** eller **Lägg till beskrivning**. Egen text sparas ord för ord; är fältet tomt föreslår handledaren en.
- Det som görs gäller **exakt det markerade**, även när det ligger på flera ställen.

## 14. En vy
- Allt sker på sidan. Ett läge, som uppspelningen, lägger till en rad eller en panel men byter aldrig ut sidan.
- Då fungerar pennan, suddet, lassot, zoomen och snabbmenyn likadant överallt, och handen behöver inte lära om.
- Att börja skriva räcker för att pausa uppspelningen; inget läge måste stängas först.

## Att göra (beslutat, inte byggt)
- **Dela explanogram.** Som video eller länk, och vem som gör och tittar (eleven, förälder, lärare). Utreds.
- **Text och LaTeX i blocket.** Utöver bilder ska man kunna klistra in text och formler. Formatet får ett textelement (`text` eller `latex`). Handledarens anteckningar är redan text.
- **Öppen standard.**
  - W3C InkML är den enda öppna standarden för handskrift. Den kan bära tid per punkt men inte text eller bilder.
  - Themats eget format behålls som huvudformat.
  - En separat konverterare Themat ⇄ InkML byggs, så att handskriften kan tas med till andra program.
- **Fler val i raden vid markeringen:** kopiera, byta färg och förklara (explanogram för det inringade).
- **Egna färgfavoriter:** de tre pennplatserna i snabbmenyn och färgmenyn blir favoriter som eleven väljer själv, med en färgväljare (RGB/HSV). Platserna ligger kvar.
