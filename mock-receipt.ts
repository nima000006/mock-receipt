import type { Page, Route } from 'playwright';

export type Receipt = Readonly<{ label: string; method: string; path: string; status: number }>;
type Mock = {
  label: string;
  method: string;
  path: string;
  status?: number;
  json: unknown;
};

/** Page-scoped receipt ledger. Install before navigation and use a fresh page per case. */
export async function installMockReceipt(page: Page, origin: string, mocks: readonly Mock[]) {
  const key = (method: string, path: string) => method.toUpperCase() + ' ' + path;
  const byRequest = new Map<string, Mock>();
  for (const mock of mocks) {
    const k = key(mock.method, mock.path);
    if (byRequest.has(k)) throw new Error('Duplicate mock declaration: ' + k);
    byRequest.set(k, mock);
  }
  const receipts: Receipt[] = [];
  let pending = 0;
  async function handler(route: Route) {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const mock = byRequest.get(key(request.method(), path));
    if (!mock) return route.fallback();
    const status = mock.status ?? 200;
    pending++;
    try {
      await route.fulfill({ status, json: mock.json });
      receipts.push(Object.freeze({ label: mock.label, method: request.method(), path, status }));
    } finally {
      pending--;
    }
  }
  const pattern = (url: URL) => url.origin === origin;
  await page.route(pattern, handler);

  return {
    snapshot: () => [...receipts],
    assertExact(expected: readonly string[]) {
      if (pending) throw new Error('Mock Receipt: wait for the UI or response before asserting pending mocks.');
      const actual = receipts.map(r => r.label);
      if (actual.length !== expected.length || actual.some((value, i) => value !== expected[i])) {
        throw new Error(`Mock Receipt mismatch\nExpected: ${JSON.stringify(expected)}\nActual:   ${JSON.stringify(actual)}`);
      }
    },
    dispose: () => page.unroute(pattern, handler),
  };
}
