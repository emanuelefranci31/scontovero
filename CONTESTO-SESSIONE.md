# ScontoVero — contesto ripreso dalla sessione cloud (30/11/2026)

Fonte: sessione condivisa "Open source sites con grafici dati" su claude.ai/code.

## Idea
Sito che verifica se uno sconto è vero, secondo la Direttiva Omnibus: lo sconto va calcolato sul
prezzo più basso dei 30 giorni prima della promo. Negozi italiani (MediaWorld, Unieuro, Zalando…).
Amazon escluso: i termini vietano lo scraping, servirebbe la PA-API da affiliati.
Ricavi: affiliazione più che banner. Nome "ScontoVero" provvisorio (verificare dominio e marchio).

## Cosa è stato costruito (nel cloud)
- `index.html`: sito in un solo file. Grafico a linee con la finestra 30 gg, il minimo di legge e il
  prezzo barrato. Verdetti ✅ vero / ⚠️ gonfiato / ❌ finto / dati insufficienti. Filtri, ricerca,
  "Verifica un'offerta", "Segnala un prodotto" (Netlify Forms, niente email), nessun cookie,
  modalità scura, layout mobile. Se non ci sono dati veri mostra gli esempi inventati.
- `extract.mjs`: estrae il prezzo da 4 formati (prezzo barrato compreso).
- `scrape.mjs`: legge i prodotti di `prodotti.json`, rispetta robots.txt, fa pause tra le richieste,
  usa uno User-Agent riconoscibile, registra gli errori e prosegue.
- `test.mjs`: test dell'estrazione.
- Workflow GitHub Actions (cartella nascosta `.github/`): lettura ogni giorno alle 06:17.
- Configurazione Netlify. I dati vivono su GitHub e il sito li legge da lì, così Netlify
  ripubblica solo quando cambia il sito (il piano free ha circa 20 deploy al mese).
- `README.md`: guida passo passo.
- Pacchetto: `scontovero.zip` (28,6 kB).

Testato solo su un negozio finto locale: il cloud non raggiungeva i siti veri.

## Passi rimasti
1. Repository pubblico `scontovero` su GitHub: l'utente dice di averlo creato.
2. Caricare i file, compresa la cartella `.github/`.  ← siamo qui
3. Inserire in `prodotti.json` gli URL (50–100 prodotti di 4–5 negozi).
4. Controllare in Actions quali negozi funzionano.
5. Collegare Netlify al repo e attivare i moduli.
6. Incollare in `index.html` l'URL dei dati su GitHub.

I verdetti arrivano dopo 30 giorni di storico: se parte questa settimana, è pronto per i saldi di gennaio.
