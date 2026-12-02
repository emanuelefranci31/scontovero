// Lettura dei feed prodotti delle reti di affiliazione (Awin "Create-a-Feed", formato CSV).
// Per ogni prodotto che già seguiamo (stesso EAN) registra il prezzo del negozio del feed.
// Uso: node scraper/feed.mjs [--prova] [--file percorso.csv[.gz] --negozio Nome]
//   AWIN_FEEDS: una riga per negozio, "Negozio=URL di download" (l'URL contiene la chiave: tenerlo nei Secrets).
//   Nel feed servono almeno le colonne: product_name, search_price (o price), ean (o product_GTIN),
//   merchant_deep_link (o deep_link). Utili: product_price_old, in_stock.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROD_DIR = path.join(ROOT, "data", "prodotti");
const args = process.argv.slice(2);
const DRY = args.includes("--prova");
const arg = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : null; };

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return d; } };

// EAN: solo cifre, 8–14, normalizzato a 13 cifre come in extract.mjs
export function normEan(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length < 8 || d.length > 14) return null;
  const pad = d.padStart(14, "0");
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += +pad[i] * (i % 2 ? 1 : 3);
  if ((10 - (sum % 10)) % 10 !== +pad[13]) return null;
  return pad.replace(/^0+/, "").padStart(13, "0").slice(-13);
}
export function num(v) {
  let s = String(v || "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = parseFloat(s);
  return n > 0 ? Math.round(n * 100) / 100 : null;
}

// Lettore CSV a flusso: gestisce virgolette, separatori dentro i campi e a capo tra virgolette.
export async function* csvRows(stream) {
  let field = "", row = [], inQ = false, delim = null, header = "", pendingQuote = false;
  for await (const chunk of stream) {
    const s = typeof chunk === "string" ? chunk : chunk.toString("utf8");
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (delim === null) { // il separatore si deduce dalla prima riga, poi la si rilegge
        header += c;
        if (c !== "\n") continue;
        delim = [",", "|", "\t", ";"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
        for (const ch of header) yield* step(ch);
        continue;
      }
      yield* step(c);
    }
  }
  if (delim === null && header) { delim = ","; for (const ch of header + "\n") yield* step(ch); }
  if (field || row.length) { row.push(field); yield row; }

  function* step(c) {
    if (pendingQuote) { pendingQuote = false; if (c === '"') { field += '"'; return; } inQ = false; }
    if (inQ) { if (c === '"') pendingQuote = true; else field += c; return; }
    if (c === '"' && field === "") { inQ = true; return; }
    if (c === delim) { row.push(field); field = ""; return; }
    if (c === "\r") return;
    if (c === "\n") { row.push(field); field = ""; const r = row; row = []; if (r.length > 1 || r[0] !== "") yield r.map((x, i) => (i === 0 ? x.replace(/^﻿/, "") : x)); return; }
    field += c;
  }
}

const pick = (o, ...keys) => { for (const k of keys) if (o[k] != null && o[k] !== "") return o[k]; return null; };

// Legge un feed e restituisce le righe dei prodotti con EAN tra quelli richiesti.
export async function leggiFeed(stream, eanSet) {
  const out = new Map();
  let cols = null, righe = 0;
  for await (const r of csvRows(stream)) {
    if (!cols) { cols = r.map((x) => x.trim().toLowerCase()); continue; }
    righe++;
    const o = {}; cols.forEach((k, i) => (o[k] = r[i]));
    const ean = normEan(pick(o, "ean", "product_gtin", "gtin", "upc"));
    if (!ean || !eanSet.has(ean)) continue;
    const price = num(pick(o, "search_price", "price", "display_price", "store_price"));
    if (!price) continue;
    const old = num(pick(o, "product_price_old", "rrp_price_old"));
    const stock = pick(o, "in_stock", "stock_status");
    const item = {
      ean, price, was: old && old > price ? old : null,
      name: pick(o, "product_name", "title") || "",
      url: pick(o, "merchant_deep_link", "deep_link", "link") || "",
      disp: stock != null && /^(0|out.?of.?stock|not available|non disponibile)$/i.test(String(stock).trim()) ? "OutOfStock" : null,
    };
    const prev = out.get(ean);
    if (!prev || item.price < prev.price) out.set(ean, item); // varianti con lo stesso EAN: tiene il prezzo più basso
  }
  return { righe, trovati: out, colonne: cols || [] };
}

async function apriFeed(src) {
  if (/^https?:/i.test(src)) {
    const res = await fetch(src, { headers: { "User-Agent": "ScontoVeroBot/1.0 (feed affiliazione)" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = Readable.fromWeb(res.body);
    const gz = /gzip|compression\/gzip/i.test(src) || /gzip/i.test(res.headers.get("content-type") || "") || /\.gz(\?|$)/.test(src);
    return gz ? body.pipe(createGunzip()) : body;
  }
  const f = createReadStream(src);
  return /\.gz$/.test(src) ? f.pipe(createGunzip()) : f;
}

async function main() {
  const fonti = [];
  if (arg("--file")) fonti.push({ negozio: arg("--negozio") || "Prova", src: arg("--file") });
  for (const line of String(process.env.AWIN_FEEDS || "").split(/\r?\n/)) {
    const m = /^\s*([^=]+?)\s*=\s*(\S+)\s*$/.exec(line);
    if (m) fonti.push({ negozio: m[1], src: m[2] });
  }
  if (!fonti.length) { console.log("Nessun feed configurato (AWIN_FEEDS vuoto): salto."); return; }

  // prodotti già seguiti: EAN → scheda (per nome e categoria)
  await mkdir(PROD_DIR, { recursive: true });
  const recs = [];
  for (const f of (await readdir(PROD_DIR)).filter((f) => f.endsWith(".json"))) {
    const r = await readJson(path.join(PROD_DIR, f), null); if (r) recs.push(r);
  }
  const cfg = await readJson(path.join(ROOT, "prodotti.json"), { prodotti: [] });
  const eanInfo = new Map();
  for (const r of recs) if (r.ean && r.fonte !== "feed") eanInfo.set(r.ean, eanInfo.get(r.ean) || r);
  for (const p of cfg.prodotti || []) { const e = normEan(p.ean); if (e && !eanInfo.has(e)) eanInfo.set(e, { nome: p.nome, categoria: p.categoria }); }
  const eanSet = new Set(eanInfo.keys());
  const day = today();
  console.log(`${eanSet.size} EAN da cercare in ${fonti.length} feed · ${day}${DRY ? " · modalità prova" : ""}`);

  for (const { negozio, src } of fonti) {
    // se il negozio è già letto dalle pagine per quell'EAN, la pagina resta la fonte
    const giaLetti = new Set(recs.filter((r) => r.negozio === negozio && r.fonte !== "feed" && r.ean).map((r) => r.ean));
    let res;
    try { res = await leggiFeed(await apriFeed(src), eanSet); }
    catch (e) { console.log(`✗ ${negozio}: feed non leggibile (${e.message})`); continue; }
    console.log(`${negozio}: ${res.righe} righe nel feed, ${res.trovati.size} prodotti abbinati per EAN`);
    if (!res.colonne.some((c) => /ean|gtin/.test(c))) console.log(`  ! il feed non ha una colonna EAN: aggiungila in Create-a-Feed`);
    for (const it of res.trovati.values()) {
      if (giaLetti.has(it.ean)) continue;
      const id = `feed-${slug(negozio)}-${it.ean}`;
      console.log(`  ✓ ${id.padEnd(36)} ${it.price} €${it.was ? ` (barrato ${it.was} €)` : ""}  ${it.name.slice(0, 50)}`);
      if (DRY) continue;
      const file = path.join(PROD_DIR, `${id}.json`);
      const info = eanInfo.get(it.ean) || {};
      const rec = await readJson(file, { id, punti: [] });
      Object.assign(rec, { nome: it.name || info.nome || rec.nome || id, negozio, url: it.url || rec.url, categoria: info.categoria || rec.categoria || null, ean: it.ean, fonte: "feed" });
      rec.ultimoTentativo = { data: day, ok: true, errore: null };
      rec.punti = rec.punti.filter((x) => x.d !== day);
      rec.punti.push({ d: day, p: it.price, ...(it.was ? { b: it.was } : {}), ...(it.disp ? { disp: it.disp } : {}) });
      rec.punti.sort((a, b) => (a.d < b.d ? -1 : 1));
      await writeFile(file, JSON.stringify(rec, null, 1) + "\n");
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exitCode = 1; });
