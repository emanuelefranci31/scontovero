# ScontoVero · regole del marchio

Scelto il 2/12/2026: direzione **"Lo scontrino in bianco e nero"**.

## Idea
Il marchio è solo inchiostro nero su carta, come uno scontrino. **L'unico colore del sito è il verdetto**:
rosso = finto, arancio = gonfiato, verde = vero, giallo = in verifica, grigio = nessuno sconto.
Se un elemento è colorato, deve dire qualcosa sul prezzo. Niente colori decorativi.

## Logo
- Simbolo: uno scontrino con la spunta, dentro un quadrato nero con angoli arrotondati (raggio 15 su 64).
  Su sfondo scuro il simbolo si inverte da solo (usa `var(--text)` e `var(--bg)`).
- Scritta: "ScontoVero" in Archivo 900, larghezza 88%, spaziatura -0.02em.
- A 16 px (scheda del browser) si toglie la riga in alto e la spunta diventa più spessa.
- File: `logo-512.png` (quadrato), `icona-180.png` (schermata Home di iPhone), favicon SVG dentro `index.html`.

## Colori
| Ruolo | Chiaro | Scuro |
|---|---|---|
| Carta (sfondo) | `#f5f5f1` | `#0f0f0e` |
| Superficie | `#ffffff` | `#191918` |
| Inchiostro (testo, bottoni, linea del prezzo) | `#161616` | `#f1f1ec` |
| Testo secondario | `#4a4a47` | `#c6c6c0` |
| Bordi | `#deded8` | `#30302e` |
| Verdetti | vero `#0aac23` · in verifica `#fbb315` · gonfiato `#f18a59` · finto `#dc3c3d` · nessuno `#8a8a8a` | uguali, con fondi scuri |

Il bottone principale è nero con testo bianco (in scuro: chiaro con testo nero).

## Caratteri
- **Archivo** (Omnibus-Type, licenza OFL): scritta, titoli, verdetti. Titolo principale 850, larghezza 84%.
- **JetBrains Mono** (licenza OFL): **solo per i numeri**: prezzi, date di aggiornamento, valori del grafico. È il "carattere da cassa".
- Testo normale: caratteri di sistema.
- I file stanno in `fonts/` e sono serviti dal sito stesso: nessuna richiesta a Google, nessun dato dei visitatori fuori.

## Componenti
- Riga prodotto: bordo sottile su tutti i lati, icona del verdetto a sinistra, verdetto come etichetta colorata tenue. Niente barre colorate sul lato.
- Grafico: prezzo = linea piena color inchiostro; prezzo barrato = tratteggio grigio; minimo 30 giorni = puntini.
- Anteprima link (`og.png`): titolo a sinistra, scontrino d'**esempio** a destra con timbro "FINTO".
- Niente animazioni, a parte i passaggi di colore al passaggio del mouse.

## Dove usarlo
Canale Telegram (immagine del canale: `logo-512.png`), social, eventuali adesivi o volantini: stesse regole.
