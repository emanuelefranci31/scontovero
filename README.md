# ScontoVero

Sito che verifica se uno sconto è vero, secondo la regola Omnibus: lo sconto va calcolato sul **prezzo più basso dei 30 giorni prima della promozione**.

## Come funziona il sistema

```
 Ogni mattina (05:17 UTC)                       Sempre online
┌──────────────────────────┐   salva i dati   ┌──────────────────────────┐
│ GitHub Actions           │ ───────────────▶ │ Repository GitHub        │
│ legge i prezzi delle     │                  │ data/index.json          │
│ pagine in prodotti.json  │                  └────────────┬─────────────┘
└──────────────────────────┘                               │ il sito legge i dati
                                                ┌──────────▼─────────────┐
                                                │ Sito su Netlify        │
                                                │ (index.html)           │
                                                └────────────────────────┘
```

- **Costo: 0 €.** GitHub Actions è gratis per i repository pubblici. Netlify ripubblica il sito solo quando cambia il sito, non quando arrivano i dati del giorno: il piano gratuito consente circa 20 pubblicazioni al mese.
- **Nessun server da gestire** e nessun database.

| File | A cosa serve |
|---|---|
| `index.html` | Il sito (unico file) |
| `prodotti.json` | **L'elenco dei prodotti da seguire: è l'unico file da modificare** |
| `scraper/` | Il programma che legge i prezzi (`scrape.mjs`), l'estrazione (`extract.mjs`), i test (`test.mjs`) |
| `.github/workflows/lettura-prezzi.yml` | Il timer giornaliero |
| `data/` | I dati raccolti, scritti in automatico: non toccarli a mano |
| `netlify.toml` | Le impostazioni di Netlify |

---

## Guida alla messa online (circa 30 minuti)

### Passo 1 – Crea il repository su GitHub
1. Crea un account su https://github.com (se non l'hai già).
2. In alto a destra: **+ → New repository**.
3. Nome: `scontovero`. Visibilità: **Public** (gratis e coerente con l'open source). Non aggiungere README.
4. **Create repository**.

### Passo 2 – Carica i file
**Strada A (più semplice):** collega GitHub a Claude e chiedi a Claude di caricare il progetto nel repository. Lo fa lui, file nascosti compresi.

**Strada B (a mano, dal computer):**
1. Nella pagina del repository vuoto: **uploading an existing file**.
2. Trascina **tutti i file e le cartelle** del progetto, poi **Commit changes**.
3. ⚠️ La cartella `.github` è nascosta e spesso non viene caricata. Controlla che esista. Se manca: **Add file → Create new file**, scrivi come nome `.github/workflows/lettura-prezzi.yml`, incolla il contenuto del file e salva con **Commit**.

### Passo 3 – Aggiungi i prodotti da seguire
1. Su GitHub apri `prodotti.json` e clicca la **matita** (Edit).
2. Sostituisci l'esempio con i prodotti veri, uno per blocco:
   ```json
   {
    "prodotti": [
     { "id": "friggitrice-marca-x", "nome": "Friggitrice Marca X 5L", "negozio": "Negozio 1", "categoria": "Cucina", "url": "https://www.negozio1.it/prodotto/12345" },
     { "id": "tv-marca-y-55", "nome": "TV Marca Y 55\"", "negozio": "Negozio 2", "categoria": "TV", "url": "https://www.negozio2.it/p/67890" }
    ]
   }
   ```
   - `id`: solo lettere minuscole, numeri e trattini. **Non cambiarlo più**, perché lo storico è legato a lui.
   - Attenzione alle virgole: tra un blocco e l'altro sì, dopo l'ultimo no.
3. **Commit changes**: la prima lettura parte da sola entro un minuto.

### Passo 4 – Controlla che la lettura funzioni
1. Apri la scheda **Actions** del repository e poi l'ultima esecuzione **"Lettura prezzi giornaliera"**.
2. Nel passaggio **Leggi i prezzi** vedi una riga per ogni prodotto:
   - `✓ friggitrice-marca-x  79.9 € (barrato 119.9 €) [json-ld]` → funziona
   - `✗ ... HTTP 403 (bloccato dal sito)` → quel negozio blocca i lettori automatici. Tienilo spento (`"attivo": false`) e scegline un altro.
   - `✗ ... prezzo non trovato nella pagina` → la pagina non contiene il prezzo in un formato standard. Si può aggiungere una regola su misura (`regexPrezzo`): chiedi a Claude, incollando l'indirizzo della pagina.
3. Per far ripartire una lettura a mano: **Actions → Lettura prezzi giornaliera → Run workflow**.

Se il passaggio "Salva i dati" fallisce con un errore di permessi: **Settings → Actions → General → Workflow permissions → Read and write permissions → Save**.

### Passo 5 – Pubblica il sito su Netlify
1. Su https://app.netlify.com scegli **Add new project → Import an existing project → GitHub** e seleziona `scontovero`.
2. Lascia vuoto il comando di build e metti come cartella di pubblicazione `.` (sono già indicati in `netlify.toml`). Poi **Deploy**.
3. **Project configuration → Forms → Enable form detection**, poi ripubblica una volta (**Deploys → Trigger deploy**). Serve al modulo "Segnala un prodotto". Le segnalazioni arrivano nella sezione **Forms** di Netlify.
4. Facoltativo: **Domain management** per un nome di dominio vostro.

### Passo 6 – Collega il sito ai dati giornalieri
1. Su GitHub apri `index.html` → matita.
2. Cerca la riga `<meta name="sv-dati" content="">` e inserisci l'indirizzo dei dati, sostituendo NOME-UTENTE con il tuo:
   ```html
   <meta name="sv-dati" content="https://raw.githubusercontent.com/NOME-UTENTE/scontovero/main/data/index.json">
   ```
3. **Commit**: Netlify ripubblica il sito. Da questo momento i dati nuovi compaiono ogni mattina senza ripubblicare il sito.

### Passo 7 – Uso quotidiano
- **Non devi fare niente**: ogni mattina i prezzi vengono letti e il sito si aggiorna.
- Per vedere quali letture sono fallite: `data/stato.json`, oppure la scheda Actions.
- Se una lettura fallisce del tutto, GitHub ti manda una mail.
- Per aggiungere prodotti: modifica `prodotti.json` (Passo 3).

---

## Cosa aspettarsi (onestamente)
- **I verdetti arrivano dopo 30 giorni.** La regola guarda i 30 giorni prima della promo: fino ad allora i prodotti risultano "Storico in costruzione". Se partite adesso, avrete lo storico pronto per i saldi di gennaio.
- **Alcuni negozi bloccano i lettori automatici**, soprattutto le grandi catene con sistemi anti-bot. Il primo giro di lettura dirà quali funzionano.
- **Il prezzo barrato** viene letto solo se il negozio lo pubblica nei dati della pagina. Altrimenti il sito mostra il ribasso reale rispetto al minimo dei 30 giorni.
- **Amazon:** i suoi termini vietano la lettura automatica. Per Amazon serve l'API ufficiale del programma di affiliazione (Product Advertising API): è un passo successivo, da fare quando avrete l'account affiliato con vendite attive.

## Regole di buona condotta (già nel codice)
- Rispetta `robots.txt`, si presenta come `ScontoVeroBot` e attende alcuni secondi tra due richieste allo stesso sito.
- Una sola lettura al giorno per prodotto, solo pagine pubbliche.
- Salva solo prezzo, prezzo barrato e disponibilità: niente testi, foto o recensioni dei negozi.
- Il sito non usa cookie né tracciamento.

Non è una consulenza legale: prima del lancio pubblico è consigliabile un'ora con un avvocato esperto di diritto digitale (diritto sui database, termini d'uso dei negozi).

