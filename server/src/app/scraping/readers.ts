import { load } from 'cheerio';
import { z } from 'zod';

/** These read the shops from a site's page. They give an empty list when the page has changed. */

/** Love Card names its brands in its rules: those with shops, and then those with a website. */
export function readLoveCard(html: string): string[] {
  const text = load(html)('p, li').text().replace(/\s+/g, ' ');
  const shops = text.match(/קרי, המותגים:([^()]*)/)?.[1] ?? '';
  const websites = text.match(/המותגים הבאים:([^()]*?) בלבד/)?.[1] ?? '';
  // The last two of the websites are joined with "and", which is the letter ו.
  const names = `${shops},${websites.replace(/ ו(?=[^,]*$)/, ',')}`.split(',');
  return [...new Set(names.map((name) => name.trim()).filter(Boolean))];
}

/** Each brand has a picture on the page, and its name in a window that opens. */
export function readDreamCard(
  html: string,
  site: string,
): { name: string; image: string }[] {
  const $ = load(html);
  return $('.brand-item[data-item-id]')
    .toArray()
    .flatMap((brand) => {
      const id = $(brand).attr('data-item-id');
      const name = $('dialog')
        .filter((_, dialog) => $(dialog).attr('id') === `modal_${id}`)
        .find('[id="modal-title"]')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      // The first picture is the background, and the last is the logo.
      const logo = $(brand).find('img').last().attr('src');
      return name
        ? [{ name, image: logo ? new URL(logo, site).href : '' }]
        : [];
    });
}

const swishSchema = z.array(
  z.object({
    chainsByWallet: z.array(
      z.object({
        chainId: z.number(),
        storeName: z.string(),
        logo: z.string().nullish(),
        webSite: z.string().nullish(),
      }),
    ),
  }),
);

/** Swish's pages hold their data as JSON text, in pieces, inside scripts. */
export function readSwish(html: string) {
  const data = [
    ...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g),
  ]
    .map(([, piece]) => JSON.parse(piece) as string)
    .join('');
  const key = '"tagsChains":';
  const start = data.indexOf(key);
  if (start === -1) return [];
  const groups = swishSchema.parse(firstArray(data.slice(start + key.length)));
  const shops = groups.flatMap((group) => group.chainsByWallet);
  return [...new Map(shops.map((shop) => [shop.storeName, shop])).values()].map(
    (shop) => ({
      store_id: `${shop.chainId}`,
      name: shop.storeName,
      image: shop.logo ?? undefined,
      website: shop.webSite ?? undefined,
    }),
  );
}

/** The array that the text starts with. Brackets inside strings do not count. */
function firstArray(text: string): unknown {
  let depth = 0;
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[[\]]/g)) {
    if (match[0] === '[') depth += 1;
    if (match[0] === ']') depth -= 1;
    if (depth === 0) return JSON.parse(text.slice(0, match.index + 1));
  }
  throw new Error('The list has no end');
}
