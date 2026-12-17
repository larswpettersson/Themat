# Designprinciper för Themat

Themat är ett handskrivet anteckningsblock för en högstadieelev, med en handledare som ställer frågor i marginalen. Principerna gäller alla versioner: webbappen, versionen utan Google, offlinefilen och artefakten i Claude. Vid tveksamhet: välj det som känns mest som papper och penna.

## 1. Som papper och penna
- Naturlig känsla, ingen teknik i onödan.
- Inga nummer, id:n eller statusrutor på sidan.
- Handledaren pekar med en handritad ring, understrykning eller pil, inte med nummer eller hänvisningar. Numrerade anteckningar provades i tanken men blev för komplext.
- Ett tips som tas bort försvinner bara. Inget behöver numreras om.

## 2. Pennan skriver alltid
- Inget får kapa ett streck: varken menyer, systemets gester (Scribble, kopieringsmeny, textmarkering), zoom eller snabbmenyn.
- Ett stilla finger öppnar snabbmenyn. En penna som står still mitt i skrivandet gör det inte.
- När en penna har använts ritar fingrar inte längre (handflatsskydd). Fingret scrollar och zoomar, och pennan skriver.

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
- Nyp med två fingrar zoomar, och det finns alltid ett tryck tillbaka till 100 %.
- Ctrl+Z / Ctrl+Y, Delete och Esc gör det man väntar sig.

## 6. Snabbmenyn går att lära sig med handen
- Snabbmenyn har **högst 8 platser**, placerade **symmetriskt** som väderstreck. Det gör att handen lär sig var valen finns (proprioception, muskelminne) och kan välja med en gest utan att titta. Forskning om cirkelmenyer (marking menus) visar att 8 riktningar är gränsen för säkra val.
- En plats betyder **alltid samma sak**. Valen byter inte plats beroende på läge eller historik.
- Färgplatser är därför **fasta favoriter** som eleven själv väljer, inte "senast använda". Senast använda flyttar runt färgerna, och då kan handen inte lära sig dem.
- Platserna (medurs från norr):

  |  |  |  |
  |:-:|:-:|:-:|
  | Penna blå | **Penna svart** | Penna röd |
  | **Ångra** | · | **Gör om** |
  | Markera med lasso | **Sudd** | Fråga om markering |

  Pennorna upptill för att skriva, bakåt till vänster och framåt till höger, och rätta nedåt. Markera och Linjal finns i verktygsraden.

## 7. Handledaren ger aldrig svaret
- Den ställer sokratiska frågor och ger ledtrådar, en eller två korta anteckningar åt gången.
- Elevens skrift, uppgiften och handledarens anteckningar hålls isär (`meta.author`), så att handledaren aldrig tar sina egna tips för elevens lösning.
- Anteckningarna kan dämpas eller tas bort.

## 8. Enkelt före fler val
- Allt går att ångra. Det som raderas går att hämta tillbaka (Drive-papperskorgen i artefakten).
- Blocken sparas på ett ställe per version, automatiskt. Eleven ska inte behöva tänka på att spara.

## 9. Hennes hårdvara
- Chromebook med penna (surfplatteläge och liggande), iPad med Apple Pencil, och mus och styrplatta.
- Allt ska gå med penna och fingrar, och allt ska gå med mus och tangentbord.

## 10. Integritet
- API-nyckeln stannar i webbläsaren.
- Versionen utan Google och offlinefilen kontaktar aldrig Google.
- Inget skickas till handledaren förrän eleven trycker Fråga.

## 11. Spara det som behövs för att kunna spela upp
- Varje penndrag sparas med tid för varje punkt, och suddade drag sparas med när de suddades. Det kan inte läggas till i efterhand, så det sparas från början.
- Formatet är kompakt (version 2, se README, *Filformat*), och äldre block går alltid att öppna.

## 12. Ett explanogram förklarar, det återger inte
- Uppspelningen visar bara det som står kvar på sidan: inga suddningar, omtag eller misstag.
- Ordningen är logisk, inte nödvändigtvis den skrivna. Handledaren föreslår, eleven putsar med pilar eller en kommentar, och ingenting behöver skrivas om.
- Hennes egen handstil i rörelse, med korta jämna pauser i stället för de verkliga.
- En enda ordning per sida och en knapp (▶), inget val mellan "verklig" och "AI".

## Att göra (beslutat, inte byggt)
- **Dela explanogram.** Som video eller länk, och vem som gör och tittar (eleven, förälder, lärare). Utreds.
- **Text och LaTeX i blocket.** Utöver bilder ska man kunna klistra in text och formler. Formatet får ett textelement (`text` eller `latex`). Handledarens anteckningar är redan text.
- **Öppen standard.**
  - W3C InkML är den enda öppna standarden för handskrift. Den kan bära tid per punkt men inte text eller bilder.
  - Themats eget format behålls som huvudformat.
  - En separat konverterare Themat ⇄ InkML byggs, så att handskriften kan tas med till andra program.
- **Generell lasso med egen meny.**
  - När något är inringat visas en meny för markeringen, med högst 8 symmetriska platser: fråga handledaren, tala in en fråga, förklara, radera, flytta, kopiera och färg.
  - Den ersätter den separata knappen *Fråga om markering*.
- **Röstinmatning.** Tala in en fråga, som sparas som text. Beslut om versionen utan Google (talet blir text hos Google eller Apple) tas senare.
- **Egna färgfavoriter:** de tre pennplatserna i snabbmenyn och färgmenyn blir favoriter som eleven väljer själv, med en färgväljare (RGB/HSV). Platserna ligger kvar.