## Comandi per chi sviluppa
```bash
node scraper/test.mjs                    # test dell'estrazione
node scraper/scrape.mjs --prova          # legge e stampa, senza salvare
node scraper/scrape.mjs --solo id1,id2   # legge solo alcuni prodotti
```
Richiede Node 20 o superiore, nessuna dipendenza da installare.

## Avvisi su Telegram (`scraper/avvisi.mjs`)
Dopo la lettura del giorno pubblica sul canale i prodotti scesi almeno del 3% sotto il minimo dei 30 giorni precedenti
(serve almeno una settimana di storico; niente avviso se un altro negozio che seguiamo costa già meno; massimo 10 al giorno).
1. Su Telegram apri @BotFather, comando `/newbot`, e copia il token.
2. Crea un canale pubblico (es. `@scontovero_avvisi`) e aggiungi il bot come amministratore.
3. Su GitHub: Settings → Secrets and variables → Actions → **Secrets**: `TELEGRAM_TOKEN` = token;
   scheda **Variables**: `TELEGRAM_CHAT` = `@nome_del_canale`.
Prova locale senza inviare: `node scraper/avvisi.mjs --prova`. Gli avvisi già inviati sono in `data/avvisi.json`.

## Feed delle affiliazioni (`scraper/feed.mjs`)
Legge i listini che i negozi danno agli affiliati (Awin, Create-a-Feed, formato CSV) e registra il prezzo
dei prodotti che seguiamo già, abbinandoli per codice EAN. È il modo legale per aggiungere negozi che non si possono leggere
dalle pagine (es. MediaWorld).
1. In Awin: Toolbox → Create-a-Feed, lingua italiana, scegli il feed del negozio, colonne almeno
   `product_name, search_price, product_price_old, ean, product_GTIN, merchant_deep_link, in_stock`, formato CSV, compressione gzip.
2. Copia l'URL generato (contiene la tua chiave: non pubblicarlo).
3. Su GitHub, Secret `AWIN_FEEDS`, una riga per negozio: `MediaWorld=https://productdata.awin.com/...`
Prova locale con un file: `node scraper/feed.mjs --prova --file feed.csv.gz --negozio MediaWorld`.
