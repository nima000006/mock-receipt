import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Browser } from 'playwright';
import { installMockReceipt } from '../mock-receipt.ts';
import { startFixture } from '../demo-server.ts';

let browser: Browser, fixture: Awaited<ReturnType<typeof startFixture>>;
before(async () => {
  fixture = await startFixture();
  browser = await chromium.launch({ executablePath: process.env.MOCK_RECEIPT_CHROMIUM || undefined });
});
after(async () => { await browser?.close(); await fixture?.close(); });

const cases = {
  healthy: ['save', 'refresh'],
  bypass: [],
  duplicate: ['save', 'save', 'refresh'],
  'wrong-order': ['refresh', 'save'],
};
for (const [mode, labels] of Object.entries(cases)) {
  test(mode + ': toast is green, receipt contract differentiates mocks', async () => {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      const ledger = await installMockReceipt(page, fixture.origin, [
        { label: 'save', method: 'POST', path: '/api/draft', json: { ok: true, draftId: 7 }, status: 201 },
        { label: 'refresh', method: 'GET', path: '/api/draft', json: { ok: true, draftId: 7 } },
      ]);
      await page.goto(fixture.origin);
      await page.getByLabel('Scenario').selectOption(mode);
      await page.getByRole('button', { name: 'Save draft' }).click();
      await page.getByRole('status').getByText('Saved', { exact: true }).waitFor();
      assert.deepEqual(ledger.snapshot().map(r => r.label), labels);
      if (mode === 'healthy') {
        ledger.assertExact(cases.healthy);
        assert.equal(ledger.snapshot()[0]?.status, 201);
      } else {
        assert.throws(() => ledger.assertExact(cases.healthy), /Mock Receipt mismatch/);
      }
    } finally { await context.close(); }
  });
}

test('standalone file gives a visible pass/fail without a server', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(new URL('../form.html', import.meta.url).href);
    for (const [mode, expected] of [['healthy', 'PASS'], ['bypass', 'FAIL']]) {
      await page.getByLabel('Scenario').selectOption(mode);
      await page.getByRole('button', { name: 'Save draft' }).click();
      await page.getByRole('status').getByText('Saved', { exact: true }).waitFor();
      assert.match(await page.locator('#diagnostic').innerText(), new RegExp('Receipt check: ' + expected));
    }
  } finally { await page.close(); }
});
