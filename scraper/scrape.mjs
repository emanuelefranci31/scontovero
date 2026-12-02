// Lettura giornaliera dei prezzi. Uso: node scraper/scrape.mjs [--solo id1,id2] [--prova]
//   --prova  legge le pagine e stampa il risultato senza salvare nulla
// Nessuna dipendenza esterna: richiede Node 20 o superiore.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extract, robotsAllows } from "./extract.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const PROD_DIR = path.join(DATA, "prodotti");
const args = process.argv.slice(2);
const DRY = args.includes("--prova");
const ONLY = (() => { const i = args.indexOf("--solo"); return i > -1 ? new Set(String(args[i + 1] || "").split(",")) : null; })();

const BOT = "ScontoVeroBot";
const UA = process.env.SCRAPER_UA || `Mozilla/5.0 (compatible; ${BOT}/1.0; +${process.env.SITE_URL || "https://scontovero.netlify.app"}/#bot)`;
const MIN_DELAY = +(process.env.SCRAPER_DELAY_MS || 4000);
const TIMEOUT = 25000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// data del giorno in ora italiana
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; }
}

async function get(url) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal, redirect: "follow",
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml", "Accept-Language": "it-IT,it;q=0.9" },
    });
    return { status: res.status, text: await res.text() };
  } finally { clearTimeout(t); }
}

const robotsCache = new Map();
async function allowed(url) {
  const u = new URL(url);
  if (!robotsCache.has(u.origin)) {
    let fn = () => true;
    try {
      const r = await get(u.origin + "/robots.txt");
      if (r.status === 200) fn = robotsAllows(r.text, BOT);
      else if (r.status === 401 || r.status === 403) fn = () => false; // accesso vietato a tutto il sito
    } catch { /* robots.txt irraggiungibile: si procede */ }
    robotsCache.set(u.origin, fn);
  }
  return robotsCache.get(u.origin)(u.pathname + u.search);
}

const lastHit = new Map();
async function politeWait(url) {
  const host = new URL(url).host;
  const wait = (lastHit.get(host) || 0) + MIN_DELAY + Math.random() * 2000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

async function readProduct(p) {
  if (!(await allowed(p.url))) return { ok: false, errore: "robots.txt non permette la lettura" };
  let lastErr = "";
  for (let tentativo = 1; tentativo <= 2; tentativo++) {
    await politeWait(p.url);
    try {
      const r = await get(p.url);
      if (r.status === 404 || r.status === 410) return { ok: false, errore: `pagina non trovata (HTTP ${r.status})` };
      if (r.status >= 400) { lastErr = `HTTP ${r.status}${r.status === 403 || r.status === 429 ? " (bloccato dal sito)" : ""}`; continue; }
      const x = extract(r.text, p);
      if (!x) { lastErr = "prezzo non trovato nella pagina"; break; }
      return { ok: true, ...x };
    } catch (e) { lastErr = e.name === "AbortError" ? "timeout" : String(e.message || e); }
    await sleep(5000);
  }
  return { ok: false, errore: lastErr };
}

async function main() {
  const cfg = await readJson(path.join(ROOT, "prodotti.json"), { prodotti: [] });
  const list = (cfg.prodotti || [])
    .filter((p) => p && p.url && p.attivo !== false)
    .map((p) => ({ ...p, id: p.id || slug(p.nome || new URL(p.url).pathname) }))
    .filter((p) => !ONLY || ONLY.has(p.id));

  const ids = new Set();
  for (const p of list) { if (ids.has(p.id)) throw new Error(`id duplicato in prodotti.json: ${p.id}`); ids.add(p.id); }

  const day = today();
  console.log(`${list.length} prodotti da leggere · ${day}${DRY ? " · modalità prova" : ""}`);
  if (!DRY) await mkdir(PROD_DIR, { recursive: true });

  const esiti = [];
  for (const p of list) {
    const r = await readProduct(p);
    const negozio = p.negozio || new URL(p.url).hostname.replace(/^www\./, "");
    console.log(`${r.ok ? "✓" : "✗"} ${p.id.padEnd(30)} ${r.ok ? `${r.price} €${r.was ? ` (barrato ${r.was} €)` : ""} [${r.method}]${r.ean ? ` EAN ${r.ean}` : ""}` : r.errore}`);
    esiti.push({ id: p.id, ok: r.ok, errore: r.errore || null });
    if (DRY) continue;

    const file = path.join(PROD_DIR, `${p.id}.json`);
    const rec = await readJson(file, { id: p.id, punti: [] });
    rec.nome = p.nome || rec.nome || r.name || p.id;
    rec.negozio = negozio;
    rec.url = p.url;
    rec.categoria = p.categoria || rec.categoria || null;
    if (r.ok && r.ean) rec.ean = r.ean;
    rec.ultimoTentativo = { data: day, ok: r.ok, errore: r.errore || null };
    if (r.ok) {
      rec.punti = rec.punti.filter((x) => x.d !== day);
      rec.punti.push({ d: day, p: r.price, ...(r.was ? { b: r.was } : {}), ...(r.availability && !/instock/i.test(r.availability) ? { disp: r.availability } : {}) });
      rec.punti.sort((a, b) => (a.d < b.d ? -1 : 1));
    }
    await writeFile(file, JSON.stringify(rec, null, 1) + "\n");
  }

  if (DRY) return;

  // indice unico letto dal sito: tutti i prodotti attivi con il loro storico
  const active = new Set(list.map((p) => p.id));
  const all = [];
  for (const f of (await readdir(PROD_DIR)).filter((f) => f.endsWith(".json")).sort()) {
    const rec = await readJson(path.join(PROD_DIR, f), null);
    const inCfg = (cfg.prodotti || []).some((p) => (p.id || slug(p.nome || "")) === rec?.id && p.attivo !== false);
    // prodotti dai feed di affiliazione (scraper/feed.mjs): restano finché il feed li riporta (7 giorni di tolleranza)
    const daFeed = rec?.fonte === "feed" && rec.ultimoTentativo?.data >= new Date(Date.now() - 7 * 86400e3).toISOString().slice(0, 10);
    if (rec && (active.has(rec.id) || inCfg || daFeed || ONLY)) all.push(rec);
  }
  const okCount = esiti.filter((e) => e.ok).length;
  // link di affiliazione attivi (negozi.json): il sito li usa al posto del link diretto
  const negCfg = await readJson(path.join(ROOT, "negozi.json"), {});
  const affiliati = {};
  for (const [nome, v] of Object.entries(negCfg)) if (!nome.startsWith("_") && v && /\{url\}/.test(v.affiliato || "")) affiliati[nome] = v.affiliato;
  await writeFile(path.join(DATA, "index.json"), JSON.stringify({ aggiornato: new Date().toISOString(), giorno: day, affiliati, prodotti: all }) + "\n");
  const stato = { aggiornato: new Date().toISOString(), giorno: day, letti: okCount, falliti: esiti.length - okCount, esiti };
  await writeFile(path.join(DATA, "stato.json"), JSON.stringify(stato, null, 1) + "\n");
  console.log(`Fatto: ${okCount}/${esiti.length} letture riuscite.`);
  if (esiti.length && okCount === 0) process.exitCode = 2; // segnala su GitHub se nessuna lettura è riuscita
}

main().catch((e) => { console.error(e); process.exit(1); });
