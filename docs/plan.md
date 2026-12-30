# Plan för fortsatt arbete

[In English](plan.en.md)

**Det här är en plan.** Bara det som är märkt *Klart* är byggt. Varaktiga beslut står i [designprinciperna](../DESIGNPRINCIPER.md). Läget gäller 30 december 2026.

| Del | Klart när | Läge |
|---|---|---|
| 1. Samma röst i alla miljöer | Ett explanogram låter likadant i Claude-appen på iPad, i artefakten på dator och i webbappen | Byggt (PR 16 och 18), inte provat med en riktig Google-nyckel |
| 2. Arkitekturbeskrivning | `docs/arkitektur.md` beskriver alla fem versionerna och webbtjänsten | Inte påbörjad |
| 3. Dra mellan sidor | Skrift och bilder går att dra till en annan sida | Klart (PR 21) |
| 4. Klipp ut, kopiera, klistra in | Fungerar med och utan tangentbord, utan fler ikoner | Inte byggt |
| 5. Färgtema och semantiska färger | Färgerna ligger som variabler, och kontrasten kontrolleras i ett test | Inte byggt |
| 6. Egna pennfärger | Eleven väljer själv tre pennor och får en varning för färger som är för ljusa | Valt, inte byggt |
| 7. Helt utan AI | Ingen som saknar AI möter knappar som bara ger ett fel | Grunden fungerar, AI-knapparna syns ändå |
| 8. Handledning på distans | Två personer kan prata vid samma block, och det blir ett explanogram | Undersöks, inget beslutat |

## 1. Samma röst i alla miljöer

Ljudet skapas en gång, granskas av en vuxen och sparas med explanogrammet. Alla miljöer spelar samma ljudfil. Claudes röst finns på dator men inte i Claude-appen på iPad, och går inte att spara som fil.

- MP3, mono. En AI-röst har 32 kbit/s, 245 kB per minut. En egen inspelning har 56 kbit/s, ungefär 0,4 MB per minut.
- En ljudfil per explanogram, bredvid blocket. Längre ljud än ungefär 2,7 minuter (1,5 minuter för en egen inspelning) delas i flera filer, på grund av gränsen för Drive-kopplingen.
- Ljudet hämtas vid Spela upp och sparas på enheten där det går.
- Ändras en fras görs bara den frasens ljud om. Tills dess läser enhetens röst hela explanogrammet.
- Fraserna sparas som text i explanogrammet, så att ljudet kan göras om med en annan röst.

**Inte bestämt:** vilken röst (Google Kore, Google WaveNet, Azure eller en egen inspelad). Förslaget är att fortsätta med Kore. Google behöver svara på om färdigt ljud får spelas för elever under 18.

**Tips från handledaren** (pratbubblorna efter *Fråga*) skapas i stunden och har inget färdigt ljud. Förslag: enhetens röst läser dem i alla miljöer, även på dator, och Claudes röst går att välja i Inställningar.

## 2. Arkitekturbeskrivning

