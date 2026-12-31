# @ambosstech/payments

TypeScript SDK for the Amboss Payments API. Verify webhook events and manage environments, wallets, and transactions over GraphQL.

## Install

```bash
pnpm add @ambosstech/payments
# or
npm install @ambosstech/payments
```

Requires Node.js ≥ 18.18.

## Quick start

```ts
import { Payments } from '@ambosstech/payments';

const payments = new Payments({
  serviceApiKey: process.env.AMBOSS_API_KEY,
  webhookSecret: process.env.AMBOSS_WEBHOOK_SECRET,
});

// Verify an incoming webhook (no key required)
const event = payments.webhooks.verify({
  payload: rawBody,
  signature: req.headers['x-webhook-signature'],
  timestamp: req.headers['x-webhook-timestamp'],
});

// Call the API (requires serviceApiKey)
const envs = await payments.environments.list();
const wallets = await payments.wallets.list({ environmentId: envs[0].id });
```

## Configuration

```ts
new Payments({
  serviceApiKey?: string,      // scoped payments key (sent as x-api-key); omit for webhook-only use
  webhookSecret?: string,      // omit if you only call the API
  baseUrl?: string,            // default: https://app.amboss.tech/graphql
  fetch?: typeof fetch,        // override for tests / non-Node runtimes
  timeoutMs?: number,          // default: 30000
  send?: Array<{ walletId: string, password?: string, teamId?: string }>, // pre-cache send credentials
});
```

## Webhooks

### Instance API

```ts
const event = payments.webhooks.verify({
  payload,        // string | Buffer — RAW request body
  signature,      // x-webhook-signature header value
  timestamp,      // x-webhook-timestamp header value
  toleranceSeconds?: number,   // default 300
  now?: () => number,          // inject clock for tests
});
```

### Static API

For stateless verification without constructing a client:

```ts
import { Payments } from '@ambosstech/payments';

const event = Payments.webhooks.verify({
  secret: process.env.AMBOSS_WEBHOOK_SECRET,
  payload,
  signature,
  timestamp,
});
```

### Raw body matters

HMAC is computed over `${timestamp}.${rawBody}`. If your framework parsed JSON before your handler, the re-serialized bytes will not match. Capture the raw body before any parser runs.

**NestJS (Express)**

```ts
const app = await NestFactory.create(AppModule, { rawBody: true });
```

```ts
@Post('webhook')
handle(@Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
  return this.payments.webhooks.verify({
    payload: req.rawBody!,
    signature: headers['x-webhook-signature'],
    timestamp: headers['x-webhook-timestamp'],
  });
}
```

**Express**

```ts
app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const event = payments.webhooks.verify({
    payload: req.body, // Buffer because of express.raw
    signature: req.header('x-webhook-signature')!,
    timestamp: req.header('x-webhook-timestamp')!,
  });
  res.sendStatus(200);
});
```

**Fetch / Web standard**

```ts
const rawBody = await request.text();
const event = payments.webhooks.verify({
  payload: rawBody,
  signature: request.headers.get('x-webhook-signature')!,
  timestamp: request.headers.get('x-webhook-timestamp')!,
});
```

### Webhook error codes

All verification failures throw `WebhookVerificationError` with a typed `code`:

| Code                         | Meaning                                                                   |
| ---------------------------- | ------------------------------------------------------------------------- |
| `missing_secret`             | Constructor `webhookSecret` was not provided (instance API).              |
| `missing_signature`          | `signature` parameter was empty.                                          |
| `missing_timestamp`          | `timestamp` parameter was empty.                                          |
| `invalid_timestamp`          | `timestamp` is not numeric.                                               |
| `timestamp_out_of_tolerance` | Clock skew exceeded `toleranceSeconds`.                                   |
| `invalid_signature_format`   | Signature is not valid hex or has wrong length.                           |
| `signature_mismatch`         | HMAC did not match — wrong secret, tampered body, or wrong payload bytes. |
| `invalid_payload_json`       | Signature verified but body is not valid JSON.                            |

## API resources

Resource calls require `serviceApiKey`, except `payments.swaps`. Accessing `payments.environments`, `payments.wallets`, or `payments.transactions` without `serviceApiKey` throws `ConfigError`.

