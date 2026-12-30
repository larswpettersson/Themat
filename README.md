# Themat

[In English](README.en.md).

Ett handskrivet anteckningsblock där AI:n ställer frågor i marginalen i stället för att ge svaren.

Eleven skriver för hand på rutade A4-sidor (7 mm, svagt blått). När hon trycker **Fråga** (den uppräckta handen) tittar Claude på sidan och ritar en kort ledtråd eller motfråga i turkos handstil i en pratbubbla bredvid hennes uträkning, ibland med en animerad ring eller pil. Högtalarknappen i bubblan läser upp tipset. Handledaren ger aldrig svaret.

## Kom igång

```bash
npm install
npm run dev        # öppna http://localhost:5173
```

Öppna ⚙ **Inställningar** och klistra in en API-nyckel från [Anthropic Console](https://console.anthropic.com). Sätt en **månadsgräns för kostnaden** där. Nyckeln sparas bara i webbläsaren och skickas direkt till Anthropic, så appen behöver ingen server. Det är rimligt för en app som bara används i familjen, men publicera den inte öppet med nyckeln inlagd.

### Publicering (GitHub Pages)

Appen publiceras automatiskt på **https://larswpettersson.github.io/Themat/** vid varje push till `main` (se `.github/workflows/deploy.yml`). En gång måste Pages slås på i repot: **Settings → Pages → Source: GitHub Actions**.

Det är ingen fara att appen ligger öppet. Nyckeln finns inte i koden utan läggs in under ⚙ på varje dator och sparas bara där. Använd gärna en separat nyckel med låg månadsgräns för en skol-Chromebook.

Saker att kontrollera på en skol-Chromebook:
- Skolans webbfilter kan blockera `github.io` eller `api.anthropic.com`.
- Anteckningarna sparas i webbläsarprofilen och försvinner om profilen rensas. Spara blocken med **Spara som fil** (gärna i Google Drive) så att de går att öppna igen.

## Så används den

Verktygsraden är en rad (se [DESIGNPRINCIPER.md](DESIGNPRINCIPER.md)). Först kommer det som alltid ligger still: blocket, de tre pennorna, paletten, sudd, lasso, ångra och gör om. Efter avdelaren kommer resten så långt det får plats. Det som inte får plats ligger överst under **Mer (⋯)**, och väljer man något där byter det plats med den knapp som använts längst sedan. Musen eller pennan som vilar över en knapp visar ett tips, och **Hjälp (?)** visar korta explanogram om hur man gör (raka figurer, lassot, snabbmenyn, zoomen och explanogram) och förklarar alla knappar.

| Verktyg | Vad det gör |
|---|---|
| Snabbmeny (◎) | Håll fingret på knappen: snabbmenyn med 8 val syns där pennan är eller senast var, tills du släpper. |
| Penna (tre) | Skriver med pennans färg och tjocklek. Ett tryck väljer pennan, ett till öppnar färg och tjocklek. Tryckkänslig med penna. När en penna har använts ritar fingrar inte längre, som skydd mot handflatan. |
| Raka figurer | Rita ett streck, en fyrkant eller en ring och **håll kvar pennan en halv sekund** innan du lyfter. Då blir det en rak linje, rektangel (eller kvadrat) eller ellips (eller cirkel), och det syns innan du lyfter. Nästan vågrätt eller lodrätt blir det helt. Ritar du vidare i stället för att lyfta är strecket kvar som du ritade det. Former under en centimeter och sådant som inte liknar en figur rättas aldrig. **Ångra** ger tillbaka det handritade. **Ändra efteråt:** tryck på figuren med lassot. Linjen har ett handtag i varje ände och hakar i vågrätt, lodrätt och 45°. Rektangeln ändras i hörnen. Cirkeln ändrar radien i hörnen, och drar du i en sida blir den en ellips. Det vita handtaget vrider rektanglar och ellipser. Bara en ensam vald figur har handtag, aldrig vanlig skrift. |
| Färg och tjocklek (paletten) | Ändrar den valda pennan, eller den senast valda, utan att byta verktyg. Sex färdiga färger, fyra platser för egna (med RGB och HSV under **Värden**), tunn, mellan och tjock, och **Återställ**. En ljus egen färg ger en varning. Turkos är handledarens och går inte att välja. Valet sparas på enheten. På de smalaste telefonerna ryms inte knappen: tryck på den valda pennan. |
| Zoom (100 %) | Visar zoomen. Zooma med lassot (Zooma → Anpassa till området, 150, 200 eller 300 %), med dubbeltryck och dra med ett finger (nedåt in, uppåt ut), eller Ctrl + hjul, upp till 400 %. Ett finger scrollar då även i sidled. Tryck på procenten för att gå tillbaka till 100 %. Det finns ingen nypzoom med två fingrar. |
| Sudd | Tar bort hela penndrag och handledarens anteckningar när man suddar över texten. Påverkar aldrig uppgifter. Ångra tar tillbaka. |
| Markera (under Mer) | Flytta och ändra storlek på uppgiftsbilder. Klicka på ett tips för att dämpa det. |
| Lasso | Väljer och anpassar det som finns på sidan, skapar inget nytt. **Ring in skrift**, eller **tryck på ett streck, en förklaringsruta eller en bild** med mus, penna eller finger. Ett tryck på ett streck tar bara det strecket, så att texten bredvid inte följer med, och det räcker att trycka nära. Tryck på ett valt streck för att ta bort det ur markeringen. Inringningen tar bara skriften, även om den ligger ovanpå en ruta. Formen du ritade är kvar (en nästan rak ram eller ellips rättas till), och de valda dragen får en svag blå kant. Under kommer en rad: **?** (fråga handledaren), **Skriv en fråga eller beskrivning** (sedan **Fråga** eller **Lägg till beskrivning**, som läses upp i ▶), **Säg en fråga** (inte i versionen utan Google), **Zooma**, **Välj alla** (eller Ctrl+A), **Klipp ut och kopiera** (med Klipp ut, Kopiera och Duplicera) och **Radera** (eller Delete). Ringa in eller tryck på mer, så läggs det till; tryck bredvid för att släppa allt. Dra i det valda för att flytta det, även till en annan sida: sidan som tar emot får en ram, vid skärmens över- och underkant scrollar det, och nedanför sista sidan skapas en ny. Det som släpps hamnar alltid helt innanför kanten på en sida. Esc avbryter draget. Efter en fråga eller beskrivning är pennan tillbaka, men efter Radera och Klipp ut är lassot kvar. Esc lämnar lassot. |
| Berätta | I uppspelningsraden. Explanogrammet gås igenom **en del i taget**, samma delar som stegen i Ordningen. Delen ritas, blir gul och väntar, och texten i rutan hör till den. Skriv, eller tala in: i webbappen och i webbläsare med rutans mikrofon, i Claude-appen på iPad och iPhone med **mikrofonen på tangentbordet**. **Förslag** låter AI:n skriva en text som du kan ändra. **Nästa** och **Förra** byter del, och **Klar och lyssna** sparar och spelar upp allt med röst och undertext. Är något markerat gäller det bara de delarna, och är ett steg valt i Ordningen börjar du där. Ritar du under tiden blir det en ny del; på en tom sida ritar och berättar du samtidigt. Bara texten sparas, aldrig ljudet. Högtalaren stänger av rösten. Mattetecken och andra symboler (=, ², √, →, °C, H₂O, t.ex.) läses som svenska ord; texten på skärmen ändras inte. |
| Klipp ut, kopiera, klistra in | Knappen **Klipp ut och kopiera** vid lassot öppnar **Klipp ut** (Ctrl+X), **Kopiera** (Ctrl+C) och **Duplicera** (Ctrl+D). Klistra in genom att trycka med lassot på en tom plats, på valfri sida, och sedan på **Klistra in**. Det går också under **Mer (⋯)** eller med Ctrl+V, och då hamnar det där originalet låg om platsen syns, annars mitt i det som syns. Det inklistrade är valt direkt. Det kopierade finns kvar när man byter block, men inte när sidan laddas om. Handledarens tips kopieras inte. Stegbeskrivningar i explanogrammet följer inte med (det gör de när man drar till en annan sida). |
| Duplicera | Kopierar den valda skriften och de valda bilderna. Kopian ligger bredvid och är vald, så att den går att dra dit den ska. Handledarens tips kopieras inte. Ett tryck på Ångra tar bort hela kopian. I ▶ spelas den upp sist, eller där man pausade. |
| Lägg till beskrivning | Under **Skriv en fråga eller beskrivning** i raden vid det markerade: din text sparas ord för ord och läses upp när det markerade ritas i ▶. Lämnar du fältet tomt skriver AI:n ett förslag (inga lösningar i webbappen). Skriver du en egen medan AI:n tänker är det din som gäller. Den går att ändra i Ordningen. Är steget borttaget ur uppspelningen läses beskrivningen när steget visas igen. |
| Ångra / Gör om | Ctrl+Z och Ctrl+Shift+Z (eller Ctrl+Y). |
| Linjal | Lägger fram en linjal (cm och mm) som går ut till sidans kanter. Flytta den med ett finger, rotera med två (eller med vredet/mushjulet); den fastnar vid 0°, 45° och 90°. Börja ett drag nära kanten så blir strecket rakt längs den. Strecken är vanliga drag (Ångra och Sudd fungerar). |
| Snabbmeny | **Håll fingret på knappen Snabbmeny** (efter avdelaren eller under Mer): menyn syns direkt där pennspetsen är, hovrar eller senast var, och försvinner när fingret släpps. Välj med pennan medan fingret håller. Ett kort tryck (eller musklick) låter menyn stå kvar. Långt tryck med pennan (Chromebook), ett finger som hålls still (iPad) eller högerklick öppnar också en meny som står kvar. Det är en cirkelmeny med 8 fasta platser som väderstreck: de tre pennorna med dina färger (den första upp, den tredje snett upp till höger och den andra snett upp till vänster), **Ångra** till vänster, **Gör om** till höger, **Sudd** nedåt, **Lasso** snett ned till vänster och **Zoom 100 %** snett ned till höger. Pennorna väljer samma penna som i raden. Dra mot ett val och lyft pennan, eller tryck på valet. Det går lika bra på den grå ytan runt papperet. Det du valde visas en kort stund vid skärmens kant, så att platsen är fri för nästa svajp. |
| Bläddra (under Mer) | Scrolla med fingret. Mushjul och styrplatta fungerar alltid. När en penna (stylus) har använts scrollar fingret även i pennläget, medan pennan skriver. |
| Infoga uppgift / Ctrl+V / dra in | Lägger in en bild på uppgiften. Du beskär den först. Den nya bilden är markerad: dra i hörnen för att ändra storlek, eller välj pennan och skriv rakt på den (då är den låst). Senare: välj lassot och tryck på bilden, med pennan eller fingret. Ska skriften på bilden skalas med ringar du in den först och trycker sedan på bilden. |
| Infoga uppgift → Ta foto | Öppnar kameran i appen. *Byt kamera* växlar mellan fram- och bakkamera. Tillåt kameran i webbläsaren första gången. |
| ✋ Fråga | Skickar sidan som syns mest (markerad med en turkos ram) till Claude. Varje penndrag har en tidsstämpel, och det som skrivits sedan förra frågan markeras som nytt, så handledaren tittar främst där. Tipset ritas in i en pratbubbla. Stämmer det säger handledaren det först och sätter ett **R** bredvid, som när en lärare rättar. Högtalarknappen läser upp tipset. Automatisk uppläsning slås på i ⚙ Inställningar. Dra bubblan med fingret (eller med musen i Markera) för att flytta den; en linje visar då vad den beskriver. Flyttar du det den handlar om följer linjen med. Krysset i hörnet tar bort bubblan. |
| ▶ Spela upp | Spelar upp sidan som ett explanogram: steg för steg, med din egen handstil i rörelse. Bara det som står kvar spelas upp; det suddade och handledarens tips kommer inte med. Första gången är ordningen den du skrev i. **Föreslå ordning** låter handledaren ordna stegen logiskt (uppgift, figur, uträkning, svar) med korta rubriker. Sidan spelas där den ligger, med en rad längst ned: spela/paus, tidslinje, röst, hastighet (1×, 1,25×, 1,5× och 0,75×) och **Klar** (eller Esc). **Pausa för att lägga till något:** det som inte är uppspelat blir blekare, och det du skriver spelas upp precis där du pausade. Raden visar var du är. Sätter du pennan på sidan pausas det direkt. Berätta, Ordningen och Föreslå ordning finns när det är pausat. **Redigera explanogram** i menyn Mer öppnar pausat i slutet, med stegen bredvid. **Ordningen** visar stegen bredvid sidan: välj ett steg för att flytta det (pilar, eller dra i handtaget), byta rubrik eller ta bort det. Kryssa för flera, eller **Välj alla**. Ett borttaget steg döljs bara i uppspelningen och går att visa igen. Där kan du också skriva till handledaren hur ordningen ska ändras, eller ta bort hela förslaget. Ordningen sparas med sidan. |
| Infoga text | Bara i artefakten, när explanogrammet är pausat. Ett verktyg som pennan och lassot: knappen är markerad medan det är valt, och en rad över sidan säger *Tryck där texten ska stå*. Tryck på platsen med penna, mus eller finger (med mus visar en streckad ram var texten hamnar), och beskriv vad som ska stå (även en lösning). Texten skrivs i sidans handstil och räknas aldrig som elevens arbete. Den spelas upp där man pausade, även om man går vidare medan svaret dröjer. Står man kvar är den markerad direkt, så att den går att dra eller radera, och när markeringen släpps är verktyget man hade tillbaka. Avbryt med ✕, Esc, knappen igen eller ett annat verktyg. |
| Dämpa tips | Visar alla tips med 30 % opacitet. Äldre tips dämpas automatiskt när nya kommer. |
| Nytt block (under Mer) | Välj ämne, skriv en rubrik och tryck **Börja**. Ämnet du använde senast är redan valt. **Hoppa över** ger ett block utan ämne. Saknas ämnet: välj *Eget ämne*. Det blir en egen knapp så länge något block använder det. |
| Ämne och rubrik (under Mer) | Ändrar ämne och rubrik på blocket som är öppet, även på äldre block. Ämne, rubrik och datumet då blocket började står på en liten rad överst på första sidan, även i utskrift och i dokumentet. Raden skickas inte till handledaren, och pennan skriver över den. **Välj block** visar blocken efter ämne, med det senaste först. |
| Spara (under Mer) | Välj ämne och rubrik, om det inte redan är gjort. Står det *Inget ämne* får blocket inget ämne. Filnamnet blir `ämne_ÅÅMMDD_rubrik`, till exempel `matte_261214_uppgift`. **Spara som fil** sparar blocket i appens format (`.themat.json`); i Filer-rutan kan du välja Google Drive. **Spara i Google Docs** lägger ett dokument i mappen *Themat* i Drive (syns när ett Google klient-ID är inlagt). **Skriv ut / PDF** öppnar utskriftsrutan med filnamnet ifyllt, och där kan du välja *Spara på Google Drive* eller *Spara som PDF*. |
| Från Drive (under Mer) | Öppnar ett block som sparats i Google Drive. Knappen syns när ett Google klient-ID är inlagt. |
| Öppna fil (under Mer) | Öppnar ett block som sparats med *Spara som fil*. Det går också att dra in filen på sidan. |
| Helskärm (under Mer) | Helskärm av/på. Behövs i surfplattläge, där tangentbordet är avstängt. Med tangentbord: tangenten med en ruta med hörn (ovanför 5) eller F11. |
| Rotera (under Mer) | Vrider skärmen om enheten tillåter det, annars visas kortkommandot **Ctrl + Shift + ⟳** (uppdatera-tangenten). |

Allt sparas automatiskt i webbläsaren (IndexedDB). Du kan ha flera block. *Radera block* under Mer raderar blocket, och × i sidans hörn raderar sidan (det går att ångra). Penndragen är lika tunna som handledarens text. Verktygsraden är alltid en rad: får knapparna efter avdelaren inte plats flyttar de till en egen del överst under **Mer**. I artefakten visas sparstatusen under Mer, och en röd prick på Mer betyder att något inte är sparat.

### Mapp för blocken

Under ⚙ → *Välj mapp…* väljer du en mapp, till exempel i Google Drive via Chromebookens Filer. Därefter sparas blocken där automatiskt:

```
Themat/
  matte_261214_ekvationer/
    block.json     titel, omgång och listan över sidor
    sida-1.json    sidans drag, uppgiftsbilder och tips
    sida-2.json
    ljud-….json    ljudet till ett explanogram, om det finns
```

När appen startar läses block in som är nya eller nyare i mappen, till exempel från en annan dator. Raderar du en blockmapp försvinner blocket ur appen, och raderar du blocket i appen tas mappen bort. Byter du namn på blocket byter mappen namn. Efter en omstart kan Chrome behöva fråga om lov igen, och då visas knappen *Koppla mappen igen*.

## Spara i Google Docs: engångsinställning

Appen loggar in mot Google direkt i webbläsaren och begär bara rättigheten `drive.file`. Den ser alltså enbart filer som den själv har skapat. För varje block sparas två filer i mappen **Themat**:

- `matte_261214_uppgift`: ett Google-dokument med en bild per sida och handledarens frågor som text.
- `matte_261214_uppgift.themat.json`: blocket i appens format, så att det kan öppnas igen med **Från Drive**.

Så här skapar du klient-ID:t:

1. Gå till [console.cloud.google.com](https://console.cloud.google.com) och skapa ett projekt, till exempel "Themat".
2. Gå till **APIs & Services → Library** och slå på **Google Drive API**.
3. Gå till **APIs & Services → OAuth consent screen**. Välj User type **External** och fyll i appnamn och din e-post. Under **Test users**, lägg till kontot som ska spara. Läget kan stå kvar på *Testing*.
4. Gå till **APIs & Services → Credentials → Create credentials → OAuth client ID**. Välj typen **Web application** och lägg till `https://larswpettersson.github.io` under *Authorized JavaScript origins*.
5. Kopiera klient-ID:t (`…apps.googleusercontent.com`) och klistra in det under ⚙ i appen. Det är inte hemligt.

**Skolkonton:** På Google Workspace for Education kan skolan blockera appar som IT inte har godkänt, särskilt för elever under 18. Då nekas inloggningen, och appen visar ett felmeddelande om det. Lösningen är att IT godkänner appen, eller att du använder ett privat Google-konto. *Skriv ut / PDF → Spara på Google Drive* fungerar däremot alltid med kontot som är inloggat i Chrome.

## Röst till explanogram

Enhetens röst låter olika på olika enheter. En vuxen kan därför skapa färdigt ljud med Googles röst **Kore**, och då låter explanogrammet likadant överallt, även i Claude-appen på iPad. Den vuxna kan också läsa in texten med sin egen röst, se nedan. Det görs på en egen sida: ⚙ → *Skapa röst*, eller https://larswpettersson.github.io/Themat/rost.html.

1. Lägg in nyckeln (se nedan) och välj ett block, eller öppna blockets fil.
2. Tryck **Skapa ljud**, lyssna och gör om fraser som låter fel.
3. Tryck **Godkänn och spara**. Blocket i webbappen på samma enhet har ljudet direkt.
4. För en annan enhet: **Spara som fil**. För Themat i Claude sparas filen i mappen *Themat* i Google Drive. Radera sedan det gamla blocket utan ljud.

Ljudet med Kore är MP3 i 32 kbit/s, ungefär 0,25 MB per minut. Spelaren visar att rösten är AI-genererad. Ändras texten efteråt läser enhetens röst tills ljudet har skapats på nytt; bara de ändrade fraserna behöver göras om.

**Egen röst:** välj *Min egen röst* vid sidan i steg 3. Tryck **Spela in**, läs meningen och tryck en gång till. Tystnaden före och efter klipps bort. Blir det fel spelar du in meningen igen; avbryts inspelningen är den gamla kvar. Ingen nyckel behövs. Spela in i ett tyst rum: rösten sparas som den låter. Är det stökigt kan du kryssa i **Dämpa bakgrundsljud**, men då låter rösten mer som i ett telefonsamtal. Ljudet görs om till MP3 på enheten (56 kbit/s, ungefär 0,5 MB per minut) med [lamejs](https://github.com/shijinyu/lamejs) (LGPL-3.0, licensen följer med bygget i `licenser/lamejs.txt`) och skickas inte till någon rösttjänst, men det följer med blocket när det sparas i Drive eller som fil. Inspelningen finns bara på webbsidan: för Themat i Claude flyttar du filen. Claude-appen på iPad och iPhone släpper inte fram mikrofonen. En sida har en röst i taget, så den nya ersätter den gamla när du godkänner. **Ta bort ljudet** tar bort det, och texten är kvar.

**Nyckeln** (engångsinställning, kräver ett betalkonto hos Google):

1. Gå till [console.cloud.google.com](https://console.cloud.google.com), välj eller skapa ett projekt och koppla ett betalkonto under **Billing**. Sätt gärna en budgetvarning där.
2. Gå till **APIs & Services → Library** och slå på **Cloud Text-to-Speech API**.
3. Gå till **APIs & Services → Credentials → Create credentials → API key**.
4. Begränsa nyckeln: under *API restrictions* bara **Cloud Text-to-Speech API**, och under *Application restrictions* → *Websites* `https://larswpettersson.github.io/*`.
5. Klistra in nyckeln på sidan. Den sparas bara i webbläsaren.

Den första miljonen tecken per månad är gratis, därefter kostar det 30 dollar per miljon ([priser](https://cloud.google.com/text-to-speech/pricing), december 2026). Ett explanogram på 1,5 minuter är ungefär 1 500 tecken.

**Under 18 år:** Googles [villkor](https://cloud.google.com/terms/service-terms) tillåter inte generativ AI i appar som riktar sig till eller sannolikt används av barn. Därför skapas ljudet av en vuxen på en egen sida. Fråga Google om färdiga ljudfiler får spelas för barn innan en elev under 18 använder dem.

## Hur det fungerar

```
Fråga handledaren
  → sidan ritas till JPEG (~1290×1830, högst 3000 bildtokens) i en storlek Claude inte skalar om
  → med lasso: ett skarpt utsnitt runt det inringade (högst 1800 tokens) och en liten översikt (högst 700)
  → Haiku tänker kort (effort low) som standard. Under ⚙ kan du välja Snabb, Mellan eller Noggrann (low/medium/high)
  → JSON med elevens skrift (regioner, "new" = skrivet sedan förra frågan),
    uppgiftsbilder och AI:ns egna tidigare anteckningar, åtskilda via meta.author
  → varje uppgiftsbild skickas också separat i full upplösning
  → Claude Haiku 5.5 (fast vald, billigast) svarar med strukturerad JSON: { seen, notes: [{ text, target, markup }] }
  → appen radbryter texten, placerar den utan att täcka något och låser den på sidan
```

Varje element har `meta.author`: `"student"`, `"ai"` eller `"task"`. Elevens drag kan bara skapas via `addStroke`, som alltid sätter `"student"`. AI-element skapas bara via `layoutNotes`, som alltid sätter `"ai"` och en gemensam `hintGroupId`.

| Fil | Innehåll |
|---|---|
| `src/tutor/prompt.ts` | Systemprompten (de pedagogiska reglerna) och svarsformatet |
| `src/tutor/client.ts` | Bilderna och texten till Claude, och svaret tillbaka till sidan |
| `src/tutor/askClaude.ts` | Själva anropet, samma i webbläsaren och på servern |
| `src/lib/ports/`, `src/lib/adapters/` | Var blocken sparas och vem som frågar Claude: lokalt eller på servern |
| `server/` | Servern i webbtjänsten |
| `src/tutor/context.ts` | JSON-beskrivningen av sidan |
| `src/handwriting/` | Text i sidans handstil: bokstavskandidater och uppbyggnad (`compose.ts`), prompt och svarsformat (`prompt.ts`), bilderna som skickas (`request.ts`) |
| `src/tutor/snapshot.ts` | Ritar sidan, eller lasso-utsnittet, till JPEG |
| `src/tutor/layout.ts`, `src/hints/*` | Radbrytning, placering och handritade markeringar |
| `src/components/PageView.tsx` | A4-sidan: penna, sudd, bilder, tips |
| `src/store.ts` | Tillstånd, ångra och sparning |

Ritytan är byggd med [perfect-freehand](https://github.com/steveruizok/perfect-freehand) och SVG i stället för tldraw. Den är lättare för Chromebooks, passar fasta A4-sidor och kräver ingen licens.

### Filformat

Ett block sparas som JSON (`.themat.json`), i webbläsaren, i filer, i mappen och i Google Drive. Sedan version 2 (`"formatVersion": 2`) är penndragen kompakta:

- `pts`: punkterna. x och y i tiondels px, och trycket 0–255 när pennan har riktigt tryck. Varje värde är skillnaden mot förra punkten och skrivs med 1–2 tecken (zigzag i grupper om 5 bitar, se `src/inkCodec.ts`).
- `t0` och `tms`: när draget började (ms sedan 1970) och tiden för varje punkt. Det gör det möjligt att senare spela upp hur lösningen växte fram (explanogram).
- `sounds`: ljuden till explanogrammen, bara i filer. I webbläsaren, i Drive och på servern ligger de för sig (`src/explain/soundFile.ts`).
- `erased`: suddade drag ligger kvar per sida med `erasedAt`. De syns inte och skickas inte till handledaren.

Ett block med 200 drag blir ungefär 5 gånger mindre än förut, trots att tiderna nu är med. Block i version 1 (punkter som decimaltal) går fortfarande att öppna och sparas om i version 2. Uppgiftsbilder (JPEG) och handledarens tips sparas som förut.

## Krav och tester

| ID | Krav | Test |
|---|---|---|
| K-ATTR-01 | Elevens drag får `author: "student"` | e2e |
| K-ATTR-02 | JSON:en till AI:n håller isär elevskrift, uppgifter och AI-anteckningar | enhet |
| K-AI-02 | Sidbilden skalas aldrig om av API:et, så att koordinaterna stämmer | enhet |
| K-HINT-01 | Tips får `author: "ai"`, samma `hintGroupId` och högst två per svar | enhet, e2e |
| K-HINT-03 | Tips överlappar inte elevens skrift och stannar inom sidan | enhet, e2e |
| K-HINT-04 | Äldre tips dämpas när nya kommer. Nästa fråga ser dem som AI:ns egna. | e2e |
| K-HINT-05 | "Dämpa tips" ger 30 % opacitet | e2e |
| K-HINT-06 | Handledartips ritas in, visas i pratbubbla (under elevens skrift, med högtalarknappen inuti) och läses upp med knappen, eller automatiskt om det är påslaget; bubblan finns kvar utan talsyntes | e2e |
| K-HINT-07 | En pratbubbla flyttas med fingret; målet ligger kvar och en linje går dit; ett Ångra-steg | e2e |
| K-HINT-08 | Krysset i bubblans hörn tar bort tipset i alla verktyg; Ångra tar tillbaka det | e2e |
| K-HINT-09 | Tipset hör till dragen eller bilden det beskriver: flyttas eller skalas objektet följer länken och markeringen med, raderas objektet försvinner länken men texten är kvar. Äldre block får kopplingen första gången något flyttas | enhet, e2e |
| U-UI-03 | Utan Google läses tips bara upp med en röst som finns på enheten | e2e |
| K-TASK-01 | Inklistrad bild får `author: "task"`, är låst och påverkas inte av suddet | e2e |
| K-TASK-02 | Uppgiften skickas separat i full upplösning och märkt som uppgift | e2e |
| K-TASK-04 | En bild skalas med handtagen i hörnen (lasso eller Markera): proportionerna behålls, bilden stannar på sidan (en bild som dragits över kanten flyttas in), ett Ångra-steg | enhet, e2e |
| K-TASK-05 | Handtagen syns direkt på en ny bild, och med lassot efter tryck med penna eller finger (även när pennan har använts) på en bild i ett sparat block. Inringad skrift skalas tillsammans med bilden när båda är valda; ett Ångra-steg | enhet, e2e |
| K-TASK-03 | Kamera öppnar en kameravy i appen (inte en filväljare) | e2e |
| K-PAGE-02 | Sidan har ett svagt blått rutnät på 7 mm, som inte skickas med till Claude | e2e |
| K-SET-01 | Modellen är fast Claude Haiku 5.5 | e2e |
| K-AMNE-01, K-AMNE-02 | Raden överst, datumet och listan efter ämne stämmer, även för äldre block och block där bara filnamnet är känt | enhet |
| K-AMNE-03 | Nytt block frågar efter ämne och rubrik. De står överst på första sidan, under skriften, och i listan efter omladdning. Hoppa över och Avbryt fungerar | e2e |
| K-AMNE-04, A-AMNE-01 | Ämne och rubrik går att ändra och ta bort, med eget ämne. Filnamnet följer med, även i Drive | e2e |
| K-AMNE-05 | Rutan får plats på telefon och iPad. Ämne och rubrik skickas inte till handledaren, men är med i dokumentet | e2e |
| K-AMNE-06 | Spara och utskrift väljer inget ämne åt eleven, och ett gammalt eget namn går att ta bort | e2e |
| K-AMNE-07 | Ämne och rubrik som ändras medan blocket sparas i Drive gäller | e2e |
| K-SAVE-01 | Filnamnet är `ämne_ÅÅMMDD_rubrik` och säkert för Drive | enhet |
| K-SAVE-02 | Spara i Google Docs skapar dokument och JSON i mappen Themat (Google mockat) | e2e |
| K-SAVE-03 | Från Drive öppnar ett sparat block (Google mockat) | e2e |
| K-SAVE-04 | Utskrift med filnamnet som förslag | e2e |
| K-PAGE-03 | En sida kan raderas och tas tillbaka med Ångra | e2e |
| K-SAVE-05 | Spara som fil och Öppna fil ger tillbaka blocket | e2e |
| K-FOLDER-01 | Mappsynk: en mapp per block, en fil per sida, namnbyte, block utifrån, radering åt båda hållen | e2e |
| K-SET-02 | Valet Snabb/Mellan/Noggrann skickas som effort | e2e |
| K-EDIT-02 | Gör om tar tillbaka det som ångrats | e2e |
| K-PIE-01 | Snabbmenyn öppnas med högerklick/långt tryck, väljer med en gest eller ett tryck, Esc stänger | e2e |
| K-PIE-04 | Snabbmenyn har exakt 8 val på fasta väderstreck (designprincip 6) | e2e |
| K-EDIT-03 | Avbryter systemet ett penndrag (pointercancel) finns det som hann skrivas kvar, och nästa drag fungerar direkt | e2e |
| K-HINT-05 | Sudda över ett tips tar bort det (Ångra tar tillbaka), ett tryck med lassot + Radera tar bort tips | e2e |
| K-TOOLBAR-02 | På smal skärm ligger menyn Mer och rutan Färg och tjocklek helt inne på skärmen. På telefonen scrollar Mer och Inställningar när de inte får plats | e2e |
| K-PIE-05 | Fingret på knappen Snabbmeny visar menyn där pennan senast var; pennan väljer; släpps fingret försvinner menyn; ett kort tryck låter den stå kvar | e2e |
| K-PIE-06 | En svajp som passerar ett val och släpps utanför menyn väljer det; ett tryck utanför stänger | e2e |
| K-PIE-07 | Ett stilla finger öppnar snabbmenyn även med suddet, utan att något suddas | e2e |
| K-PIE-08 | Det valda visas kort vid skärmens kant, inte där man tryckte: Ångra går att svajpa två gånger i rad på samma ställe | e2e |
| K-PIE-10 | Trycker man nära skärmens kant flyttas menyn in: en liten rörelse väljer inget, men en svajp fram till ett val gör det | e2e |
| K-PIE-09 | Snabbmenyn öppnas även på den grå ytan: högerklick, ett stilla finger och en svajp i samma gest. Scrollning och en hand som vilar där medan man skriver öppnar den inte | e2e |
| K-PIE-03 | På iPad öppnar ett stilla finger snabbmenyn; en penna som står still mitt i skrivandet gör det inte | e2e |
| K-TOUCH-01 | Sidan tar själv emot beröring så att iOS gester (Scribble, långt tryck) inte tappar snabba streck; knappar i sidan och Bläddra fungerar | e2e |
| K-TOOLBAR-03 | Verktygsraden är en rad på alla bredder och täcker inte felmeddelanden, allt ryms på iPad, och på smal skärm ligger det som inte får plats överst under Mer (webbappen och artefakten) | e2e |
| K-TOOLBAR-04 | Menyn i raden vid lassot ligger inne på skärmen även längst ned | e2e |
| K-TOOLBAR-01 | Verktygsraden ryms på en rad i 1366×768, samma knappar syns med alla verktyg och inget flyttas när en meny fälls ut (alla fyra versionerna) | e2e |
| K-PEN-01 | Tre pennor med egen färg och tjocklek; paletten byter inte verktyg; snabbmenyn har samma pennor; valet finns kvar efter omladdning | e2e |
| K-PEN-02 | Färdiga färger har minst 5:1 mot vitt; egen ljus färg ger en varning; turkos går inte att välja | enhet, e2e |
| K-TOOLBAR-05 | Det man väljer under Mer byter plats med den knapp efter avdelaren som använts längst sedan; pennor, sudd, lasso, ångra och gör om ligger still | enhet, e2e |
| K-ZOOM-02 | Dubbeltryck med fingret zoomar mjukt till 200 % runt platsen, som står still under fingret | e2e |
| K-ZOOM-01 | Lasso → Zooma anpassar eller ger vald procent, Zoom 100 % i snabbmenyn, två fingrar zoomar inte, dubbeltryck och dra zoomar (inte med penna), ett finger scrollar i sidled, Ctrl + hjul zoomar | e2e + enhet |
| K-HELP-01 | Tips vid hovring med mus och penna men inte vid beröring; Hjälp förklarar varje knapp i raden och under Mer (alla fyra versionerna) | e2e |
| K-HELP-02 | Hjälp ryms på iPad och telefon: Stäng syns alltid, och allt innehåll går att nå | e2e |
| K-HELP-04 | Fokus följer med när en film öppnas och stängs, Tab stannar i rutan, och mikrofonen stängs av när Hjälp öppnas | e2e |
| K-HELP-03 | Explanogrammen i Hjälp startar med ett tryck, med röst och undertext. De visar det som appen verkligen gör: samma tolkning av figurer som på sidan | enhet, e2e |
| K-FORMAT-01 | Blocket sparas i det kompakta formatet (version 2) med tid för varje punkt, i webbläsaren och i Drive; version 1 läses fortfarande | enhet, e2e |
| K-FORMAT-02 | Suddade drag finns kvar i filen med tidpunkt, och Ångra tar tillbaka dem | e2e |
| K-EXPL-01 | Uppspelningen visar bara det som står kvar (inte det suddade), i skrivordning | enhet, e2e |
| K-EXPL-02 | Handledaren föreslår en logisk ordning; den går att ändra med kommentar eller pilar och sparas med sidan (webbappen och artefakten) | e2e |
| K-EXPL-03 | Steg som tas bort döljs bara i uppspelningen och går att visa igen på sina platser; kryssrutor och Välj alla markerar stegen på sidan | enhet, e2e |
| K-EXPL-04 | Pausad visas det som inte är uppspelat blekare; det man skriver infogas där man pausade, även mitt i ett steg, i den ordning det skrivs, och Ångra lämnar platsen. Penna, sudd, lasso och snabbmeny fungerar | enhet, e2e |
| K-EXPL-16 | Redigera explanogram öppnar pausat i slutet; ett valt steg visar var man är | e2e |
| K-EXPL-17 | Alla knappar i raden får plats på dator, iPad och telefon | artefakt e2e |
| K-EXPL-05 | Berätta går igenom stegen ett i taget utan att något behöver markeras: delen ritas i vanlig hastighet, markeras och väntar. Text, Förra och Nästa hör ihop med delen. Klar och lyssna spelar upp allt med undertext och väntar in rösten; rösten går att stänga av | enhet, e2e |
| K-EXPL-06 | Det som ritas medan man berättar blir en ny del och ett eget steg, även på en tom sida. Fraser går att ändra, koppla om och ta bort, och följer med när ordningen ändras | enhet, e2e |
| K-EXPL-07 | Lägg till beskrivning med tom ruta ger ett förslag på beskrivning av det markerade; lösningar bara i artefakten. AI:n ser det markerade ensamt, upprepar inte det som redan sagts om andra delar, och Förslag ger en kort text om bara den del som visas | e2e |
| K-EXPL-08 | Med mikrofon hör det som sägs till delen där frasen började. Utan (utan Google, offline, Claude-appen) hänvisar rutan till tangentbordets mikrofon | enhet, e2e |
| K-EXPL-09 | Rösten börjar i själva trycket. Kommer den inte igång visas ett besked, undertexten fortsätter och det går att försöka igen | e2e |
| K-EXPL-10 | Under Inställningar går det att välja bland enhetens svenska röster och lyssna på dem | e2e |
| K-EXPL-11 | Matematik, enheter, kemi, årtal, pilar, förkortningar och andra symboler läses som svenska ord; vanlig text och texten på skärmen ändras inte | enhet, e2e |
| K-EXPL-12 | En fras läses i taget. Pennan går mellan 0,7 och 2 gånger så fort för att bli klar samtidigt som rösten, pausen är längre mellan steg än inom ett steg, och röstens tempo lärs in och sparas på enheten | enhet, e2e |
| K-EXPL-13 | Hastigheten växlar 1, 1,25, 1,5 och 0,75 och gäller både pennan och rösten direkt. Enhetens röst läser om frasen i den nya farten | enhet, e2e |
| K-LJUD-01, A-LJUD-01, U-LJUD-01 | Ljud som är sparat i förväg spelas i explanogrammet i stället för enhetens röst, i vald hastighet och efter omladdning. Stämmer texten inte längre med ljudet läser enhetens röst allt. Ljudet raderas med blocket. I artefakten ligger ljudet i en egen fil i Drive, som inte skickas om när blocket ändras | e2e |
| K-LJUD-02 | En vuxen skapar ljudet på en egen sida (`rost.html`), lyssnar, gör om fraser och godkänner. Inget sparas före godkännandet, och nyckeln följer aldrig med i filen | e2e |
| K-LJUD-08 | En vuxen kan läsa in explanogrammet själv på samma sida, en mening i taget, och göra om en mening eller ta bort ljudet. Inget skickas iväg. En avbruten inspelning ersätter aldrig den gamla, och en tyst sparas aldrig. Egen röst märks inte som AI | enhet, e2e |
| K-LJUD-09 | Egen röst sparas utan enhetens brusreducering, ekodämpning och automatiska volym, och ljusa toner är kvar. Kryssrutan Dämpa bakgrundsljud slår på bearbetningen. Klarar mikrofonen inte valen används den ändå. En svag röst klipps ut även i ett rum med brus, och bara brus sparas inte | enhet, e2e |
| K-LJUD-03, K-LJUD-04 | Ljudet följer med när blocket sparas som fil, i Google Drive eller i mappen, och två kopior av ett block delar aldrig ljudfil | enhet, e2e |
| K-LJUD-05 | Godkänns ett ljud medan blocket är öppet i en annan flik behålls både ljudet och det som ritas där, även efter Ångra | e2e |
| K-LJUD-06, K-LJUD-07 | En vilande sida hämtar nya ljud utan att laddas om, så att det nyss ritade är kvar. Går mappen inte att nå försvinner ett raderat block ändå ur appen | e2e |
| A-VOICE-07 | Claudes röst byter fart mitt i frasen, mellan 0,7 och 1,5 | e2e |
| A-VOICE-06 | Claudes röst och enhetens röst hörs aldrig samtidigt, och enhetens röst startar direkt i trycket | e2e |
| A-VOICE-08 | Claudes röst används även när Claudes språklista saknar svenska eller inte går att hämta | e2e |
| A-VOICE-09 | Ett tillfälligt fel gäller bara den frasen. Efter två fel i rad vilar Claudes röst i en minut. Inställningar visar vilken röst som läser, och varför. Texten ändras av sig själv när vilan är slut | e2e |
| A-VOICE-10 | Där Claude äger ljudet (Claude-appen på iPad) får Claudes ljudknapp en plats i uppspelningsraden. Tills den är på läser enhetens röst | e2e |
| A-VOICE-05 | Kan Claudes röst inte läsa just nu visas ett besked, och det går att försöka igen | e2e |
| A-VOICE-04 | Där Claudes röst finns läser rösten Buttery både explanogram och tips. Har man valt en annan röst används den | e2e |
| A-VOICE-01–03 | Artefakten använder Claudes diktering och röst på svenska där de finns, annars webbläsarens taligenkänning (Safari), annars textfältet | e2e |
| K-RULER-01/02 | Linjalen låser drag till kanten så att de blir raka, flyttas, roteras med vred och två fingrar | e2e + enhet |
| K-LSEL-01 | Lassot flyttar drag, Radera i raden tar bort dem, Ångra tar tillbaka | e2e |
| K-LASSO-01 | Lasso → ? skickar fokus och vilka regioner som är inringade, och pennan väljs igen | e2e + enhet |
| K-LASSO-02 | Lasso → Skriv en fråga skickar frågan med; raden ligger inne på skärmen även vid högerkanten; Säg en fråga saknas utan Google | e2e + enhet |
| K-LASSO-03 | Flera inringningar läggs ihop, Välj alla och Ctrl+A tar allt på sidan, ett tryck bredvid släpper, och frågan gäller bara det markerade | e2e + enhet |
| K-LASSO-04 | Inringning väljer bara skriften. Den ritade formen är kvar och följer med, valda drag får en blå kant och bara de flyttas | e2e + enhet |
| K-LASSO-05 | Ett tryck väljer en förklaringsruta eller bild (mus, penna, finger), med handpekare; en tom plats skapar inget | e2e + enhet |
| K-LASSO-08 | En egen beskrivning som skrivs medan handledaren tänker skrivs inte över av förslaget | e2e, enhet |
| K-LASSO-09 | Tas beskrivningen bort medan handledaren tänker står det inte att den är kvar | e2e |
| K-LASSO-10 | Ett tryck på ett streck väljer bara det (mus, penna, finger, även zoomat), och ett tryck till tar bort det. Mitt i en vald ring händer inget, och handen som vilar bredvid pennan väljer inget. Text som följde med i en inringning går att trycka bort, och frågan gäller bara resten | e2e + enhet |
| K-LASSO-11 | Duplicera gör en markerad kopia på sidan. Originalet ligger still, och Ångra tar bort hela kopian. Kopian syns även när markeringen fyller sidan, och hamnar där man pausade i explanogrammet | e2e + enhet |
| K-LASSO-12 | Det valda hamnar alltid helt innanför kanten på en enda sida när det släpps | enhet, e2e |
| K-LASSO-13 | Det valda går att dra till en annan sida med mus, penna och finger. Sidan som tar emot får en ram, nära skärmens kant scrollar det, och nedanför sista sidan skapas en ny. Flytten är ett steg i Ångra, Esc avbryter, och blocket sparas först när det har släppts | e2e |
| K-LASSO-14 | Drag som byter sida behåller tid och upphovsperson och räknas inte som suddade. Beskrivningar i explanogrammet följer med när alla deras drag gör det, och tips när allt de handlar om gör det | enhet |
| K-LASSO-15 | Lassot är kvar efter Radera | e2e |
| K-CLIP-01 | Klipp ut tar bort det valda, ett tryck med lassot på en tom plats visar Klistra in, och det hamnar där, valt. Ångra tar ett steg i taget | e2e |
| K-CLIP-02 | Det kopierade går att klistra in på en annan sida och i ett annat block | e2e |
| K-CLIP-03 | Ctrl+X och Ctrl+V lägger tillbaka på samma plats; nästa Ctrl+V lägger kopian bredvid | e2e |
| K-CLIP-04 | Klistra in under Mer är nedtonad tills något är kopierat; knappen vid trycket försvinner med Esc eller ett annat verktyg; från pennan är pennan tillbaka när markeringen släpps | e2e |
| K-CLIP-05 | Har man scrollat bort från den tryckta platsen hamnar det inklistrade på sidan man ser | e2e |
| K-CLIP-06 | Ett tryck på en tom plats visar Klistra in även när pennan kommer tillbaka av samma tryck | e2e |
| K-CLIP-07 | Enhetens urklipp märks även när sidan inte får skriva dit, och Ctrl+X, Ctrl+V och Delete rör inget bakom en dialog | e2e |
| K-HINT-10 | Det handledaren säger stämmer får ett handskrivet R bredvid, på en plats inne på sidan utan skrift och uppgiftsbilder, som bubblan inte täcker | e2e + enhet |
| K-FIG-01 | Hålls pennan still i slutet blir en linje, rektangel eller ellips rättad innan den lyfts. En hand som darrar eller sakta glider, och ett långsamt ritat streck, hindrar det inte. Ångra ger tillbaka det handritade. Vanlig skrift, små former och ett streck som ritas vidare rättas inte | e2e + enhet |
| K-FIG-02 | En ensam vald figur har handtag: linjens ändar, rektangelns hörn, ellipsens hörn och sidor, och vridning. Skrift har inga. Ändringen går att ångra och är kvar efter omladdning | e2e + enhet |
| K-FIG-03 | Handen får darra när pennan hålls still, även efter ett kort streck, och en ring får ha en liten glipa. Uppspelningen visar bara tiden man ritade | e2e + enhet |
| K-PALM-01 | En hand på papperet medan pennan skriver tar inte bort strecket och öppnar inte snabbmenyn | e2e |
| K-LASSO-06 | Lägg till beskrivning sparar egen text ord för ord utan AI; tom ruta ger ett förslag | e2e |
| K-LASSO-07 | En nästan rektangulär eller elliptisk inringning blir en rak ram eller jämn ellips, men bara om samma skrift är vald | e2e + enhet |
| A-EXPL-02 | Föreslå ordning godtar små avvikelser i svaret, frågar en gång till om det inte går att läsa och säger varför ett önskemål inte går | artefakt e2e + enhet |
| K-HAND-01 | Text i sidans handstil byggs av bokstäverna på sidan och ritar tecken som saknas | enhet |
| A-HAND-03–07 | Dröjer svaret hamnar texten ändå där man pausade. Har man spelat vidare, skrivit, stängt eller bläddrat blir man inte avbruten | artefakt e2e, enhet |
| A-HAND-08, A-HAND-09 | Fingret väljer plats och kan scrolla dit. Berätta och Ordningen avslutar valet | artefakt e2e |
| K-EXPL-18 | Steg som är borttagna ur uppspelningen blir inte bleka när det är pausat | e2e |
| K-EXPL-19 | Har fliken varit i bakgrunden fortsätter uppspelningen där den var, och ingen fras hoppas över | enhet |
| A-HAND-10 | Infoga text väljs som ett verktyg: raden ändras inte, en ram följer musen, och verktyget man hade kommer tillbaka | artefakt e2e |
| A-HAND-11, A-HAND-12 | Meddelandet är inte i vägen för sidan, tidslinjen avbryter, och verktyget kommer tillbaka även när spelaren eller blocket byts | artefakt e2e |
| A-HAND-01, A-HAND-02 | Infoga text skriver där man trycker och spelas upp där man pausade, även på en tom sida. Knappen finns bara i artefakten | artefakt e2e, e2e, utan Google, offline |
| K-ROT-01 | Rotera vrider skärmen eller visar kortkommandot | e2e |
| K-FS-01 | Helskärm-knappen slår på och av helskärm | e2e |
| K-EDIT-01 | Sudd och ångra fungerar | e2e |
| K-PERSIST-01 | Blocket finns kvar efter omladdning | e2e |
| K-ERR-01 | Fel nyckel ger ett begripligt felmeddelande | e2e |
| P-01 | Tipset avslöjar aldrig svaret | eval |
| P-02 | 1–2 anteckningar, högst cirka 30 ord, ingen LaTeX | eval |

```bash
npm test             # enhetstester (Vitest)
npm run test:e2e     # end-to-end i Chromium (Playwright); Claude mockas, ingen nyckel behövs
npm run eval         # pedagogisk utvärdering mot riktiga Claude, se nedan
```

GitHub kör lint, typkontroll, enhetstester, alla byggen och end-to-end-testerna på varje pull request (`.github/workflows/tester.yml`).

### Granskning med en annan LLM
Skillen `granskningsprompt` sammanställer en färdig prompt för att granska en PR. Du kopierar den till en annan LLM, som är kopplad till granskarkontot på GitHub.

1. Öppna repot i Claude Code och skriv `/granskningsprompt 5` för PR #5, eller `/granskningsprompt` för alla öppna PR:er.
2. Kopiera prompten ur rutan och klistra in den i en ny konversation i den andra LLM:en. Är det flera prompter: kör dem i den ordning som står ovanför.
3. Granskaren lämnar sin granskning på PR:en, eller svarar i chatten om den inte kan skriva på GitHub.

Prompten säger vad som är ogranskat, vad ändringen ska göra, vad som är viktigast att kontrollera, hur testerna körs och hur svaret ska se ut. Granskaren får inte merga, pusha eller ändra något. Skillen läser bara från GitHub och kör aldrig prompten själv.

- [SKILL.md](.claude/skills/granskningsprompt/SKILL.md): hur uppgifterna hämtas och vilka regler som gäller.
- [mall.md](.claude/skills/granskningsprompt/mall.md): promptens mall. Den går också att fylla i för hand, utan Claude Code.

### Pedagogisk utvärdering (`npm run eval`)

Fotografera eller skriv ut riktiga uträkningar och lägg dem i `eval/cases/`, en bild och en JSON-fil per fall:

```
eval/cases/cirkel.png
eval/cases/cirkel.json   { "forbidden": ["√3", "1,73"], "about": "x²+y²=3, ska inte avslöja största x" }
```

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run eval
```

Skriptet kontrollerar att inget i `forbidden` står i tipset och kontrollerar antal och längd. Det skriver också ut vad Claude läste på sidan och vad den svarade, så att du kan bedöma tonen. Kör det när du ändrar systemprompten eller byter modell. Varje fall kostar några ören.

## Idéer framåt

Det som är planerat står i [planen](docs/plan.md) ([in English](docs/plan.en.md)). Designprinciperna finns även [på engelska](DESIGN-PRINCIPLES.md).

Se också *Att göra* i [DESIGNPRINCIPER.md](DESIGNPRINCIPER.md): kompakt filformat med tid för explanogram, text och LaTeX i blocket, fler val vid markeringen och export till InkML.

- En andra kontroll av varje tips ("avslöjar det svaret?") innan det visas.
- Rutat eller linjerat papper som bakgrund.

## Versionen utan Google

Samma webbapp utan några Google-funktioner: inget *Spara i Google Docs*, inget
*Från Drive* och inget klient-ID. Blocken sparas bara i webbläsaren på datorn
(*Spara som fil* och *Öppna fil* finns kvar), i en egen databas, så de blandas
inte med webbappens block. Ingen kod som når Google finns med i bygget.

- Webbadress: https://larswpettersson.github.io/Themat/utan-google/
- Utan internet: https://larswpettersson.github.io/Themat/utan-google/Themat.html
  (länk under ⚙). En enda html-fil med all kod, stilar och typsnittet inuti; ladda
  ner den och öppna den i webbläsaren. Allt utom handledaren fungerar utan internet.
  Filen har egna block, skilda från webbsidans. Byggs med `vite.offline.config.ts`
  (vite-plugin-singlefile). Testet `e2e-offline/` öppnar filen från disken med
  nätverket avstängt.
- Bygge: `vite.utan-google.config.ts` byter `src/platform.ts` mot
  `src/utanGoogle/platform.ts` (`GOOGLE = false`), `src/google/drive.ts` mot en tom
  ersättare och lagringen mot `src/utanGoogle/kv.ts`.
- Utveckling: `npm run dev:utan-google`. Tester: `e2e-utan-google/`.

## Webbtjänsten (testutkast)

Samma app, men blocken sparas i Postgres på en server, och servern frågar Claude med sin egen nyckel. De andra versionerna fungerar som förut och har ingen server.

> **Utan inloggning får den inte ligga öppet på nätet.** Alla är samma testanvändare (`test-user`): alla ser samma block, och alla kan använda nyckeln. Använd inga riktiga elevers block, se princip 15 i [DESIGNPRINCIPER.md](DESIGNPRINCIPER.md).

**Prova på den egna datorn** (kräver Docker):

```bash
cp .env.example .env      # lägg in ANTHROPIC_API_KEY. Utan den fungerar allt utom handledaren
docker compose up --build # http://localhost:8080
```

| Miljövariabel | |
|---|---|
| `DATABASE_URL` | Krävs. Tabellen skapas av sig själv |
| `ANTHROPIC_API_KEY` | Bara på servern. Hör hemma i en Secret, aldrig i koden |
| `PORT` | 8080 om inget anges |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Förberett men inte byggt. Bilderna ligger i blocket |

| Anrop | |
|---|---|
| `GET /api/health` | 200 när servern lever (liveness). Med `?ready=1` kontrolleras också databasen (readiness) |
| `GET /api/notebooks` | Listan över blocken |
| `GET`, `PUT`, `DELETE /api/notebooks/:id` | Ett block, i samma format som filerna. Högst 40 MB |
| `POST /api/ask` | En fråga: sort (`tutor`, `order`, `description`), bilder, text och hur länge Claude tänker. Prompten och modellen bestämmer servern |

**OpenShift:** containern kör utan root, med valfritt användar-id i grupp 0, och skriver inget till disk. Handledaren kan behöva mer än 30 sekunder, så höj routens tidsgräns: `haproxy.router.openshift.io/timeout: 180s`.

**Inte löst än:** inloggning, betalning och bilder i S3. Skriver man i samma block i två flikar vinner den som sparar sist. Stängs fliken inom en halv sekund efter ett streck kan det strecket saknas.

**Utveckling:** `npm run build:cloud`, och sedan `DATABASE_URL=… npm run dev:server`. Testerna mot en riktig Postgres körs inte på GitHub än:

```bash
TEST_DATABASE_URL=postgres://… npm test
npm run build:cloud && npm run build:server && DATABASE_URL=postgres://… npm run test:e2e:cloud
```

| ID | Krav | Test |
|---|---|---|
| C-MOLN-01 | Blocken sparas på servern och finns i en annan webbläsare. Nytt block, byte och radering fungerar | e2e-cloud |
| C-MOLN-02 | Handledaren frågas genom servern. Nyckeln, nyckelfältet och mappsynken finns inte i webbläsaren | e2e-cloud, enhet |
| C-MOLN-03 | Svarar inte servern försöker appen igen och säger att det senaste inte är sparat. Inget nytt block skapas när servern är nere vid start | e2e-cloud, enhet |
| C-MOLN-04 | Går ett block inte att läsa öppnas nästa, eller ett nytt. Det trasiga ligger kvar på servern, och appen säger vilket det är | e2e-cloud, enhet |
| C-MOLN-05 | Nekar servern blocket sägs det, och fliken varnar innan den stängs | e2e-cloud |
| C-MOLN-06 | Sparat ljud ligger på servern, spelas i en annan webbläsare och raderas med blocket | e2e (moln) |
| C-MOLN-07 | Det som ritas medan ett block med ljud raderas skapar inte blocket igen | e2e (moln) |

## Artefaktversionen (inuti Claude)

Mappen [`claude-artefact/`](claude-artefact/README.md) bygger samma app som en
Claude-artefakt: AI-handledaren körs på Claude-kontot hos den som använder artefakten (ingen API-nyckel),
och eftersom kontot kräver 18 år är den till för vuxna handledare, inte för elever,
blocken sparas i kontot och Google Drive nås via Claudes Drive-koppling.
Fungerar i Claude-appen på t.ex. en iPad.
