# Solivra — document de produs și plan de implementare

## Scopul aplicației

Solivra urmărește facturile trimise și primite prin RO e-Factura pentru una sau mai multe entități identificate prin CUI. Utilizatorii aprobați primesc notificări despre facturile noi, le revizuiesc și păstrează în arhivă documentele acceptate. Aplicația va permite și consultarea facturilor prin API și MCP, precum și generarea de PDF-uri pentru tipărire.

Prima versiune este **single-tenant** și pornește de la aproximativ doi utilizatori, fără o limită de doi în aplicație. Toți utilizatorii aprobați văd aceleași entități și facturi. Fiecare entitate poate folosi conexiunea ANAF a unui alt administrator.

## Punctul de plecare

Păstrăm proiectul SvelteKit cu TypeScript, Bun, shadcn-svelte, Better Auth și Cloudflare Workers. Prototipul are deja autentificarea, o PWA de bază, conectarea la ANAF cu certificat, listarea mesajelor e-Factura, descărcarea și interpretarea ZIP-urilor, importul facturilor și sincronizarea manuală a CUI-urilor urmărite. Există și infrastructura de bază pentru Web Push. [Funcționalitățile și configurarea prototipului](README.md)

Prototipul asocia CUI-urile urmărite și facturile importate contului care le-a adăugat sau le-a importat. Din etapa 2, importurile din aplicație sunt legate de entitatea comună, iar fiecare entitate păstrează asocierea cu propria conexiune ANAF. Datele experimentale rămân în baza locală, în afara listelor comune. [Schema entităților](src/lib/server/db/entity.schema.ts) · [Schema facturilor](src/lib/server/db/invoice.schema.ts)

## Interfață și PWA

- Păstrăm paleta, stilul shadcn-svelte și structura sidebarului. Refacem meniul și conținutul principal în jurul fluxului de lucru al aplicației.
- Propunere de navigare: **De revizuit**, **Arhivă**, **Entități**, **Cont** și **Utilizatori**. Secțiunea **Utilizatori** este rezervată administratorilor. În listele de facturi folosim filtre după CUI și direcție, primite sau trimise.
- Proiectăm pentru utilizarea pe telefon ca PWA instalată, estimată la cel puțin jumătate din utilizare. Lista, detaliile, filtrele și acțiunile de acceptare sau refuz trebuie să funcționeze fără derulare orizontală. Pe mobil, meniul se deschide la cerere și acțiunile sunt ușor de folosit prin atingere.
- Verificăm parcursul principal în PWA instalată și în browser, pe telefon și desktop: deschiderea unei notificări, consultarea unei facturi, decizia și regăsirea documentului în arhivă. PWA poate afișa pagina offline pentru lipsa conexiunii. Facturile și răspunsurile private rămân accesibile prin cereri autorizate la server.

## Conturi, roluri și aprobare

| Cine              | Acces în Solivra                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Cont în așteptare | Vede starea aprobării. Paginile și endpointurile cu date private cer aprobarea contului.                                              |
| `user` aprobat    | Consultă toate entitățile și facturile. Poate accepta sau refuza facturi în perioada de revizuire.                                    |
| `admin` aprobat   | Are și drepturile de `user`. Aprobă și administrează conturi, adaugă entități și gestionează conexiunile ANAF necesare sincronizării. |

Folosim pluginul **Admin** din Better Auth pentru roluri și administrarea utilizatorilor. Aprobarea este o stare distinctă de rol și se verifică pe server la accesul la datele aplicației. Un cont nou pornește în așteptare. Definim cum este desemnat primul administrator aprobat înainte de lansare.

## Entități și conexiuni ANAF

1. Administratorul introduce CUI-ul. Solivra îl validează și îl caută prin serviciul ANAF de date după CUI, apoi afișează datele entității găsite.
2. Solivra încearcă să folosească autorizarea OAuth e-Factura a administratorului. Dacă aceasta lipsește sau trebuie refăcută, administratorul parcurge fluxul ANAF existent, cu certificat.
3. Solivra verifică explicit că autorizarea e-Factura permite accesul la CUI. Un răspuns valid cu zero mesaje confirmă accesul la fel ca o listă cu rezultate. O eroare de autorizare împiedică activarea urmăririi.
4. După verificare, salvăm entitatea și asocierea dintre CUI și conexiunea ANAF, cu mediul ANAF aferent. Tokenurile rămân criptate în conexiune, astfel încât reînnoirea lor să nu schimbe asocierea. Un administrator poate autoriza mai multe CUI-uri, iar administratori diferiți își pot folosi propriile conexiuni pentru entitățile pe care le adaugă.
5. Sincronizarea folosește conexiunea asociată chiar și când administratorul nu este conectat la Solivra. Dacă autorizarea expiră definitiv sau pierde accesul la CUI, interfața arată că este necesară reconectarea. Facturile deja păstrate rămân accesibile utilizatorilor aprobați.

## Sincronizare și notificări