### Environments

```ts
await payments.environments.list();
await payments.environments.get(id);
await payments.environments.create({ name, type: 'SANDBOX' });
await payments.environments.delete(id);
```

### Wallets

```ts
await payments.wallets.list({ environmentId }); // returns trimmed wallets (no balance/nodes)
await payments.wallets.get(id); // returns the full wallet record
await payments.wallets.create({ environment_id, asset_id, name });
await payments.wallets.delete(id);
```

### Transactions

#### Finding transactions

```ts
await payments.transactions.findOne(id); // full transaction record
await payments.transactions.findMany({ wallet_id: walletId }); // { list, pagination, total_count }
```

`findMany` accepts the same input as the backend's transaction list query —
`environment_id`, `wallet_id`, `page: { limit, offset }`, and
`filter: { date_range, direction, status }`. Each item in `list` is a trimmed
record (no `payment_hash` / `payment_request` / `error` / etc.); use `findOne`
for the full transaction.

#### Receiving

`transactions.createReceive` generates a Lightning invoice for a wallet. Unlike
sending, the backend mints the invoice on the node itself — no vault password or
node macaroon needed, and it works the same for sandbox and live wallets.

```ts
const transaction = await payments.transactions.createReceive({
  wallet_id: walletId,
  amount: '1000', // in the wallet asset's base unit (sats for BTC)
  description: 'Order #1234', // optional
  expires_in_seconds: 3600, // optional
  idempotency_key, // optional
  metadata: { order_id: '1234' }, // optional, sent back on the webhook
});

transaction.payment_request; // the BOLT11 invoice to share with the payer
transaction.payment_hash;
```

To get a hosted payment page instead of showing the invoice yourself, add
`checkout`. Pass `checkout: {}` for a page with no URLs or branding.

```ts
const transaction = await payments.transactions.createReceive({
  wallet_id: walletId,
  amount: '21000',
  description: 'Order #42',
  checkout: {
    success_url: 'https://shop.example.com/orders/42/thanks', // optional
    return_url: 'https://shop.example.com/cart', // optional
    style_id: brandingId, // optional, see below
  },
});

transaction.checkout?.url; // https://ambosspay.com/checkout/<id>, send this to the payer
```

Set up brandings in the dashboard under **Checkout** > **Create branding**. The
branding ID is the last part of the branding page's URL.

`findOne` and `findMany` also return `checkout`. It is `null` for receives made
without one.

#### Hold receives

A hold receive is an invoice made with a payment hash you supply. When a payment
arrives the node holds it instead of settling, and you decide what happens: settle
it with the preimage, or cancel it and the payment goes back to the payer. Live BTC
wallets only, and the node's macaroon must allow `SettleInvoice` (bake and store a
new one if creating fails with `HOLD_INVOICE_SETTLE_NOT_PERMITTED`).

```ts
const transaction = await payments.transactions.createHoldReceive({
  wallet_id: walletId,
  payment_hash: paymentHash, // sha256 of a preimage only you know, hex
  amount_msat: '1000500',
  min_final_cltv_delta: 80, // optional, blocks the final HTLC must have left
  expires_in_seconds: 600, // optional
  description: 'Order #1234', // optional
  idempotency_key, // optional
  metadata: { order_id: '1234' }, // optional
});

transaction.hold?.state; // 'AWAITING_PAYMENT'
```

When the payment arrives, `hold.state` becomes `HELD` and the `payment.held` webhook
fires with `data.hold.htlc_expiry_height` (the earliest CLTV expiry among the held
HTLCs) and `data.hold.held_at_block_height`. Settle or cancel before that height:

```ts
await payments.transactions.settleHold(transaction.id, preimage); // payment.completed
await payments.transactions.cancelHold(transaction.id); // payment.failed
```

Settling a receive that is already settled returns it. A payment held past the
maximum hold time (24 hours), or close to its HTLC expiry, is canceled by the node.

#### Sending

