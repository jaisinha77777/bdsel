/**
 * The demo "internet": every URL the tools will request during the demo, answered from
 * the files in fixtures/. Nothing leaves the machine.
 *
 * Planted problems (so the demo always has something to show):
 *   Shibori Indian    sold-out product, product without images, missing alt, empty collection,
 *                     broken /pages/about-us menu link
 *   Manpasand Fashion no meta description, "Shibori Indian" left in the footer
 *   Western Vastr     every variant permanently "on sale", two free-shipping thresholds
 *   Cafora Chocolate  {PRODUCT}/{PRICE} placeholders, conflicting free-shipping amounts
 *   JoyFeel           Shopify "store unavailable" page (uptime)
 *   uk.crzycozy.com   HTTP 503 (uptime)
 */
import { BRANDS, type BrandConfig } from '@valam/config';
import {
  createFixtureFetcher,
  readFixture,
  shopifyFixtureRoutes,
  type FixtureFetcher,
  type FixtureRoute,
} from '@valam/core/testing';

/** Brands with full fixture data, which the QA step runs on. */
export const DEMO_QA_BRANDS: readonly BrandConfig[] = [
  BRANDS.shibori,
  BRANDS.manpasand,
  BRANDS.westernvastr,
  BRANDS.cafora,
];

const ok: FixtureRoute = { status: 200 };
const html = (body: string, status = 200): FixtureRoute => ({
  status,
  body,
  headers: { 'content-type': 'text/html; charset=utf-8' },
});
const simplePage = (name: string) =>
  html(
    `<!doctype html><html><head><title>${name}</title></head><body><h1>${name}</h1></body></html>`,
  );

/** What Shopify serves for a closed or unpaid store. */
const STORE_UNAVAILABLE = `<!doctype html><html><head><title>Store unavailable</title></head>
<body><h1>Sorry, this store is currently unavailable.</h1></body></html>`;

/** Every route the demo needs, keyed by full URL. */
export function demoRoutes(): Record<string, FixtureRoute> {
  return {
    // Shopify stores with full catalogue fixtures, plus 200s for their menu links.
    ...shopifyFixtureRoutes('shibori.in', 'shibori'),
    'https://shibori.in/collections/navratri-lehengas': ok,
    'https://shibori.in/collections/chaniya-choli': ok,
    'https://shibori.in/collections/new-arrivals': ok,
    // /pages/about-us is deliberately missing -> reported as a broken menu link.

    ...shopifyFixtureRoutes('manpasandfashion.in', 'manpasand'),
    'https://manpasandfashion.in/collections/sarees': ok,
    'https://manpasandfashion.in/collections/anarkali-gowns': ok,
    'https://manpasandfashion.in/collections/clearance': ok,

    ...shopifyFixtureRoutes('westernvastr.com', 'westernvastr'),
    'https://westernvastr.com/collections/co-ord-sets': ok,
    'https://westernvastr.com/collections/sale': ok,
    'https://www.westernvastr.com/robots.txt': { body: readFixture('westernvastr', 'robots.txt') },
    'https://www.westernvastr.com/collections/linen-edit': ok,

    // WooCommerce store.
    'https://cafora.in/robots.txt': { body: readFixture('cafora', 'robots.txt') },
    'https://cafora.in/': html(readFixture('cafora', 'homepage.html')),
    'https://cafora.in/shop/': ok,
    'https://cafora.in/product-category/hampers/': ok,
    'https://cafora.in/contact/': ok,

    // Stores without catalogue fixtures: homepage only, for the uptime step.
    'https://joyfeel.in/': html(STORE_UNAVAILABLE, 402),
    'https://padmabyd.com/': simplePage('Padma BYD'),
    'https://crzycozy.in/': simplePage('CrzyCozy Customs'),
    'https://us.crzycozy.com/': simplePage('CrzyCozy Customs US'),
    'https://uk.crzycozy.com/': html('Service Unavailable', 503),
    'https://cruxfab.in/': simplePage('CRUXFAB'),
  };
}

/** Deterministic pseudo-latency per URL so response times look realistic but repeat exactly. */
export function latencyFor(url: string, maxMs: number): number {
  if (maxMs <= 0) return 0;
  let hash = 0;
  for (const char of url) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 20 + (hash % Math.max(1, maxMs - 20));
}

/** Fixture fetcher that waits a little per request, like a real network would. */
export function createDemoFetcher(maxLatencyMs = 0): FixtureFetcher {
  const base = createFixtureFetcher(demoRoutes());
  const delayed = (async (url: string, init?: RequestInit) => {
    const wait = latencyFor(url, maxLatencyMs);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    return base(url, init);
  }) as FixtureFetcher;
  delayed.requests = base.requests;
  return delayed;
}
