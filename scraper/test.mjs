// Test dell'estrazione. Uso: node scraper/test.mjs
import assert from "node:assert/strict";
import { extract, findEan, parsePrice, robotsAllows } from "./extract.mjs";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };

t("parsePrice formati italiani e internazionali", () => {
  assert.equal(parsePrice("79,90"), 79.9);
  assert.equal(parsePrice("€ 1.299,00"), 1299);
  assert.equal(parsePrice("1299.00"), 1299);
  assert.equal(parsePrice("1,299.00"), 1299);
  assert.equal(parsePrice("1.299"), 1299);
  assert.equal(parsePrice(49), 49);
  assert.equal(parsePrice("gratis"), null);
  assert.equal(parsePrice("0"), null);
});

t("JSON-LD con offerta singola e prezzo barrato (StrikethroughPrice)", () => {
  const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Friggitrice X &amp; Y",
    "offers":{"@type":"Offer","price":"79.90","priceCurrency":"EUR","availability":"https://schema.org/InStock",
    "priceSpecification":[{"@type":"UnitPriceSpecification","priceType":"https://schema.org/StrikethroughPrice","price":119.9}]}}</script></html>`;
  const r = extract(html);
  assert.equal(r.price, 79.9); assert.equal(r.was, 119.9); assert.equal(r.method, "json-ld");
  assert.equal(r.name, "Friggitrice X & Y"); assert.equal(r.availability, "InStock");
});

t("JSON-LD dentro @graph con più offerte: prende la più bassa", () => {
  const html = `<script type='application/ld+json'>{"@graph":[{"@type":"WebPage"},{"@type":["Product"],"name":"TV",
    "offers":[{"@type":"Offer","price":"499,00"},{"@type":"Offer","price":"459.00"}]}]}</script>`;
  assert.equal(extract(html).price, 459);
});

t("AggregateOffer usa lowPrice", () => {
  const html = `<script type="application/ld+json">[{"@type":"Product","name":"A","offers":{"@type":"AggregateOffer","lowPrice":"12.5","highPrice":"20"}}]</script>`;
  assert.equal(extract(html).price, 12.5);
});

t("ripiego su microdata", () => {
  const html = `<div itemscope itemtype="https://schema.org/Product"><span itemprop="price" content="249.00">249,00 €</span></div>`;
  const r = extract(html); assert.equal(r.price, 249); assert.equal(r.method, "microdata");
});

t("ripiego su meta tag", () => {
  const html = `<head><meta property="og:title" content="Robot Z"><meta property="product:price:amount" content="299.00"></head>`;
  const r = extract(html); assert.equal(r.price, 299); assert.equal(r.name, "Robot Z");
});

t("regex personalizzate per prezzo e barrato", () => {
  const html = `<span class="prezzo-finale">€ 89,90</span><span class="old">€ 129,99</span>`;
  const r = extract(html, { regexPrezzo: 'prezzo-finale">€ ([\\d.,]+)', regexBarrato: 'class="old">€ ([\\d.,]+)' });
  assert.equal(r.price, 89.9); assert.equal(r.was, 129.99);
});

t("pagina senza prezzo => null", () => { assert.equal(extract("<html><body>ciao</body></html>"), null); });

t("JSON-LD malformato non blocca il ripiego", () => {
  const html = `<script type="application/ld+json">{rotto</script><meta property="og:price:amount" content="10,00">`;
  assert.equal(extract(html).price, 10);
});

t("robots.txt: regole per * e per il nostro bot", () => {
  const txt = `User-agent: *\nDisallow: /checkout\nDisallow: /*?q=\nAllow: /checkout/info\n\nUser-agent: AltroBot\nDisallow: /`;
  const ok = robotsAllows(txt, "ScontoVeroBot");
  assert.equal(ok("/prodotto/123"), true);
  assert.equal(ok("/checkout/pagamento"), false);
  assert.equal(ok("/checkout/info"), true);
  assert.equal(ok("/cerca?q=tv"), false);
  const ko = robotsAllows("User-agent: ScontoVeroBot\nDisallow: /\n\nUser-agent: *\nDisallow:", "ScontoVeroBot");
  assert.equal(ko("/qualsiasi"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow:", "ScontoVeroBot")("/x"), true);
});

t("EAN: da JSON-LD, con controllo della cifra finale", () => {
  const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
  assert.equal(findEan(ld({ "@type": "Product", gtin13: "5025155136195" })), "5025155136195");
  assert.equal(findEan(ld({ "@type": "Product", gtin12: "711719577171" })), "0711719577171");
  assert.equal(findEan(ld({ "@type": "Product", gtin13: "5025155136196" })), null); // cifra di controllo sbagliata
  assert.equal(findEan(`var dl={"ean":"5025155099421"}`), "5025155099421");
  assert.equal(findEan("<p>niente</p>"), null);
});

console.log(`\n${n} test superati`);
