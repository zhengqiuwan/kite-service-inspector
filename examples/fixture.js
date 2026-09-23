import http from 'node:http';
import { once } from 'node:events';
export const recipient = '0x1111111111111111111111111111111111111111';
export function challenge(url, amount = '1000000000000000') {
  return { x402Version: 2, resource: { url, mimeType: 'application/json' }, accepts: [{
    scheme: 'exact', network: 'eip155:2368', amount,
    asset: '0x38129cf4CE5E183eFF248F42A7D345Bb1B47621A',
    payTo: recipient, maxTimeoutSeconds: 60, extra: { name: 'pieUSD', version: '1' },
  }] };
}
export async function startFixture() {
  let counter = 0;
  const server = http.createServer((req, res) => {
    const url = `http://${req.headers.host}${req.url}`;
    if (req.url.startsWith('/open')) { res.writeHead(200); res.end('{"result":"unguarded"}'); return; }
    if (req.url.startsWith('/redirect')) { res.writeHead(302, { Location: '/healthy' }); res.end(); return; }
    if (req.url.startsWith('/slow')) { return; }
    const amount = req.url.startsWith('/overpriced') ? '2000000000000000' : req.url.startsWith('/drifting') ? String(1000000000000000n + BigInt(counter++)) : '1000000000000000';
    res.writeHead(402, { 'Content-Type': 'application/json', 'PAYMENT-REQUIRED': Buffer.from(JSON.stringify(challenge(url, amount))).toString('base64') });
    res.end('{"error":"Payment required","fixture":true}');
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}
