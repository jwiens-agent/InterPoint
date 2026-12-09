// PLAN T10: media are separate Blobs shown through the in-frame loader. Checked INSIDE the sandboxed frames
// (stage, a thumbnail, the presenter slide) with frame.evaluate, on the committed fixture deck:
//   slide 2 = the animated GIF, slide 3 = a PNG, slide 4 = audio (positions 1, 2, 3).
import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';

test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const FIXTURE = 'corpus/fixture-media.pptx';
const GIF = 1;
const PICTURE = 2;

async function open(page) {
  await page.goto('/');
  await page.setInputFiles('#file', FIXTURE);
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect.poll(() => page.evaluate(() => !!window.interpoint.viewer.state)).toBe(true);
}

/** Runs inside a frame: what its pictures reference, whether they loaded, and whether any picture is a data: URI. */
function inspectFrame() {
  return (async () => {
    const imgs = [...document.querySelectorAll('img')].map((e) => ({
      tag: 'img',
      href: e.currentSrc || e.src,
      loaded: e.complete && e.naturalWidth > 0,
    }));
    const svg = await Promise.all(
      [...document.querySelectorAll('image')].map(async (e) => {
        const href =
          e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
        // an SVG <image> has no naturalWidth: load the same URL as an <img> to prove it resolves and decodes
        const loaded = await new Promise((resolve) => {
          const i = new Image();
          i.onload = () => resolve(i.naturalWidth > 0);
          i.onerror = () => resolve(false);
          i.src = href;
        });
        return { tag: 'svg-image', href, loaded };
      }),
    );
    const html = document.documentElement.outerHTML;
    // (the player's own svg+xml helper code is not picture media, so only raster types count)
    const dataImage = /data:image\/(png|jpe?g|gif|webp|bmp|tiff?)/i.test(html);
    return { pictures: [...imgs, ...svg], dataImage, placeholders: html.includes('ipmedia:') };
  })();
}

function expectLoadedBlobPictures(r, label) {
  expect(r.pictures.length, `${label}: pictures found`).toBeGreaterThan(0);
  for (const p of r.pictures) {
    expect(p.href, `${label}: ${p.tag}`).toMatch(/^blob:/);
    expect(p.loaded, `${label}: ${p.tag} ${p.href} loaded`).toBe(true);
  }
  expect(r.dataImage, `${label}: no data:image/ in the document`).toBe(false);
  expect(r.placeholders, `${label}: every placeholder was resolved`).toBe(false);
}

/** True once two screenshots of `locator` differ twice (an animating GIF, not a late decode). */
async function animates(locator) {
  let prev = PNG.sync.read(await locator.screenshot()).data;
  let changes = 0;
  for (let k = 0; k < 20 && changes < 2; k++) {
    const cur = PNG.sync.read(await locator.screenshot()).data;
    if (!cur.equals(prev)) changes++;
    prev = cur;
  }
  return changes >= 2;
}

test('stage: every picture is a loaded blob: URL, no data:image, and the GIF animates', async ({
  page,
}) => {
  await open(page);
  const r = await page.frameLocator('#viewer').locator('body').evaluate(inspectFrame);
  expectLoadedBlobPictures(r, 'stage');
  expect(r.pictures.length).toBeGreaterThanOrEqual(2); // the GIF and the PNG
  await page.addStyleTag({ content: 'header,details,#sidebar{display:none!important}' });
  await page.evaluate((index) => window.interpoint.viewer.cmd('seek', { index }), GIF);
  await expect.poll(() => page.evaluate(() => window.interpoint.viewer.state?.index)).toBe(GIF);
  await expect
    .poll(() => animates(page.locator('#viewer')), {
      message: 'the GIF on the stage never changed',
      timeout: 30000,
    })
    .toBe(true);
});

