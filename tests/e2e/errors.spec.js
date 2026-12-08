// Error paths (PLAN T5): the conversion worker crashing, and the diagnostics panel.
import { test, expect } from '@playwright/test';

test('worker crash: the error is shown and the next valid file loads', async ({ page }) => {
  // Serve a worker script that cannot be parsed: the module worker fails to load -> worker.onerror.
  await page.route('**/convert.worker*.js', (route) =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: 'this is not valid javascript {{{' }),
  );
  await page.goto('/');
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(page.locator('#status')).toContainText('Could not convert "text.pptx"', { timeout: 30000 });

  // The real worker is served again; the client dropped the dead worker, so a valid file now converts.
  await page.unroute('**/convert.worker*.js');
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 60000 });
  await expect(page.locator('#counter')).toHaveText('Slide 1 of 8');
});

test('diagnostics panel lists the fixture deck diagnostics', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#diagBox')).toBeHidden();
  await page.setInputFiles('#file', 'corpus/fixture-media.pptx');
  await expect(page.locator('#status')).toContainText('converted in', { timeout: 120000 });
  await expect(page.locator('#diagBox')).toBeVisible();
  await expect(page.locator('#diagSummary')).toHaveText('Diagnostics (3)');
  await page.locator('#diagSummary').click();
  await expect(page.locator('#diag li')).toHaveCount(3);
  await expect(page.locator('#diag')).toContainText('/ppt/media/missing.png');
  await expect(page.locator('#diag li').first()).toHaveText(/^\[[^\]]+\] /);

  // A deck without diagnostics hides the panel again.
  await page.setInputFiles('#file', 'corpus/text.pptx');
  await expect(page.locator('#status')).toContainText('text.pptx');
  await expect(page.locator('#diagBox')).toBeHidden();
});