`docs/arkitektur.md` skrivs på svenska och engelska, med samma upplägg som [HFA-DS arkitektur](https://github.com/larswpettersson/hfa-ds/blob/main/docs/arkitektur.md): krav först, sedan valen, med komponent- och sekvensdiagram. Avsnitt: grundtanke, versionerna, komponenter, flöden, datamodell, webbtjänsten, drift i Kubernetes, säkerhet och beslutslogg.

Fyra frågor behöver ett beslut innan webbtjänsten byggs vidare:

- **Inloggning.** Alla är samma testanvändare i dag. Tjänsten får inte ligga öppet förrän det är löst.
- **Samtidiga ändringar.** Skriver man i två flikar vinner den som sparar sist.
- **Bilder.** De ligger i blocket. Flytt till S3 är förberedd men inte byggd.
- **Databasändringar.** Riktiga migreringar saknas.

## 3. Dra mellan sidor

Klart. Beteendet står i [designprinciperna, princip 13](../DESIGNPRINCIPER.md).

## 4. Klipp ut, kopiera och klistra in

Noll nya ikoner i raden. **Duplicera** blir en meny med Klipp ut, Kopiera och Duplicera. **Klistra in** visas där man tryckt, när det finns något att klistra in.

![Menyn, knappen Klistra in och en uträkning som dras till nästa sida](bilder/klipp-ut-och-klistra-in.png)

- Klistra in finns också alltid under Mer (⋯), nedtonad när inget är kopierat.
- Ctrl+X, Ctrl+C och Ctrl+V fungerar med tangentbord.
- Det inklistrade är valt direkt.
- Det kopierade finns kvar när man byter block, men inte när sidan laddas om.
- Handledarens tips kopieras inte.
- Snabbmenyn ändras inte. Alla åtta platser är upptagna.

## 5. Färgtema och semantiska färger

Themat får profilen i [HFA-DS designprinciper, avsnitt 3.4](https://github.com/larswpettersson/hfa-ds/blob/main/docs/designprinciper.md), med värden ur [brand-tokens.json](https://github.com/larswpettersson/larswpettersson.se/blob/main/brand-tokens.json). Profilen styr bara ytor och knappar ([princip 16](../DESIGNPRINCIPER.md)).

| Används till | I dag | Profilens färg |
|---|---|---|
| Bakgrund runt papperet | `#E7E5E4` | `#F4F3FA` |
| Verktygsrad, menyer och dialoger | `#FAFAF9`, `#FFFFFF` | `#FDFDFF` |
| Primära knappar och valt verktyg | `#0F766E` | `#5958A8` (Iris) |
| Länkar och fokus | flera blå | `#4F4E8E` (Skymning) |
| Gränssnittets text | `#1F2937` | `#1B1A33` |
| Gränssnittets linjer | `#D6D3D1` | `#8987AE` |

- Papperet, rutnätet och pennorna ändras inte.
- Handledaren förblir turkos och får en egen variabel, skild från knappfärgen som i dag har samma värde.
- Mörkt tema ingår inte.

### Så guidar appen till semantiska färger

Beslutat: ingen innebörd visas för varje färg, och färgvalet gör inga AI-anrop. Eleven väljer alltid själv. Förslaget är att appen guidar genom de färdiga färgerna och genom varningen för för ljusa färger.

## 6. Egna pennfärger

Tre pennor i raden, och samma pennor på samma platser i snabbmenyn. Eleven väljer färg och tjocklek för var och en. Svart, blått och rött är förval.

### Så byter man

1. Tryck på den penna du vill ändra.
2. Tryck på **färgpaletten**, direkt efter pennorna.
3. Välj färg och tjocklek. Pennan och platsen i snabbmenyn ändras direkt.

Är sudden eller lassot valt öppnar paletten den senast använda pennan. Rutan har sex färdiga färger, fyra platser för egna färger och **Återställ**. Valet sparas på enheten, och det som redan är skrivet behåller sin färg.

En egen färg väljs helt fritt i en färgväljare. **RGB**- och **HSV**-värden ligger bakom **Värden**, så att de inte stör den som bara vill byta färg. Appen ändrar aldrig färgen själv: är den ljus visas en varning, och eleven väljer.

![Tre pennor och en palettknapp i verktygsraden, och rutan som paletten öppnar](bilder/fargpalett.png)

### Färger och kontrast

![Sex färdiga färger med kontrast mot vitt, och varningen för en för ljus färg](bilder/pennfarger.png)

- De färdiga är svart, blå, röd, grön, orange och lila. Alla har minst 5,0:1 mot vitt. Colin Ware sätter rött, grönt, gult, blått, svart och vitt först för färgkodning ([Information Visualization, kapitel 4](https://courses.grainger.illinois.edu/cs519/fa2017/InfoVisPerceptionForDesign-Chapter4.pdf)). Vitt syns inte på papperet och gult är för ljust.
- En egen färg under 4,5:1 ger en varning med **Använd ändå** och **Gör mörkare**.
- Turkos går inte att välja, inte heller en färg nära den.
- Varje färg har ett namn för skärmläsare och snabbmenyns kvitto.

### Fundering: överstrykningspenna

Inte beslutat, och kanske överkurs. Den blir i så fall ett eget verktyg längre fram. Med ett **alfavärde** (genomskinlighet) kan en färg bli en överstrykningspenna.

- Den behöver en mycket bred spets, ungefär lika hög som en textrad.
- Den ska ligga under skriften, så att svart förblir svart.
- Kontrasten bedöms mellan skriften och den blandade färgen under, inte mellan överstrykningen och papperet. På gult med 40 % har svart 11:1, blått 5,2:1 och rött 5,0:1, men grönt bara 3,9:1.
- Filformat, sudd, lasso, uppspelning och utskrift behöver provas med genomskinliga drag.

### Plats i raden

De tre pennorna, sudd, lasso, ångra och gör om ska alltid ligga i raden. Förslaget är att paletten hör till den fasta gruppen, direkt efter pennorna. Ordningen i övrigt ska vara så beständig som möjligt.

Raden får en knapp mer. Den ryms på en rad på iPad ned till 768 punkters bredd. På 744 punkter saknas 4 punkter. Får knapparna inte plats flyttar de i dag till en del överst under Mer, med ångra och gör om sist (PR 23). På en smal telefon måste de också få flytta, eller så behöver raden göra plats på annat sätt.

**Förslag:** blocknamnet i raden visar högst åtta bokstäver och tre punkter. Listan som öppnas visar rubriken och datumet, grupperat efter ämne (PR 25).

### Koden

Färgerna finns i `src/penColors.ts`. Snabbmenyn letar i dag upp pennorna på namnet och ska i stället gå på plats. Ett test räknar kontrasten. Artefakten behöver provas, eftersom valet där kanske bara gäller tills sidan laddas om.

## 7. Helt utan AI

[Princip 18](../DESIGNPRINCIPER.md). Provat på `main` 30 december 2026 i webbappen utan API-nyckel och med allt utanför appen blockerat: att skriva, öppna uppspelningen, berätta med egen text och lyssna fungerar. Egen röst läses in på sidan `rost.html` (inte med i det provet).

Kvar att lösa:

- **AI-knapparna syns ändå:** Fråga handledaren, ? vid lassot, Föreslå ordning, Förslag och Nytt förslag. Utan nyckel ber de om en. Förslag: en inställning **Använd AI** som döljer dem.
- **Att dela ett explanogram** går genom att spara blocket som fil och öppna det. Enklare delning är inte byggd.
- **Diktering** använder webbläsarens taligenkänning (Google eller Apple). Att skriva går alltid.

## 8. Handledning på distans

**Undersöks. Inget är beslutat eller byggt.** Gäller främst webbtjänsten.

### Idén

1. Två personer pratar och ser samma block. Båda kan peka och rita.
2. Det som sägs blir text, med vem som sade det och när.
3. Texten paras ihop med det som ritades samtidigt. Strecken har redan tider.
4. Appen föreslår steg, och de två putsar explanogrammet.

### Krav att utgå från

- Ingen video, ingen kamera och ingen skärmdelning.
- Det ska fungera i en skola där Google Meet och liknande är spärrat.
- Elevens ljud sparas aldrig ([princip 10](../DESIGNPRINCIPER.md)). Båda vet när samtalet blir text och har sagt ja.
- Bara en namngiven vuxen som är godkänd får se blocket. Aldrig en öppen länk. Det syns vem som kan se det, och delningen går att avsluta när som helst.
- Den vuxnas skrift märks och räknas aldrig som elevens. Elevens skrift ändras inte.
- Det går att använda utan AI ([princip 18](../DESIGNPRINCIPER.md)): stegen kan skapas efter tid och pauser.
- En knapp, **Dela**, snarare än flera val ([princip 8](../DESIGNPRINCIPER.md)).

### Vägar att undersöka

| Väg | För | Emot |
|---|---|---|
| Delat block, rösten bredvid (telefon eller samma rum) | Minst känsligt, och kräver ingen mötestjänst | Ingen automatisk text. Stegen skrivs eller berättas efteråt |
| Delat block och röstsamtal i Themat, på egen server | Inget ljud till Google, och det är känt vem som talar. Färdiga delar finns, till exempel [LiveKit](https://docs.livekit.io/) för samtal och [KB-Whisper](https://huggingface.co/KBLab/kb-whisper-large) för svensk text | Mest att bygga och sköta. Skolans nät kan spärra även detta |
| Google Meet med transkription | Färdigt. [Svenska finns](https://support.google.com/meet/answer/12849897?hl=en), med [talare och tider för varje replik](https://developers.google.com/workspace/meet/api/reference/rest/v2/conferenceRecords.transcripts.entries?hl=en) | Ofta spärrat i skolan. Google behandlar rösterna. Kräver ett betalt konto, och transkriptionen går inte att använda på iPhone eller iPad |
| I efterhand: eleven delar, den vuxna svarar med ett explanogram | Enklast, och inget samtal behövs | Ingen dialog |

Redan i dag går det att spara ett block som fil och skicka den.

### Lutar åt, men inte beslutat

- Ett **delat block** är bättre än skärmdelning: båda kan rita, och strecken behåller tid och person.
- Blocket och samtalet hålls isär, så att samtalstjänsten går att byta ut.
- Appen läser in en text med tider och talare, varifrån den än kommer.

### Att ta reda på

- Vad skolan tillåter: vilka adresser, mikrofon i webbläsaren och röstsamtal.
- Om svensk text blir bra nog på egen server, med en elevs röst och matteord, och vad det kostar.
- Tjänsternas villkor för elever under 18, och vad som gäller enligt GDPR. Inte kontrollerat än.
- Hur "den där" blir begripligt. Troligen behöver appen minnas var man pekade.
- Hur ett långt samtal blir ett kort explanogram.
- Vem som godkänner den vuxna: en vårdnadshavare, skolan eller eleven själv.

Ett delat block kräver dessutom inloggning och regler för samtidiga ändringar (del 2).

**Möjligt första prov, utan att bygga något:** två vuxna provar Meet med kameran av och transkription på. Det visar om text med tider räcker för att göra steg. Provet är till för att lära, inte ett val av Meet.

## Inte bestämt

- Appens namn. Themat används tills vidare.
- Vilken röst som ska läsa explanogrammen.
- Om enhetens röst ska läsa tipsen även på dator.
