# Integrating Amboss Payments

A self-contained guide to accepting and sending Bitcoin Lightning payments
with [`@ambosstech/payments`](https://www.npmjs.com/package/@ambosstech/payments).
It covers everything from install to production checklist — you can also hand
this single file to an AI coding agent as the spec for your integration.

## What you get

- **Receive** — mint Lightning (BOLT11) invoices for any of your wallets.
- **Send** — pay BOLT11 invoices or Lightning addresses from your wallets.
- **Webhooks** — signed `payment.pending` / `payment.completed` /
  `payment.failed` events pushed to your endpoint.
- **Sandbox environments** — test the full flow with no real money and no
  Lightning node.

## Prerequisites

| Requirement                 | Where to get it                                                        |
| --------------------------- | ---------------------------------------------------------------------- |
| Node.js ≥ 18.18             | Uses native `fetch` and `crypto`; no polyfills needed.                 |
| Service API key             | Amboss dashboard → API keys. Sent as the `x-api-key` header.           |
| Webhook secret              | Amboss dashboard → webhook settings (only if you consume webhooks).    |
| Vault password (sends only)  | Your vault password — used locally to decrypt the node macaroon.      |

```bash
npm install @ambosstech/payments   # or: pnpm add @ambosstech/payments
```

The package ships both ESM and CommonJS builds (`import` and `require()` both
work). `@ambosstech/core` comes along as a transitive dependency — do not
install it directly.

## Step 1 — Create the client

```ts
import { Payments } from '@ambosstech/payments';

const payments = new Payments({
  serviceApiKey: process.env.AMBOSS_API_KEY, // required for API calls
  webhookSecret: process.env.AMBOSS_WEBHOOK_SECRET, // required for webhook verify
});
```

All options:

```ts
new Payments({
  serviceApiKey?: string, // omit for webhook-only usage
  webhookSecret?: string, // omit if you only call the API
  baseUrl?: string,       // default: https://app.amboss.tech/graphql
  fetch?: typeof fetch,   // override for tests / non-Node runtimes
  timeoutMs?: number,     // default: 30000
  send?: Array<{ walletId, password?, teamId? }>, // pre-cache retry credentials — see Step 4
});
```

Keep both secrets in environment variables — never in source control.

## Step 2 — Find (or create) an environment and wallet

Environments separate sandbox from production. Wallets live inside an
environment and hold one asset (e.g. BTC).

```ts
// discover what you already have
const environments = await payments.environments.list();
const wallets = await payments.wallets.list({
  environmentId: environments[0].id,
});

// or create a sandbox environment to test in
const sandbox = await payments.environments.create({
  name: 'integration-tests',
  type: 'SANDBOX',
});
```

`wallets.list` returns trimmed records; `wallets.get(id)` returns the full
wallet including balance.

## Step 3 — Receive a payment

`createReceive` mints a BOLT11 Lightning invoice server-side. No node
credentials or password needed, and it works identically for sandbox and live
wallets.

```ts
const transaction = await payments.transactions.createReceive({
  wallet_id: walletId,
  amount: '1000', // in the wallet asset's base unit (sats for BTC)
  description: 'Order #1234', // optional
  expires_in_seconds: 3600, // optional
  idempotency_key: orderId, // optional but recommended — safe retries
  metadata: { order_id: orderId }, // optional, sent back on the webhook
});

transaction.payment_request; // BOLT11 invoice — show this to the payer (QR/link)
transaction.payment_hash; // correlate with the webhook event later
```

Do not poll for settlement — consume the `payment.completed` webhook (Step 5).

### Checkout links

To send the payer to a hosted payment page instead of showing the invoice
yourself, add `checkout` to the same call:

```ts
const transaction = await payments.transactions.createReceive({
  wallet_id: walletId,
  amount: '21000',
  description: 'Order #42',
  idempotency_key: orderId,
  checkout: {
    success_url: 'https://shop.example.com/orders/42/thanks', // optional
    return_url: 'https://shop.example.com/cart', // optional
    style_id: brandingId, // optional, from Checkout > Create branding in the dashboard
  },
});

transaction.checkout?.url; // https://ambosspay.com/checkout/<id>
```

Pass `checkout: {}` for a page with no URLs or branding. The page lives as long
as the invoice. Still wait for the `payment.completed` webhook before you ship
the order: the payer might never reach your `success_url`.

### Hold receives

`createHoldReceive` makes an invoice with a payment hash you supply, in
millisatoshis. The node holds an incoming payment until you call
`settleHold(transactionId, preimage)` or `cancelHold(transactionId)`. Live BTC
wallets only, and the node's macaroon must allow `SettleInvoice`.

```ts
const transaction = await payments.transactions.createHoldReceive({
  wallet_id: walletId,
  payment_hash: paymentHash,
  amount_msat: '1000500',
});
```

When a payment arrives, `transaction.hold.state` becomes `HELD` and the
`payment.held` webhook carries `data.hold.htlc_expiry_height` and
`data.hold.held_at_block_height`. Settle or cancel before that expiry height.
The node cancels a payment held for more than 24 hours.

### Paying with a stablecoin

A payer without Lightning can pay the same receive with a stablecoin, such as
USDT on Tron. The swap converts their deposit and pays the invoice for them.
These two calls need no API key, so `payments.swaps` works without
`serviceApiKey`. The receive must be on a live BTC wallet.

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

`options` gives an estimate; `create` gives the exact amount. Calling `create`
again for the same route and refund address returns the open quote, not a new
address. Call it from your server: the API does not accept browser calls from
other sites. When the
swap pays the invoice, the receive completes and `payment.completed` fires as
usual. If the payment cannot complete, the funds go back to `refund_address`.

## Step 4 — Send a payment

`send` creates the transaction, decrypts your node's admin macaroon
**in-process** using the vault password (the password never leaves your
process and is never sent to the API), then executes the payment against the
node and resolves with the terminal result.

```ts
const { transaction, payment } = await payments.transactions.send({
  walletId,
  password: process.env.VAULT_PASSWORD, // real vault password for live wallets
  teamId, // optional — resolved from the wallet unless you override it
  destination: { bolt11: 'lnbc1...' },
  // or: destination: { lightningAddress: 'user@domain.com', amountSats: '1000' }
  idempotencyKey: payoutId, // recommended — prevents double-sends on retry
  onUpdate: ({ status }) => console.log(status), // in-flight progress
});

payment.status; // 'SUCCEEDED' | 'FAILED'
payment.paymentHash;
```

Notes:

- For a **zero-amount** BOLT11 invoice, add `amountSats` to the destination.
  It is required there, and the API rejects it for an invoice that already
  encodes an amount. `amountSats` is in sats for both base-asset and
  Taproot Asset wallets; a Taproot Asset wallet pays it in the asset at the
  current exchange rate.
- Base-asset wallets pay over LND; Taproot Asset wallets over litd — the SDK
  picks the endpoint from the wallet's asset automatically.
- Wrong password → `DecryptionError`. Node-side failure → `PaymentSendError`.
- If the invoice was already paid (duplicate, or a replayed `idempotencyKey`), the SDK detects the returned `COMPLETED` transaction and resolves with `payment.status === 'SUCCEEDED'` without re-paying on the node. `payment.paymentPreimage` is `undefined` in this case.
- To pay an invoice your own team issued (for example, your Taproot Asset wallet's invoice from your BTC wallet), pass `allowSelfPayment: true`. It is off by default.
- Pass `feeLimitSats` to cap routing fees, in sats. Without it the node is given no practical limit, so set one for production payouts (for example 1% of the amount with a small floor). `retryPayment` takes it too.
- Pass `cltvLimit` to cap how many blocks the payment's HTLCs may stay locked. The node only picks routes whose total CLTV delta fits. `retryPayment` takes it too.

**Sandbox wallets** need no node, but a non-empty `password` remains mandatory
so the sandbox request matches production. Any non-empty value such as
`Password123` works because sandbox does not use it. The backend settles the
transaction asynchronously and `payment` resolves `null`. Control the outcome
with metadata and observe it via webhooks:

```ts
await payments.transactions.send({
  walletId: sandboxWalletId,
  password: 'Password123', // any non-empty value works in sandbox
  destination: { bolt11: 'lnbc1...' },
  metadata: { amb_sandbox_behavior: 'complete' }, // 'complete' | 'fail' | 'expire' (default)
});
```

### Preparing credentials for sends and retries

The first `send` for a wallet derives its node credentials (7 to 15 s) and
caches them in memory. Later sends reuse them and skip that cost, even when you
pass a different `password`. `retryPayment` takes no password argument and uses
the same cache. To pay the derivation cost before the first payment, prepare the
wallet at startup:

```ts
const payments = new Payments({
  serviceApiKey: process.env.AMBOSS_API_KEY,
  send: [{ walletId, password: process.env.VAULT_PASSWORD }],
});
```

or explicitly, when you want to await it:

```ts
await payments.transactions.prepareSend({
  walletId,
  password: process.env.VAULT_PASSWORD,
});
```

Either way the wallet's macaroon ends up decrypted in memory for `send` and
`retryPayment`:

```ts
payments.transactions.isSendReady(walletId); // true once prepared
await payments.transactions.send({
  walletId,
  password: process.env.VAULT_PASSWORD,
  destination: { bolt11: 'lnbc1...' },
});
```

Three things to plan around:

- **Always pass `password` to `send`.** It is required on every call, but it is
  not checked while credentials for the wallet are cached. A wrong password
  fails only the send that has to derive. Concurrent sends for one wallet share
  one derivation.
- **Argon2id runs on a shared worker thread.** Its CPU work does not block the
  event loop. The constructor `send` option prepares retry credentials in the
  background.
- **You are holding node admin credentials in memory** from the first `send` or
  `prepareSend` until you drop them, which is what makes sends fast. Call
  `payments.transactions.forgetSend(walletId)` to release them, and to pick up
  rotated node credentials — there is no expiry. The Argon2 master key is never
  cached; only the one wallet's macaroon is.

### Looking up transactions

```ts
const transaction = await payments.transactions.findOne(transactionId);

const { list, pagination, total_count } = await payments.transactions.findMany({
  wallet_id: walletId,
  filter: { status: 'COMPLETED', direction: 'SEND' }, // optional
  page: { limit: 20, offset: 0 }, // optional
});
```

`findOne` returns the full transaction record. `findMany` returns trimmed
records (no `payment_hash` / `payment_request` / `error`) — use `findOne` when
you need those fields for one transaction.

## Step 5 — Consume webhooks

Amboss signs every webhook: HMAC-SHA256 over `${timestamp}.${rawBody}`, sent
in the `x-webhook-signature` and `x-webhook-timestamp` headers. `verify`
checks the signature (timing-safe) and timestamp tolerance (default 300s),
then returns the parsed, fully-typed event.

**Critical: verify against the RAW request body.** If your framework parses
JSON before your handler, re-serialized bytes will not match the signature.

```ts
// Express
import express from 'express';

app.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const event = payments.webhooks.verify({
      payload: req.body, // Buffer, thanks to express.raw
      signature: req.header('x-webhook-signature')!,
      timestamp: req.header('x-webhook-timestamp')!,
    });

    switch (event.event_type) {
      case 'payment.completed':
        // fulfill the order; correlate via event.data.payment_details.payment_hash
        break;
      case 'payment.failed':
        // mark as failed / retry
        break;
      case 'payment.pending':
        // optional: show "payment detected" state
        break;
    }
    res.sendStatus(200);
  } catch {
    res.sendStatus(400); // signature failed — do NOT process the body
  }
});
```

Other runtimes:

```ts
// NestJS (Express adapter): enable raw body capture at bootstrap
const app = await NestFactory.create(AppModule, { rawBody: true });
// then in the handler: payload: req.rawBody

// Fetch / Web-standard (Next.js route handlers, Cloudflare Workers, ...):
const event = payments.webhooks.verify({
  payload: await request.text(),
  signature: request.headers.get('x-webhook-signature')!,
  timestamp: request.headers.get('x-webhook-timestamp')!,
});
```

No client needed? Verify statelessly:

```ts
import { Payments } from '@ambosstech/payments';

const event = Payments.webhooks.verify({
  secret: process.env.AMBOSS_WEBHOOK_SECRET,
  payload: rawBody,
  signature,
  timestamp,
});
```

### Event shape

```ts
PaymentEvent {
  id: string;
  wallet_id: string;
  node_id: string | null;
  event_type: 'payment.pending' | 'payment.held' | 'payment.completed' | 'payment.failed';
  environment: 'sandbox' | 'production';
  environment_id: string;
  data: {
    id: string;
    amount: AssetAmount;            // { amount, asset_id, precision, asset_symbol }
    fee: AssetAmount | null;
    settle_amount: AssetAmount;
    status: 'pending' | 'completed' | 'failed';
    direction: 'send' | 'receive';
    expires_at: string | null;
    settled_at: string | null;
    description: string | null;
    exchange_rate: string | null;
    metadata: Record<string, unknown> | null;
    payment_details: {
      payment_hash: string;
      payment_type: 'bolt11' | 'bolt12' | 'onchain' | 'lnurl';
      payment_request: string;
    };
    hold?: {                        // hold receives only
      amount_msat: string;
      min_final_cltv_delta: number;
      held_at: string | null;
      htlc_expiry_height: number | null;
      held_at_block_height: number | null;
    } | null;
  };
}
```

Verification failures throw `WebhookVerificationError` with a typed `code`
(`signature_mismatch`, `timestamp_out_of_tolerance`, ...) — see the
[package README](../packages/payments/README.md#webhook-error-codes) for the
full table.

## Error handling

Every API call can throw one of three typed errors:

```ts
import { ApiError, ConfigError, NetworkError } from '@ambosstech/payments';

try {
  await payments.wallets.list({ environmentId });
} catch (err) {
  if (err instanceof ApiError) {
    // the API rejected the call — err.status, err.graphqlErrors
  } else if (err instanceof NetworkError) {
    // transport failure / timeout — err.cause; safe to retry
  } else if (err instanceof ConfigError) {
    // SDK misconfigured (e.g. missing serviceApiKey) — fix your setup
  } else {
    throw err;
  }
}
```

Send-specific: `DecryptionError` (wrong vault password) and `PaymentSendError`
(node rejected or failed the payment).

## Production checklist

- [ ] `AMBOSS_API_KEY` and `AMBOSS_WEBHOOK_SECRET` come from your secret
      manager, not source control.
- [ ] Webhook endpoint verifies the signature against the **raw** body and
      returns 400 on `WebhookVerificationError`.
- [ ] Fulfillment is driven by `payment.completed` webhooks, not by polling
      or by the invoice being created.
- [ ] Webhook handling is idempotent — the same event id processed twice must
      not double-fulfill.
- [ ] `idempotency_key` / `idempotencyKey` set on receives and sends so your
      retries are safe.
- [ ] Sends handle `DecryptionError` / `PaymentSendError` distinctly.
- [ ] Every send includes a non-empty password; live uses the real team
      password, while sandbox may use a placeholder such as `Password123`.
- [ ] `forgetSend` runs when node credentials rotate; `retryPayment` needs a
      prior `send` or `prepareSend` for its wallet.
- [ ] The full flow was exercised against a `SANDBOX` environment first
      (`amb_sandbox_behavior: 'complete' | 'fail' | 'expire'` covers all
      outcomes).

## Further reference

- [`packages/payments/README.md`](../packages/payments/README.md) — full API
  reference for every resource and error code.
- [`packages/payments/examples/`](../packages/payments/examples) — runnable
  `receive.ts` / `send.ts` scripts against the live API.
- Working on this repo itself (or pointing an agent at it)? Start at
  [`AGENTS.md`](../AGENTS.md).
