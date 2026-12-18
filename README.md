# Mock Receipt

A small Playwright helper for verifying **which mock responses a test actually used**, in order and with exact counts. A UI message on its own does not provide that evidence.

## Open the preview on Windows

Extract the ZIP if needed, then double-click `form.html`. Run Healthy, Bypass, Duplicate, and Wrong order one by one. Every scenario shows **Saved**, but only Healthy gets a green receipt check. This file preview simulates requests and does not run Playwright or contact a backend.

## Run the real browser tests

Install Node.js 22.18 or newer. Open PowerShell in this folder:

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run typecheck
npm.cmd test
```

The test command starts an ephemeral localhost server automatically and uses a fresh browser context per scenario. Four Chromium tests drive the same form over HTTP; a fifth checks the standalone file. A passing test for a broken scenario means the suite verified that the receipt assertion **failed as expected**.

| Case | Visible | Recorded responses | Expected contract |
| --- | --- | --- | --- |
| Healthy | Saved | save → refresh | Pass |
| Bypass | Saved | none (local fallback endpoint) | Fail |
| Duplicate | Saved | save → save → refresh | Fail |
| Wrong order | Saved | refresh → save | Fail |

To use a preinstalled Chromium binary, set `MOCK_RECEIPT_CHROMIUM` to its executable path before running the suite.

## Use it in your own test

Copy `mock-receipt.ts` to a test utilities directory. Use a fresh page in a context with service workers blocked when using Playwright's routing.

```ts
const ledger = await installMockReceipt(page, appOrigin, [
  { label: 'save', method: 'POST', path: '/api/draft', json: { ok: true }, status: 201 },
  { label: 'refresh', method: 'GET', path: '/api/draft', json: { title: 'Release notes' } },
]);
await page.goto(appOrigin);
await page.getByRole('button', { name: 'Save draft' }).click();
await expect(page.getByRole('status')).toHaveText('Saved');
ledger.assertExact(['save', 'refresh']);
```

Await the actual end of the interaction before asserting; a later background request cannot be predicted. The ledger records successful mock fulfillment, not server-side changes. To prove persistence, add a separate test against a controlled backend and read the record again. The helper matches method and pathname within the supplied origin; it does not match query strings, validate payloads, capture all traffic, or block unmatched requests. Match only a test origin you control. Route repetition supports duplicate detection; multiple response recipes for one URL (such as a 500 followed by a 200) are intentionally outside this MVP. Assertion order is fulfillment-completion order; the fixture awaits its requests sequentially.

References: [Playwright API mocking](https://playwright.dev/docs/mock), [network and service workers](https://playwright.dev/docs/network#missing-network-events-and-service-workers).
