# ScontoVero · regole del marchio

Scelto il 2/12/2026: direzione **"Lo scontrino in bianco e nero"**.

## Idea
Il marchio è solo inchiostro nero su carta, come uno scontrino. **L'unico colore del sito è il verdetto**:
rosso = finto, arancio = gonfiato, verde = vero, giallo = in verifica, grigio = nessuno sconto.
Se un elemento è colorato, deve dire qualcosa sul prezzo. Niente colori decorativi.

## Logo
Rifatto il 2/12/2026 partendo da una proposta generata dall'utente: **lo scontrino è il logo**.
- **Logo completo** (`brand/logo-completo.svg`, versione scura `-scuro`): scontrino con bordo strappato, "SCONTO VERO",
  prezzo barrato in rosso (49,99 €), prezzo vero con la spunta (39,99 €) e freccia verso il basso.
  Per anteprime, social, volantini: mai sotto i 100 px di larghezza, altrimenti le scritte non si leggono.
- **Simbolo** (`brand/simbolo.svg`): lo stesso scontrino senza scritte: riga in alto, riga del prezzo barrata in rosso, spunta.
  Per intestazione del sito, icona, immagine del canale. `brand/simbolo-16.svg` è la versione rinforzata per la scheda del browser.
- **Orizzontale** (`brand/logo-orizzontale.svg`, `-scuro`): simbolo + "ScontoVero" in Archivo 900 stretto.
- Le scritte nei file SVG sono già convertite in tracciati: si vedono uguali anche senza il carattere installato.
- Il rosso nel logo è il prezzo barrato, cioè lo sconto da verificare: resta coerente con la regola "il colore è il verdetto".
- PNG pronti: `icona-180.png` (iPhone), `logo-512.png` e `brand/telegram-640.png` (immagine del canale), `og.png` (anteprima dei link).
- I file si rigenerano con lo script `logo.py` (fontTools), se serve cambiare qualcosa.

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
- Anteprima link (`og.png`): logo orizzontale e titolo a sinistra, logo completo a destra.
- Niente animazioni, a parte i passaggi di colore al passaggio del mouse.

## Dove usarlo
Canale Telegram (immagine del canale: `logo-512.png`), social, eventuali adesivi o volantini: stesse regole.
