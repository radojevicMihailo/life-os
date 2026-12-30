# Life OS

Personal life tracker for tasks, habits, finances, training, meals, notes, goals and travel.

## Stack

- Next.js 16 (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- PostgreSQL 16 (local via Docker)
- Drizzle ORM
- Zod, date-fns
- Vitest

## Local dev

```bash
pnpm install
cp .env.example .env.local
# Set LIFE_OS_ACCESS_PASSWORD in .env.local to a unique value of at least 24 characters.
pnpm db:up         # starts Postgres in Docker on port 5433
pnpm db:migrate    # applies migrations
pnpm dev           # http://localhost:3000
```

## Scripts

- `pnpm dev` — Next.js dev server
- `pnpm build` / `pnpm start` — production build
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm lint` — ESLint
- `pnpm test` — Vitest
- `pnpm db:up` / `pnpm db:down` — start/stop Postgres
- `pnpm db:generate` — generate Drizzle migration from schema
- `pnpm db:migrate` — apply pending migrations
- `pnpm db:push` — sync schema without a migration file (dev only)
- `pnpm db:studio` — Drizzle Studio

## Modules

- **Tasks** (`app/(tasks)/...`) — tasks, projects, tags, recurring tasks. v1.

Future modules will live under their own route groups.

## Uvoz Garmin planova treninga

1. U [Garmin Connectu](https://connect.garmin.com/app/workouts) otvori sačuvani trening snage (Strength). Nezavisni Chrome dodatak [Share your Garmin Connect workout](https://chromewebstore.google.com/detail/share-your-garmin-connect/kdpolhnlnkengkmfncjdbfdehglepmff) dodaje dugme **Download** za preuzimanje JSON fajla.
2. U Life OS otvori **Aktivnosti → Planovi → Planovi treninga → Uvezi iz Garmina** (`/plans/workouts/garmin`). Izaberi do 20 fajlova ili nalepi JSON jednog plana. Uputstvo za kopiranje bez dodatka nalazi se pod **Nalepi JSON plana**.
3. Proveri serije i pauze. U **Katalogu vežbi** poveži drugačije nazive sa postojećim vežbama. Nove vežbe se dodaju pri čuvanju. Označi željene planove i sačuvaj ih.

Uvoz je ručan. Za isti Garmin ID ažuriranje moraš posebno da označiš. Time se menjaju naziv, uputstva i vežbe u postojećem planu, a ranije aktivnosti ostaju sačuvane. Bez Garmin ID-a duplikat naziva traži preimenovanje.

Uvoz podržava grupe sa zadatim brojem ponavljanja, težinu po seriji, beleške, ponavljanja, vreme i završetak na LAP. Za vežbu jednom rukom možeš u Garmin belešku upisati „8 po ruci“. Kada u Life OS beležiš rezultat sa uključenom opcijom **Po strani**, unesi broj za jednu ruku.

## Layout

```
app/(tasks)/        # task manager module
  tasks/            # task list + detail
  projects/         # projects + detail
  tags/             # tag management
  _actions/         # server actions per module
  _components/      # module-local components
components/ui/      # shadcn primitives
db/
  schema/tasks.ts   # Drizzle schema
  migrations/       # generated SQL migrations
lib/
  validation/       # Zod schemas (shared client + server)
  recurrence.ts     # pure nextOccurrence() — unit tested
  tasks-query.ts    # task list query helper
  task-sections.ts  # grouping helpers (Overdue / Today / Upcoming / No date)
  format.ts         # date + priority formatters
docs/superpowers/specs/  # design specs
```

## Notes

- Single-user application with password-based access. Set `LIFE_OS_ACCESS_PASSWORD` to a unique value of at least 24 characters.
- Postgres bound to `localhost:5433` to avoid clashing with other local Postgres instances.

## Finansije

- `/finance/planning` — jednokratni i ponavljajući prihodi/obaveze. Potvrda
  knjiži stvarni promet; povezivanje postojeće transakcije ne pravi novi promet.
  Preskakanje menja plan, a korekcija/brisanje povezanog knjiženja ažurira potvrdu.
- `/finance` — raspoloživ novac do sledećeg planiranog prihoda, uz odbitak
  rezervacija i obaveza bez duplog oduzimanja iste budžetske namene. Izbor
  uključenih računa je u finansijskim podešavanjima; potraživanja i investiciona
  gotovina podrazumevano nisu novac za svakodnevnu potrošnju.
- `/finance/budgets` — tempo, upozorenja, projekcija i prethodna tri meseca.
- `/finance/goals` — opcioni rok i potreban mesečni iznos štednje. Potraživanja
  su prikazana odvojeno; nepokrivene rezervacije ne daju obećanje finansiranja.
- `/finance/reports` — mesečni tokovi, stopa štednje i istorija neto imovine.
  Kupovine/prodaje investicija odvojene su od tržišnog i valutnog efekta.
  Nedostajući istorijski izvori daju prazninu, bez korišćenja budućih cena.
- Transakcije podržavaju pretragu opisa, filtere po nazivima i stabilnu paginaciju.

Za ove funkcije potrebne su dodatne migracije `0017` i `0018`, koje se primenjuju
postojećom komandom `pnpm db:migrate`. Planirane stavke se ne knjiže automatski;
nema novih servisa, dodatnih poziva provajderima ili bankarskog uvoza.

Finansijski integracioni testovi podrazumevano koriste Docker. Ako je dostupan
zaseban lokalni PostgreSQL server, može se zadati `FINANCE_TEST_POSTGRES_URL`
(npr. `postgresql://postgres@127.0.0.1:55439/postgres`). Svaki test paket tada
kreira i po završetku briše sopstvenu nasumično imenovanu `finance_test_*` bazu.
Ovu promenljivu ne usmeravati na aplikacionu bazu.

## Svakodnevni rad

- **Danas** prikazuje tri prioritetna zadatka, današnji plan, rutine, navike i finansijske ciljeve. Paneli se učitavaju nezavisno. Zadatke i navike možeš menjati direktno iz pregleda.
- **⌘K / Ctrl+K** otvara pretragu ekrana, zadataka, projekata i kompletnog sadržaja beležaka. `?` prikazuje pomoć za tastaturu.
- Zadaci i beleške pretražuju se na serveru i prikazuju u ograničenim stranicama; filteri ostaju sačuvani u URL-u.
- Beleške i tekst proizvoda automatski se čuvaju. Ako upis ne uspe, dostupan je ponovni pokušaj. Nesačuvani nacrti na istom uređaju nude izričitu obnovu ili odbacivanje. Oporavak posle zatvaranja zahteva dostupno lokalno skladište browsera. Nepotvrđeno dodavanje proizvoda ponavlja se ručno, jer je moguće da je prvi zahtev ipak stigao do servera.
- **Podešavanja → Izgled i brzi pristup** bira gustinu prikaza i do tri omiljene oblasti u donjoj mobilnoj navigaciji. Izbor je lokalni za uređaj.
- Investicije prvo prikazuju portfolio; forme se otvaraju u sklopivim odeljcima koji zadržavaju započeti unos.

Za ponovljivo lokalno merenje pokreni `scripts/measure-pages.mjs` uz `LIFE_OS_MEASURE_URL` i `LIFE_OS_MEASURE_PASSWORD` privremene testne aplikacije. Skripta prihvata samo lokalnu adresu i ispisuje vreme odgovora i veličinu HTML-a, bez sadržaja podataka. Ta merenja nisu zamena za produkciono merenje pod stvarnim opterećenjem.

## Navike

Za statuse je potrebna migracija `0022_habit_status.sql` koju primenjuje `pnpm db:migrate`. Postojeće navike zadržavaju datume, arhivu i evidencije.

Na stranici **Navike → Sve navike** upiši naziv i pritisni **Dodaj** ili Enter. Brzi unos podrazumevano pravi pauziranu dnevnu naviku. Možeš da uneseš više navika zaredom, pretražiš ih i filtriraš po statusu. Za poseban raspored ili brojčani cilj izaberi naziv navike ili **Nova navika**.

- **Aktivna** se prikazuje u dnevnom pregledu po svom rasporedu. Ako pri uređivanju odrediš budući datum početka, navika je **Zakazana** do tog datuma.
- **Pauzirana** se ne prikazuje među današnjim obavezama. Dani pauze ne računaju se kao propušteni. Upis koji si već napravio na dan pauze ostaje sačuvan.
- **Završena** odmah prestaje da se prati. Ako koristiš datum završetka, taj dan je još uključen u raspored.

Izborom **Aktivna** na spisku ponovo uključuješ naviku bez gubitka istorije. Ranije povezani koraci rutina ostaju sačuvani. Dok je navika neaktivna, možeš da preskočiš njen korak.

## Rutine

Pokreni `pnpm db:migrate` za migraciju `0021_routines.sql`. U **Rutine → Nova rutina** izaberi ili upiši deo dana, dodaj korake i odredi dane u nedelji. **Dodaj varijantu** otvara praznu rutinu za isti deo dana. Da bi krenuo od postojećih koraka, izaberi **⋯ → Dupliraj rutinu**.

U odeljku **Koraci** uključi **Odredi vreme početka** i upiši trajanja da vidiš okvirnu satnicu. Ako rutina počinje u 07:30, a prvi korak traje 10 minuta, drugi počinje oko 07:40. Promena redosleda ili trajanja odmah menja satnicu.

Na ekranu **Danas** odeljak **Rutine** prikazuje naziv, deo dana, vreme i status svake današnje rutine. Izaberi rutinu da otvoriš njen vodič u **Rutinama**. Strelica pored naslova vodi na spisak svih rutina. Linkovi iz istorije i podsetnika otvaraju vodič direktno.

Pre pokretanja ostavi **Stvarni početak** na **Sada** ili izaberi kada si danas krenuo po beogradskom vremenu. Vodič računa satnicu od tog trenutka i izostavlja preskočene korake. To važi i za **Samo obavezni**. Stvarni početak ostaje u istoriji, a plan za naredne dane se ne menja.

U polje **Svrha rutine** možeš da upišeš cilj ili svoja razmišljanja. Vodič ih prikazuje pre početka, a tokom rutine možeš ponovo da ih otvoriš. Polje **Minuta** slobodno ostavi prazno za korake poput odlaganja telefona. Vodič sabira samo upisana trajanja. Korak bez trajanja može biti obavezan ili opcioni.

- **Postavi kao aktivnu** bira podrazumevanu rutinu za taj deo dana. Ostale varijante ostaju sačuvane. Ako se aktivna rutina ne izvodi tog dana, drugu možeš izabrati ručno.
- **Izmeni rutinu** menja sačuvanu svrhu, korake i raspored. Vodič za započetu ili posebno izabranu rutinu koristi svoju kopiju do kraja dana.
- **Samo danas** bira drugu varijantu. Svaka varijanta pamti sopstveni napredak. Dnevni izbor ističe u ponoć po vremenu u Beogradu.
- Iz **Istorije rutina** možeš da otvoriš vodič ili uređivanje za danas izabranu varijantu.
- **Promeni samo za danas** menja naziv, svrhu i sve korake, čak i kad završiš rutinu. Pre pokretanja možeš da podesiš planirani početak i podsetnik, a kasnije da ispraviš stvarni početak. Promena vrste ili veze koraka vraća ga među nezavršene.
- U vodiču otvori **Svi koraci** i izaberi **Vrati** uz urađen ili preskočen korak. Ostali koraci zadržavaju svoje oznake.
- **Kreni ispočetka** uz potvrdu briše vreme početka i sve oznake u današnjoj varijanti. Današnje izmene koraka ostaju. Rutina se ponovo prikazuje u istoriji kad je pokreneš. Raniji dani i sačuvani šablon ostaju isti.

**Samo obavezni** preskače preostale opcione korake. **Pomeri na kraj** ostavlja korak za kasnije u istoj rutini. U istoriji su urađeni, preskočeni i nezavršeni koraci odvojeni.

U odeljku **Koraci** izaberi **Dodaj naviku** ili **Poveži naviku** na postojećem običnom koraku. Izaberi aktivnu naviku i sačuvaj rutinu. U vodiču pritisni **Gotovo i upiši naviku** da označiš korak i zabeležiš naviku za danas. **Preskoči** ne upisuje naviku. Upis van uobičajenog rasporeda vidi se u **Navikama** i na ekranu **Danas**, a niz i procenat se i dalje računaju po rasporedu.

Za brojčanu naviku izaberi **Ispuni dnevni cilj** ili **Dodaj jedno ponavljanje**. Nove veze podrazumevano popunjavaju dnevni cilj i čuvaju veći već upisani broj. Ranije povezani koraci i dalje dodaju jedno ponavljanje dok ne promeniš podešavanje.

Potvrda povezanog koraka može i da završi zadatak ili upiše obrok iz šablona. Vraćanje koraka, uklanjanje i restart čuvaju upise u Navikama, Zadacima i Ishrani. Ponovna potvrda istog koraka sa istom vezom u današnjoj varijanti neće ih duplirati.

Za trening se otvara izabrani plan u obrascu za beleženje rezultata. Kad pokreneš Pomodoro, tajmer koristi trajanje koraka ili uobičajeno trajanje rada iz tvojih podešavanja ako su minuti prazni. Ako uključiš podsetnik uz zakazanu rutinu, postojeći Web Push šalje obaveštenje deset minuta pre početka na uređajima sa uključenim notifikacijama.

Za proveru na zasebnom lokalnom PostgreSQL serveru sa dozvolom za kreiranje baze postavi `DATABASE_URL` i pokreni `node --conditions=react-server --import tsx tests/routines/store-smoke.mts`. Test kreira privremenu bazu i po završetku je briše. Testove iz `tests/e2e/routines.spec.ts` pokreći protiv testne aplikacije sa privremenim podacima.
