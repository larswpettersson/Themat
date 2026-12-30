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
| 8. Dela block och handledning på distans | Inte bestämt, se frågorna | Fundering |

## 1. Samma röst i alla miljöer

Ljudet skapas en gång, granskas av en vuxen och sparas med explanogrammet. Alla miljöer spelar samma ljudfil. Claudes röst finns på dator men inte i Claude-appen på iPad, och går inte att spara som fil.

- MP3, mono, 32 kbit/s: 245 kB per minut.
- En ljudfil per explanogram, bredvid blocket. Längre ljud än ungefär 2,7 minuter delas i två filer, på grund av gränsen för Drive-kopplingen.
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

Raden får en knapp mer. Den ryms på en rad på iPad ned till 768 punkters bredd. På 744 punkter saknas 4 punkter. På telefon behöver något mer flytta till Mer.

**Förslag:** blocknamnet i raden visar högst åtta bokstäver och tre punkter. Listan som öppnas visar hela namnet.

### Koden

Färgerna finns i `src/penColors.ts`. Snabbmenyn letar i dag upp pennorna på namnet och ska i stället gå på plats. Ett test räknar kontrasten. Artefakten behöver provas, eftersom valet där kanske bara gäller tills sidan laddas om.

## 7. Helt utan AI

[Princip 18](../DESIGNPRINCIPER.md). Provat på `main` 30 december 2026 i webbappen utan API-nyckel och med allt utanför appen blockerat: att skriva, öppna uppspelningen, berätta med egen text och lyssna fungerar. Egen röst läses in på sidan `rost.html` (inte med i det provet).

Kvar att lösa:

- **AI-knapparna syns ändå:** Fråga handledaren, ? vid lassot, Föreslå ordning, Förslag och Nytt förslag. Utan nyckel ber de om en. Förslag: en inställning **Använd AI** som döljer dem.
- **Att dela ett explanogram** går genom att spara blocket som fil och öppna det. Enklare delning är inte byggd.
- **Diktering** använder webbläsarens taligenkänning (Google eller Apple). Att skriva går alltid.

## 8. Dela block och handledning på distans

Inte beslutat och inte byggt. Gäller främst webbtjänsten. Eleven är under 18, så vem som får se ett block är den viktigaste frågan.

| Fråga | Förslag att utgå från |
|---|---|
| Vem får se ett block? | Bara eleven, tills eleven delar ett block med en namngiven vuxen som en vårdnadshavare eller skola har godkänt. Aldrig en öppen länk. |
| Vad får mottagaren göra? | Läsa och svara med ett explanogram. Elevens skrift ändras inte. |
| Hur avslutas en delning? | Eleven eller den vuxna tar bort den när som helst, och det syns vem som kan se blocket. |
| Hur går handledning på distans till? | I efterhand: eleven delar, handledaren förklarar i ett explanogram, eleven spelar upp. Ingen videolänk eller samtidig redigering. |
| Vad krävs först? | Inloggning och regler för samtidiga ändringar (del 2). |

Det ska fungera helt utan AI ([princip 18](../DESIGNPRINCIPER.md)) och vara en knapp, **Dela**, snarare än flera val ([princip 8](../DESIGNPRINCIPER.md)). Redan i dag går det att spara ett block som fil och skicka den.

## Inte bestämt

- Appens namn. Themat används tills vidare.
- Vilken röst som ska läsa explanogrammen.
- Om enhetens röst ska läsa tipsen även på dator.