- Sincronizăm manual sau automat toate facturile trimise și primite pe care e-Factura le pune la dispoziție pentru entitățile urmărite. Ambele declanșări folosesc aceeași logică de sincronizare. Cloudflare Cron Triggers apelează handlerul `scheduled` integrat cu `@oselvar/sveltekit-add-worker-exports` la începutul fiecărei ore pentru ANAF și zilnic la 03:15 UTC pentru curățarea facturilor expirate. Verificarea ANAF procesează entitățile pe rând și se oprește dacă ANAF limitează cererile sau este indisponibil. [Documentația pluginului](https://github.com/oselvar/sveltekit-add-worker-exports#scheduled-queue-email-tail-handlers)
- Imediat ce adăugăm o entitate și verificăm accesul la CUI, pornim automat importul inițial. Acoperim întreaga perioadă de istoric pe care ANAF o pune la dispoziție prin RO e-Factura în mediul folosit. Parcurgem toate paginile și importăm în **De revizuit** toate facturile trimise și primite disponibile în acea perioadă. Sincronizările ulterioare continuă de la ultima scanare finalizată cu succes.
- Pentru fiecare CUI urmărit, evidențiem progresul scanării, ultima citire terminată cu succes și mesajele ANAF deja procesate. Continuăm importurile întrerupte și reluăm eșecurile temporare. O rulare repetată sau suprapusă cu alta păstrează un singur import pe mesaj, CUI și mediu ANAF.
- Abonarea la **Web Push** se face din **Cont**, per utilizator și dispozitiv. După importul inițial, rularea orară grupează facturile noi care încă așteaptă revizuirea. Notificarea afișează doar numărul lor și deschide **De revizuit**.

## Revizuire și arhivă

| Stare       | Ce se întâmplă cu factura                                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| De revizuit | Este importată în spațiul temporar pentru o perioadă de **60 de zile**. Orice utilizator aprobat o poate consulta, accepta sau refuza în acest interval. |
| Acceptată   | Este păstrată permanent în arhiva Solivra, împreună cu documentul original primit de la ANAF și datele extrase pentru consultare.                        |
| Refuzată    | Ștergem documentul temporar și datele extrase din el.                                                                                                    |
| Expirată    | Dacă trec cele 60 de zile fără o decizie, documentul temporar și datele extrase sunt șterse automat.                                                     |

Termenul curge din momentul importului în Solivra. Pentru facturile comune existente, fără dată de import, termenul curge de la migrare. Folosim D1 pentru stări și datele extrase, iar R2 pentru documentele temporare și arhivate. Acceptarea și refuzul sunt decizii interne Solivra. Dacă doi utilizatori decid în același timp, se aplică prima decizie salvată și amândoi pot vedea rezultatul final.

După refuz sau expirare, păstrăm identificatorul tehnic minim al mesajului procesat, suficient pentru a evita reimportul și o nouă notificare la următoarea sincronizare. Ștergerea fișierului poate fi reluată în caz de eroare, iar curățarea temporară protejează documentele acceptate.

## API, MCP și PDF

- **API cu OAuth.** Aplicațiile externe autorizate de Solivra pot lista și filtra facturi și consulta detaliile lor. Definim permisiunea de citire și cum se acordă și se revocă accesul pentru fiecare integrare. Autorizarea este emisă pentru acces la Solivra, separat de conexiunile OAuth folosite de Solivra către ANAF.
- **Server MCP.** Un agent autorizat poate căuta facturi și consulta detalii prin instrumente de citire. MCP și API folosesc aceleași reguli de acces și aceeași logică de consultare. Pentru prima versiune a integrărilor, propunerea este să expunem arhiva acceptată și să păstrăm revizuirea în aplicație.
- **PDF pentru tipărire.** Utilizatorii aprobați pot descărca un PDF A4 din detaliile unei facturi de revizuit sau arhivate. Solivra folosește XML-ul din ZIP-ul original, cu părțile, pozițiile, moneda și totalurile declarate. Tabelul își repetă antetul pe paginile următoare. ZIP-ul original rămâne disponibil separat.

## Ordinea de implementare

1. **Accesul în aplicație.** Adăugăm Better Auth Admin, aprobarea conturilor și administrarea utilizatorilor în interfață. Verificăm cu un administrator și un utilizator că accesul începe doar după aprobare, inclusiv pentru accesul direct la rute și descărcări.
2. **Entitățile comune.** Mutăm CUI-urile urmărite și evidența facturilor la nivelul entității, legăm fiecare CUI de conexiunea ANAF verificată și introducem formularul de adăugare după CUI. Pentru datele experimentale pornim cu un import nou la adăugarea CUI-ului. Verificăm aceeași vizibilitate pentru ambele roluri și dreptul fiecărui administrator de a adăuga cu propria conexiune.
3. **Fluxul complet de revizuire.** Refacem meniul și ecranele **De revizuit**, **Arhivă** și **Entități**. Legăm importul inițial și sincronizarea manuală de importul temporar, acceptare, refuz și expirare. Verificăm că importul unei entități noi acoperă întreaga perioadă disponibilă și preia facturile din ambele direcții, inclusiv de pe ultima pagină. Verificăm fluxul pe telefon și desktop, inclusiv decizii simultane și sincronizări repetate.
4. **Sincronizare automată și push.** Integrăm cronul pentru scanare și curățare, apoi abonarea Web Push și notificările pentru facturi noi. Testăm handlerul programat în buildul Worker și verificăm pe o PWA instalată că o factură nouă poate fi deschisă din notificare. Repetăm aceeași scanare pentru a verifica deduplicarea.
5. **PDF.** Adăugăm generarea din detaliile facturii și verificăm tipărirea cu documente pe mai multe pagini, totaluri și diacritice.
6. **API și MCP.** Implementăm autorizarea OAuth și operațiile de citire ale API-ului, apoi serverul MCP peste aceleași reguli. Verificăm accesul acordat, revocat și cererile fără autorizare, folosind câte un client API și MCP.

## Decizii de confirmat înaintea etapelor relevante

- În etapa 2, administratorii pot porni sincronizarea manuală. Dacă administratorul a cărui conexiune este asociată își pierde accesul la Solivra, sincronizarea se oprește, iar facturile deja importate rămân vizibile. Rămâne de definit preluarea conexiunii de către un alt administrator după verificarea accesului la acel CUI.
- Ce stări de facturi expunem prin API și MCP și cum se acordă accesul fiecărei aplicații sau fiecărui agent.
