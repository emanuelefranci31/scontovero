// Estrae prezzo, prezzo barrato e nome da una pagina prodotto HTML.
// Ordine: JSON-LD (schema.org) -> microdata -> meta tag -> regex personalizzate.

/** Converte "1.299,00", "1299.00", "1,299.00", 79.9, "€ 79,90" in numero. */
export function parsePrice(v) {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  let s = String(v).replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    // il separatore che compare per ultimo è quello decimale
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    // solo virgole: decimale se seguita da 1-2 cifre, altrimenti migliaia
    s = /,\d{1,2}$/.test(s) ? s.replace(/,(?=.*,)/g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastDot > -1 && !/\.\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.299" = migliaia
  }
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

const decode = (s) =>
  String(s)
    .replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&euro;/g, "€")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");

function jsonLdBlocks(html) {
  const out = [];
  const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1].trim().replace(/^<!--|-->$/g, "");
    try { out.push(JSON.parse(raw)); continue; } catch {}
    try { out.push(JSON.parse(raw.replace(/[\u0000-\u001f]+/g, " "))); } catch {}
  }
  return out;
}

function walk(node, fn, depth = 0) {
  if (!node || typeof node !== "object" || depth > 12) return;
  if (Array.isArray(node)) { node.forEach((n) => walk(n, fn, depth + 1)); return; }
  fn(node);
  for (const k of Object.keys(node)) walk(node[k], fn, depth + 1);
}

const hasType = (n, t) => {
  const ty = n["@type"];
  return Array.isArray(ty) ? ty.some((x) => String(x).toLowerCase() === t) : String(ty || "").toLowerCase() === t;
};

function fromJsonLd(html) {
  const products = [];
  for (const b of jsonLdBlocks(html)) walk(b, (n) => { if (hasType(n, "product")) products.push(n); });
  for (const p of products) {
    const offers = [].concat(p.offers || []);
    let price = null, was = null, currency = null, availability = null;
    for (const o of offers) {
      if (!o || typeof o !== "object") continue;
      const cand = parsePrice(o.price ?? o.lowPrice ?? o.priceSpecification?.price);
      if (cand && (price == null || cand < price)) { price = cand; currency = o.priceCurrency || currency; availability = o.availability || availability; }
      walk(o.priceSpecification, (ps) => {
        const t = String(ps.priceType || "").toLowerCase();
        if (/strikethrough|listprice|msrp|srp/.test(t)) { const w = parsePrice(ps.price); if (w) was = Math.max(was || 0, w); }
        else if (!price) { const c = parsePrice(ps.price); if (c) price = c; }
      });
    }
    if (price) {
      return {
        price, was: was && was > price ? was : null, currency: currency || "EUR",
        availability: availability ? String(availability).replace(/^https?:\/\/schema\.org\//, "") : null,
        name: typeof p.name === "string" ? decode(p.name).trim() : null, method: "json-ld",
      };
    }
  }
  return null;
}

function attr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : null;
}

function fromMicrodata(html) {
  const tags = html.match(/<[^>]+itemprop\s*=\s*["']?price["'\s>][^>]*>/gi) || [];
  for (const t of tags) {
    const p = parsePrice(attr(t, "content"));
    if (p) return { price: p, was: null, currency: "EUR", method: "microdata" };
  }
  return null;
}

function fromMeta(html) {
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  for (const key of ["product:price:amount", "og:price:amount", "twitter:data1"]) {
    for (const t of metas) {
      if ((attr(t, "property") || attr(t, "name") || "").toLowerCase() === key) {
        const p = parsePrice(attr(t, "content"));
        if (p) return { price: p, was: null, currency: "EUR", method: "meta" };
      }
    }
  }
  return null;
}

function metaTitle(html) {
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  for (const t of metas) if ((attr(t, "property") || "").toLowerCase() === "og:title") return attr(t, "content");
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decode(m[1]).trim() : null;
}

function fromRegex(html, re) {
  if (!re) return null;
  try { const m = new RegExp(re, "i").exec(html); return m ? parsePrice(m[1] ?? m[0]) : null; } catch { return null; }
}

// ---------- codice a barre (EAN/GTIN) ----------
// Serve a riconoscere lo stesso prodotto su negozi diversi.
function validGtin(d) {
  if (!/^\d{8}$|^\d{12,14}$/.test(d)) return false;
  const digits = d.split("").map(Number), check = digits.pop();
  const sum = digits.reverse().reduce((t, n, i) => t + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}
function normGtin(v) {
  let d = String(v ?? "").replace(/\D/g, "");
  if (!validGtin(d)) return null;
  if (d.length === 12) d = "0" + d;                       // UPC -> EAN-13
  if (d.length === 14 && d.startsWith("0")) d = d.slice(1);
  return d;
}
export function findEan(html) {
  for (const b of jsonLdBlocks(html)) {
    let found = null;
    walk(b, (n) => {
      if (found || !hasType(n, "product")) return;
      for (const k of ["gtin13", "gtin", "gtin14", "gtin12", "gtin8", "ean"]) { const g = normGtin(n[k]); if (g) { found = g; return; } }
    });
    if (found) return found;
  }
  const re = /["'](?:gtin1?[0-9]?|ean|ean13|productEan)["']\s*:\s*["']?(\d{8,14})/gi;
  let m;
  while ((m = re.exec(html))) { const g = normGtin(m[1]); if (g) return g; }
  return null;
}

/**
 * @param {string} html
 * @param {{regexPrezzo?: string, regexBarrato?: string}} cfg  regex opzionali del prodotto
 */
export function extract(html, cfg = {}) {
  let r = null;
  const custom = fromRegex(html, cfg.regexPrezzo);
  if (custom) r = { price: custom, was: null, currency: "EUR", method: "regex" };
  r = r || fromJsonLd(html) || fromMicrodata(html) || fromMeta(html);
  if (!r) return null;
  const customWas = fromRegex(html, cfg.regexBarrato);
  if (customWas && customWas > r.price) r.was = customWas;
  if (!r.name) r.name = metaTitle(html);
  r.ean = findEan(html);
  return r;
}

// ---------- robots.txt ----------
/** Ritorna una funzione (path) => boolean per l'agente indicato. */
export function robotsAllows(robotsTxt, agentToken) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (let line of String(robotsTxt || "").split(/\r?\n/)) {
    line = line.replace(/#.*/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase()); lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (k === "allow" || k === "disallow")) cur.rules.push({ allow: k === "allow", path: v });
    }
  }
  const tok = agentToken.toLowerCase();
  const pick = groups.filter((g) => g.agents.some((a) => a !== "*" && tok.includes(a)));
  const rules = (pick.length ? pick : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const toRe = (p) => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
  return (path) => {
    let best = null;
    for (const r of rules) {
      if (!r.path) continue; // "Disallow:" vuoto = tutto permesso
      if (toRe(r.path).test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return !best || best.allow;
  };
}