test('thumbnails: a picture slide and the GIF slide use loaded blob: URLs, only their own media', async ({
  page,
}) => {
  await open(page);
  const stagePictures = (await page.frameLocator('#viewer').locator('body').evaluate(inspectFrame))
    .pictures.length;
  for (const pos of [PICTURE, GIF]) {
    const thumb = page.locator(`#thumbs .thumb[data-pos="${pos}"]`);
    await thumb.scrollIntoViewIfNeeded();
    await expect(thumb).toHaveAttribute('data-loaded', '1', { timeout: 30000 });
    const r = await page
      .frameLocator(`#thumbs .thumb[data-pos="${pos}"] iframe`)
      .locator('body')
      .evaluate(inspectFrame);
    expectLoadedBlobPictures(r, `thumbnail ${pos + 1}`);
    expect(r.pictures.length, `thumbnail ${pos + 1} holds one slide's pictures only`).toBeLessThan(
      stagePictures,
    );
  }
  await expect
    .poll(() => animates(page.locator(`#thumbs .thumb[data-pos="${GIF}"] .thumb-frame`)), {
      message: 'the GIF thumbnail never changed',
      timeout: 30000,
    })
    .toBe(true);
});

test('presenter: the current slide uses loaded blob: URLs and the GIF animates', async ({
  page,
}) => {
  await open(page);
  const [p] = await Promise.all([page.waitForEvent('popup'), page.click('#presenter')]);
  await expect(p.locator('#slideBox iframe')).toHaveAttribute('data-loaded', '1', {
    timeout: 30000,
  });
  expect(await p.locator('#slideBox iframe').getAttribute('sandbox')).toBe('allow-scripts');
  for (const pos of [PICTURE, GIF]) {
    await page.evaluate((index) => window.interpoint.viewer.cmd('goto', { index }), pos);
    await expect(p.locator('#slideBox iframe')).toHaveAttribute('data-slide', String(pos), {
      timeout: 30000,
    });
    await expect(p.locator('#slideBox iframe')).toHaveAttribute('data-loaded', '1', {
      timeout: 30000,
    });
    const r = await p.frameLocator('#slideBox iframe').locator('body').evaluate(inspectFrame);
    expectLoadedBlobPictures(r, `presenter slide ${pos + 1}`);
  }
  await expect
    .poll(() => animates(p.locator('#slideBox')), {
      message: 'the GIF in the presenter never changed',
      timeout: 30000,
    })
    .toBe(true);
});

test('the app page holds no converted html or media urls, and the frames keep their sandbox', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('#thumbs .thumb[data-pos="0"]')).toHaveAttribute('data-loaded', '1', {
    timeout: 30000,
  });
  const sandboxes = await page
    .locator('iframe')
    .evaluateAll((fs) => fs.map((f) => f.getAttribute('sandbox')));
  expect(sandboxes.length).toBeGreaterThan(1);
  for (const s of sandboxes) expect(s).not.toContain('allow-same-origin');
  expect(sandboxes).toContain('allow-scripts allow-popups'); // the stage, unchanged
  expect(
    await page.evaluate(
      () => document.querySelectorAll('.pp-slide, .pp-deck, img, svg image').length,
    ),
  ).toBe(0);
  expect(
    await page.evaluate(() => {
      const c = document.documentElement.cloneNode(true);
      c.querySelectorAll('iframe').forEach((f) => f.remove()); // the loader's own source (a regex) is in each frame's srcdoc
      return c.innerHTML.includes('ipmedia:') || /data:image\/(png|jpe?g|gif)/i.test(c.innerHTML);
    }),
  ).toBe(false);
});

test('the loader accepts one document only, and only from the page that embeds it', async ({
  page,
}) => {
  await open(page);
  // From the parent: a second {html, media} message to the stage frame must not replace the deck.
  await page.evaluate(() =>
    document
      .getElementById('viewer')
      .contentWindow.postMessage({ html: '<p id="replaced">x</p>', media: new Map() }, '*'),
  );
  // From inside the frame (so `source` is the frame itself, not its parent): also ignored.
  await page
    .frameLocator('#viewer')
    .locator('body')
    .evaluate(() => window.postMessage({ html: '<p id="replaced">x</p>', media: new Map() }, '*'));
  await page.click('#next'); // a round trip through the frame: by now both messages have been delivered
  await expect(page.locator('#counter')).toHaveText('Slide 2 of 5');
  expect(await page.frameLocator('#viewer').locator('#replaced').count()).toBe(0);
});
