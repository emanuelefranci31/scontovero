// Avvisi Telegram: dopo la lettura del giorno, pubblica sul canale i prodotti
// il cui prezzo di oggi è sotto il minimo dei 30 giorni precedenti.
// Uso: node scraper/avvisi.mjs [--prova]
//   Variabili: TELEGRAM_TOKEN (token del bot), TELEGRAM_CHAT (es. @scontovero_avvisi).
//   Senza variabili, o con --prova, stampa i messaggi e non invia nulla.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = (process.env.SITE_URL || "https://scontovero.netlify.app").replace(/\/$/, "");
const TOKEN = (process.env.TELEGRAM_TOKEN || "").trim();
const CHAT = (process.env.TELEGRAM_CHAT || "").trim();
const DRY = process.argv.includes("--prova") || !TOKEN || !CHAT;
const MIN_CALO = 0.03;   // almeno -3% sul minimo precedente
const MAX_AL_GIORNO = 10; // per non intasare il canale
const GIORNI = 30;
const MIN_STORICO = 7;     // giorni minimi di storico prima di avvisare

const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return d; } };
const dayMs = 86400e3;
const toDate = (s) => new Date(s + "T00:00:00Z");
const eur = (n) => n.toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// Calcola il calo di oggi rispetto ai 30 giorni prima. Esportata per i test.
export function calo(punti, giorno) {
  const pts = (punti || []).filter((x) => x && x.d && x.p > 0).sort((a, b) => (a.d < b.d ? -1 : 1));
  const oggi = pts[pts.length - 1];
  if (!oggi || oggi.d !== giorno) return null; // non letto oggi
  const inizio = new Date(toDate(giorno) - GIORNI * dayMs);
  const prima = pts.slice(0, -1);
  if (!prima.length || toDate(giorno) - toDate(prima[0].d) < MIN_STORICO * dayMs) return null;
  // il prezzo valido all'inizio della finestra conta anche lui (il prezzo resta uguale finché non cambia)
  const dentro = prima.filter((x) => toDate(x.d) >= inizio);
  const allInizio = prima.filter((x) => toDate(x.d) < inizio).slice(-1);
  const finestra = [...allInizio, ...dentro];
  const min = Math.min(...finestra.map((x) => x.p));
  if (!(oggi.p < min * (1 - MIN_CALO))) return null;
  const dal = allInizio.length ? null : prima[0].d; // storico più corto di 30 giorni
  return { prezzo: oggi.p, min, pct: 1 - oggi.p / min, dal, barrato: oggi.b || null };
}

function messaggio(rec, c, tutti) {
  const altri = rec.ean ? tutti.filter((x) => x.ean === rec.ean && x.id !== rec.id && x.oggi) : [];
  const piuBasso = altri.length && altri.every((x) => x.oggi >= c.prezzo - 0.005);
  const righe = [
    `📉 <b>${esc(rec.nome)}</b>`,
    `${esc(rec.negozio)}: <b>${eur(c.prezzo)}</b>, -${Math.round(c.pct * 100)}% sul minimo precedente (${eur(c.min)})`,
    c.dal ? `Il prezzo più basso da quando lo seguiamo (${toDate(c.dal).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "UTC" })}).` : `Il prezzo più basso degli ultimi 30 giorni.`,
  ];
  if (altri.length && piuBasso) righe.push(`Il più basso tra ${altri.length + 1} negozi che seguiamo.`);
  righe.push(`${SITE}/#p=${encodeURIComponent(rec.id)}`);
  return righe.join("\n");
}

async function invia(testo, tentativo = 1) {
  if (!/^\d+:[\w-]{30,}$/.test(TOKEN)) throw new Error("TELEGRAM_TOKEN non ha il formato atteso (numero:codice): ricopialo da BotFather");
  let r;
  try {
    r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: CHAT, text: testo, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
  });
  } catch (e) {
    if (tentativo < 3) { await new Promise((ok) => setTimeout(ok, 5000)); return invia(testo, tentativo + 1); }
    throw new Error(`rete: ${e.cause?.code || e.cause?.message || e.message}`);
  }
  const j = await r.json().catch(() => ({}));
  if (!j.ok) {
    // diagnosi: a quale bot appartiene il token (lo username non è segreto)
    const me = await fetch(`https://api.telegram.org/bot${TOKEN}/getMe`).then((x) => x.json()).catch(() => ({}));
    throw new Error(`Telegram: ${j.description || r.status} · il token è del bot @${me.result?.username || "?"} · canale ${CHAT}`);
  }
}

const BENVENUTO = [
  "<b>Benvenuto su ScontoVero · Avvisi prezzi</b>",
  "",
  "Seguiamo ogni giorno i prezzi di Euronics, Unieuro ed Expert e ti scriviamo solo quando un prezzo scende davvero: almeno il 3% sotto il prezzo più basso dei 30 giorni prima.",
  "",
  "Niente sconti gonfiati, niente \"-50%\" su prezzi alzati la settimana prima. Al massimo qualche messaggio al giorno.",
  "",
  `Storico e verdetto di ogni prodotto: ${SITE}`,
].join("\n");

async function main() {
  if (process.argv.includes("--benvenuto")) {
    if (DRY) { console.log("(prova)\n" + BENVENUTO); return; }
    await invia(BENVENUTO); console.log("✓ messaggio di benvenuto pubblicato"); return;
  }
  const idx = await readJson(path.join(ROOT, "data", "index.json"), null);
  if (!idx) { console.log("Nessun indice dati: niente avvisi."); return; }
  const giorno = idx.giorno;
  const statoFile = path.join(ROOT, "data", "avvisi.json");
  const inviati = await readJson(statoFile, {});

  const tutti = idx.prodotti.map((r) => { const u = (r.punti || []).slice(-1)[0]; return { ...r, oggi: u && u.d === giorno ? u.p : null }; });
  const candidati = [];
  for (const rec of tutti) {
    const c = calo(rec.punti, giorno);
    if (!c) continue;
    const prec = inviati[rec.id];
    // già avvisato negli ultimi 30 giorni a un prezzo uguale o più basso: non ripetere
    if (prec && toDate(giorno) - toDate(prec.d) < GIORNI * dayMs && prec.p <= c.prezzo + 0.005) continue;
    // se un altro negozio che seguiamo costa già meno, l'avviso non serve
    const meno = rec.ean && tutti.find((x) => x.ean === rec.ean && x.id !== rec.id && x.oggi && x.oggi < c.prezzo - 0.005);
    if (meno) { console.log(`· ${rec.id}: calo, ma su ${meno.negozio} costa meno (${meno.oggi} €)`); continue; }
    candidati.push({ rec, c });
  }
  candidati.sort((a, b) => b.c.pct - a.c.pct);
  const scelti = candidati.slice(0, MAX_AL_GIORNO);
  console.log(`${candidati.length} cali sotto il minimo dei 30 giorni · ${scelti.length} avvisi${DRY ? " (prova: non inviati)" : ""}`);

  for (const { rec, c } of scelti) {
    const testo = messaggio(rec, c, tutti);
    if (DRY) { console.log("---\n" + testo); continue; }
    try { await invia(testo); inviati[rec.id] = { d: giorno, p: c.prezzo }; console.log(`✓ inviato ${rec.id}`); }
    catch (e) { console.log(`✗ ${rec.id}: ${e.message}`); }
    await new Promise((s) => setTimeout(s, 1500));
  }
  if (!DRY) await writeFile(statoFile, JSON.stringify(inviati, null, 1) + "\n");
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exitCode = 1; });