`transactions.send` mirrors the dashboard send flow without the UI. It creates the
send transaction, decrypts the node admin macaroon **in-process** using the team
password (the password never leaves your process and is never sent to the API),
then executes the payment directly against the node's REST endpoint, resolving
with the terminal result.

```ts
const { transaction, payment } = await payments.transactions.send({
  walletId,
  password, // vault password — used only to decrypt the node macaroon locally
  teamId, // optional (Argon2 salt) — resolved from the wallet unless you override it
  destination: { bolt11: 'lnbc1...' },
  // or: destination: { lightningAddress: 'user@domain.com', amountSats: '1000' }
  onUpdate: ({ status }) => console.log(status), // 'IN_FLIGHT' | ...
});

payment.status; // 'SUCCEEDED' | 'FAILED'
payment.paymentHash;
```

To pay a **zero-amount** BOLT11 invoice, set the amount in sats:
`destination: { bolt11: 'lnbc1...', amountSats: '1000' }`. The API requires
`amountSats` for a zero-amount invoice and rejects it for an invoice that
already encodes an amount. `amountSats` is in sats for every wallet; a Taproot
Asset wallet pays it in the asset at the current exchange rate.

Base-asset wallets pay over LND; Taproot Asset wallets pay over litd — the SDK
selects the endpoint automatically from the wallet's asset. A wrong password
throws `DecryptionError`; a node-side failure throws `PaymentSendError`.

The first `send` for a wallet derives its node credentials (a few seconds of
Argon2id) and caches them in memory. Later sends reuse the cache, even when you
pass a different `password`; see [Preparing credentials](#preparing-credentials-for-sends-and-retries).

If the invoice was already paid (a genuine duplicate, or a replayed `idempotencyKey`), the backend returns the existing `COMPLETED` transaction instead of creating a new one; the SDK detects this and resolves immediately with `payment.status === 'SUCCEEDED'` without re-paying on the node. `payment.paymentPreimage` is `undefined` in this case — the transaction record doesn't store it.

To pay an invoice your own team issued — for example, your Taproot Asset wallet's invoice from your BTC wallet — pass `allowSelfPayment: true`. It is off by default.

To cap routing fees, pass `feeLimitSats` (the most the node may spend on fees, in sats). Without it the node is given no practical limit, so set one for production payouts — for example 1% of the amount with a small floor.

To cap how long the payment's HTLCs may stay locked, pass `cltvLimit` (in blocks). The node only picks routes whose total CLTV delta fits. Without it the node's own limit applies.

**Sandbox wallets** need no node or macaroon, but a non-empty `password` is
still mandatory so sandbox and production sends use the same call shape. Any
non-empty value such as `Password123` works because sandbox settlement does not
use it. `payment` comes back `null`; observe the outcome
via webhooks or by polling the transaction status. The backend settles
asynchronously per the `amb_sandbox_behavior` metadata (`complete` / `fail` /
`expire`; default `expire`):

```ts
const { transaction, payment } = await payments.transactions.send({
  walletId, // a sandbox wallet
  password: 'Password123', // any non-empty value works in sandbox
  destination: { bolt11: 'lnbc1...' },
  metadata: { amb_sandbox_behavior: 'complete' }, // force success in sandbox
});

payment; // null — settlement happens server-side
```

#### Preparing credentials for sends and retries

`prepareSend` fetches a wallet's send context and node permissions, performs the
two Argon2id passes, and caches only the decrypted macaroon. `send` and
`retryPayment` both use this cache. `send` fills it too when it is empty, so
`prepareSend` only moves the cost ahead of the first payment. `send` still
requires a non-empty `password`; `retryPayment` has no password parameter.

```ts
await payments.transactions.prepareSend({ walletId, password });

payments.transactions.isSendReady(walletId); // true — macaroon is in memory

payments.transactions.forgetSend(walletId); // drop it again
```

Pass `send` to the constructor to start this during startup instead:

```ts
const payments = new Payments({
  serviceApiKey,
  send: [{ walletId, password }],
});

// ...prepared in the background; poll until it lands
payments.transactions.isSendReady(walletId);
```

The constructor form is fire-and-forget and **ignores failures**. Use
`await prepareSend(...)` when you need to observe preparation errors.

Notes:

- **Argon2id runs on a shared worker thread**, so its CPU-bound work does not
  block the event loop.
- Each wallet costs its own derivation, so a long `send` list takes a while.
  Entries are prepared one at a time (running them concurrently would not
  overlap anything).
- `isSendReady` is `false` while a preparation is still running, `true` only
  once the macaroon is resident.
- While credentials are cached, `send` uses them and does not check the
  `password` you pass. A wrong password fails only the send that has to derive.
  A failed derivation is never cached.
- Concurrent sends and `prepareSend` calls for one wallet share a single
  derivation.
- The cache has no expiry, and the first `send` fills it. Call
  `forgetSend(walletId)` to pick up rotated node credentials — or to stop
  holding decrypted node admin access in memory once a run of sends is finished. Only the macaroon is retained; the Argon2 master key
  is discarded after the decrypt.
- Sandbox wallets can prepare too; this only caches the fact that no node
  payment is needed.

#### Retrying a failed send

`transactions.retryPayment(paymentId)` retries a `FAILED` send without minting
a new invoice: it looks up the transaction, checks it is retryable (status
`FAILED`, invoice not expired), then pays its existing `payment_request`
directly against the node. It never calls `create_send` — doing so would
persist a second transaction row for the same invoice instead of letting the
existing failed row's status update. It throws a `PaymentSendError` if the
transaction isn't retryable.

```ts
const { transaction, payment } = await payments.transactions.retryPayment(paymentId);
```

To retry a self-payment, pass the flag again:
`retryPayment(paymentId, { allowSelfPayment: true })`. `feeLimitSats` and `cltvLimit` work the same way.

It relies on a cached macaroon: call `prepareSend({ walletId, password })`
or `send` before retrying. Without one, it fails with a `PaymentSendError` asking you to
prepare the wallet first.

### Swaps

Let a payer pay a receive with a stablecoin, such as USDT on Tron. These calls
need no API key. The receive must be on a live BTC wallet.

```ts
const options = await payments.swaps.options(transaction.id);
// [{ source_chain: 'tron', source_asset: 'USDT', decimals: 6, amount_in: '21450000', ... }]

const swap = await payments.swaps.create({
  transaction_id: transaction.id,
  source_chain: 'tron',
  source_asset: 'USDT',
  refund_address: payerTronAddress, // the payer's address on the same chain
});

swap.deposit_address; // show to the payer
swap.amount_in; // exact amount to send, in the asset base unit
swap.deposit_memo; // add it when it is not null
swap.expires_at; // the payer must send before then
```

`options` returns estimates; `create` returns the exact amount and reuses an
open quote for the same route and refund address. Call these from your server. The receive completes, and `payment.completed`
fires, when the swap pays the invoice. A failed swap refunds to
`refund_address`.

## Examples

Runnable scripts live in [`examples/`](./examples). They run against a live API
using credentials from `examples/.env` (gitignored):

```bash
pnpm build
cp examples/.env.example examples/.env   # then fill in AMBOSS_API_KEY
node --env-file=examples/.env examples/send.ts
```

`send.ts` lists your environments and wallets, then optionally sends a payment.
See [`examples/README.md`](./examples/README.md) for details.

`verify-webhook.mjs` / `verify-webhook.cjs` need no API key — they sign and
verify a webhook offline, exercising the ESM and CJS builds respectively.
They double as the CI check for the dual build (`pnpm run test:examples`).

## Errors

API errors thrown by resource calls are typed as `ApiError`:

```ts
import { ApiError, ConfigError, NetworkError } from '@ambosstech/payments';

try {
  await payments.wallets.list({ environmentId });
} catch (err) {
  if (err instanceof ApiError) {
    console.error(err.status, err.message, err.graphqlErrors);
  } else if (err instanceof ConfigError) {
    console.error('SDK misconfigured:', err.message);
  } else if (err instanceof NetworkError) {
    console.error('Network failure:', err.message);
  } else {
    throw err;
  }
}
```

## Signature algorithm

```
expected = HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
header   = expected.toString('hex')
```

Comparison uses `crypto.timingSafeEqual`.

## License

MIT
