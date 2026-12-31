# AGENTS.md

Guide for AI coding agents (and humans) working in this repo. Integrating the
published SDK into your own product instead? Read
[`docs/INTEGRATION.md`](./docs/INTEGRATION.md) — it is self-contained.

## Project overview

Monorepo of Amboss TypeScript SDKs. Two packages:

| Package                | Path                | Purpose                                              |
| ---------------------- | ------------------- | ---------------------------------------------------- |
| `@ambosstech/core`     | `packages/core`     | Shared client, errors, GraphQL transport             |
| `@ambosstech/payments` | `packages/payments` | Payments API: environments, wallets, transactions, swaps, webhooks |

## Commands

```bash
pnpm install                # install all deps
pnpm build                  # build all packages (core first, then payments)
pnpm test                   # build core, then run all tests (tsx --test)
pnpm typecheck              # build core, then typecheck all packages
pnpm format                 # prettier --write .
pnpm format:check           # prettier --check .
pnpm clean                  # rm dist in all packages

# Per-package (run from repo root)
pnpm --filter @ambosstech/core run build
pnpm --filter @ambosstech/payments run codegen    # regenerate GraphQL SDK from schema
pnpm --filter @ambosstech/core run refresh-schema # pull latest schema from app.amboss.tech
```

## Architecture

### `packages/core` — `@ambosstech/core`

Shared HTTP/GraphQL transport. Not consumed directly by end users.

- `AmbossClient` — base class; wraps `graphql-request`. Accepts
  `{ apiKey?, serviceApiKey?, baseUrl?, fetch?, timeoutMs? }`.
  Default `baseUrl`: `https://app.amboss.tech/graphql`.
- Two auth headers: `apiKey` is sent as `Authorization: Bearer ...`
  (cross-product key); `serviceApiKey` is sent as `x-api-key`
  (scoped payments key). Payments resources require `serviceApiKey`.
- `requireApiKey(operation)` / `requireServiceApiKey(operation)` — throw
  `ConfigError` when the key is missing. Called by resource getters.
- `gqlRequest<TData, TVariables>` — typed GraphQL request with error translation.
- `translateError(err)` — maps `ClientError` → `ApiError`, `Error` → `NetworkError`.
- **Errors**: `AmbossSdkError` (base) → `ConfigError`, `ApiError`
  (has `.status`, `.graphqlErrors`), `NetworkError` (has `.cause`).
- Exposes `./schema` export pointing at `schema/amboss.graphql`.

### `packages/payments` — `@ambosstech/payments`

Payments API client. `Payments` extends `AmbossClient`.

```ts
new Payments({
  serviceApiKey?: string, // scoped payments key (x-api-key); omit for webhook-only use
  webhookSecret?: string, // omit if you only call the API
  baseUrl?: string,
  fetch?: typeof fetch,
  timeoutMs?: number,
  send?: readonly PrepareSendParams[], // retry credentials to prepare in the background
});
```

Resource getters are lazy and call `requireServiceApiKey`:

| Getter          | Class          | Operations                                                    |
| --------------- | -------------- | ------------------------------------------------------------- |
| `.environments` | `Environments` | `list()`, `get(id)`, `create(input)`, `delete(id)`            |
| `.wallets`      | `Wallets`      | `list({ environmentId })`, `get(id)`, `create(input)`, `delete(id)` |
| `.transactions` | `Transactions` | `findOne(id)`, `findMany(params)`, `createReceive(input)`, `createHoldReceive(input)`, `settleHold(transactionId, preimage)`, `cancelHold(transactionId)`, `send(params)`, `retryPayment(paymentId, options?)`, `prepareSend(params)`, `isSendReady(walletId)`, `forgetSend(walletId)` |
| `.swaps`        | `Swaps`        | `options(transactionId)`, `create(input)` — does NOT require any API key (public stablecoin swap API) |
| `.webhooks`     | `Webhooks`     | `verify(input)` — does NOT require any API key                |

`Payments.webhooks` is also a static reference to `Webhooks` for stateless use.

#### Transactions

- `createReceive` mints a Lightning invoice server-side — no password or
  macaroon needed; identical for sandbox and live wallets. With `checkout` it
  also creates a hosted checkout link (`transaction.checkout.url`);
  `findOne`/`findMany` return `checkout` too.
- `send` creates the send transaction, decrypts the node admin macaroon
  **in-process** using the vault password (never sent to the API), then pays
  directly against the node's REST endpoint. Base-asset wallets pay over LND;
  Taproot Asset wallets over litd. A non-empty `password` is mandatory for
  sandbox and live sends so their call shapes match. Live requires the real
  vault password; sandbox accepts any non-empty value because it does not use
  it. The backend settles sandbox sends asynchronously (`payment` resolves
  `null`); behavior is driven by
  `metadata.amb_sandbox_behavior` (`complete` / `fail` / `expire`).
- Send errors: wrong password → `DecryptionError`; node-side failure →
  `PaymentSendError`.
- `retryPayment(paymentId)` retries a `FAILED` send **without calling
  `create_send`**: looks up the transaction, validates it is retryable
  (status `FAILED`, invoice not expired), then pays its existing
  `payment_request` directly against the node — reusing `send()`'s
  node-execution step, not its `create_send` step. Calling `create_send`
  again would persist a second `payments_transaction` row for the same
  invoice instead of letting the existing failed row's status update.
  Throws `PaymentSendError` if the transaction isn't retryable.
  `options.allowSelfPayment` and `options.feeLimitSats` work like the `send`
  parameters (`feeLimitSats` caps routing fees; unset, the node gets 2^32 sats). Takes no
  password — it reads the wallet's macaroon from the send cache (filled by
  `prepareSend` or `send`) and fails when nothing is cached.
- The live `send` path resolves a **prepare** step (wallet send context →
  `GetWalletSendContext`; node permissions → `GetWalletNodePermissions`; two
  Argon2id passes; nip44 decrypt) and then runs the payment itself
  (`CreateSendTransaction` + node REST call). `send` and `prepareSend` both go
  through one cached derivation per wallet; `isSendReady(walletId)` reports
  whether a macaroon is resident and `forgetSend(walletId)` drops it.
  `PaymentsConfig.send` prepares credentials for an array of wallets from
  the constructor, sequentially and fire-and-forget (per-wallet errors swallowed
  there; a missing `serviceApiKey` still throws from the constructor).
- **Cache rule:** `send`, `prepareSend` and `retryPayment` share one per-wallet
  cache. A cache hit wins even when `send` is given a `password`, so a wrong
  password does not fail a send while credentials are cached. The first `send`
  fills an empty cache. The cache is not keyed by credentials and has no
  expiry: `forgetSend` is the only way to drop it or to pick up rotated node
  credentials.
- Remaining invariants, each with a regression test in
  `transactions.send.test.ts`:
  - Only the **macaroon** is retained, never `masterKey` / `masterPasswordHash`.
  - A failed derivation is never cached, and concurrent sends share one
    derivation. A sender that joined a derivation which then failed derives
    again with its own credentials, so one caller's bad password cannot fail
    another's send.
  - `forgetSend` mid-preparation wins: a result landing afterwards is discarded
    rather than resurrecting the macaroon.
- Argon2id runs on a shared worker thread, so it does not block the event loop.
  Prepare is still asynchronous because it includes API calls and CPU work.

#### Webhooks

HMAC-SHA256 over `${timestamp}.${rawBody}`, compared with `timingSafeEqual`.
Default tolerance 300s. Failure codes on `WebhookVerificationError.code`:
`missing_secret` | `missing_signature` | `missing_timestamp` |
`invalid_timestamp` | `timestamp_out_of_tolerance` | `invalid_signature_format` |
`signature_mismatch` | `invalid_payload_json`.

Event payload types (`src/types/webhooks.ts`): `PaymentEvent`,
`PaymentEventData`, `PaymentEventType`
(`payment.pending` | `payment.completed` | `payment.failed`), `PaymentType`
(`bolt11` | `bolt12` | `onchain` | `lnurl`), `AssetAmount`.

#### GraphQL codegen

Operations live in `src/operations/*.graphql`. Generated client in
`src/generated/sdk.ts`. Run
`pnpm --filter @ambosstech/payments run codegen` after changing operations or
the schema.

#### Examples

Runnable scripts in `packages/payments/examples/` (`receive.ts`, `send.ts`) run
against the live API with credentials from `examples/.env` (gitignored; copy
`examples/.env.example`). `verify-webhook.mjs`/`verify-webhook.cjs` need no
credentials (webhook verification is offline) and run in CI as
`pnpm run test:examples`, exercising the built `dist`/`dist-cjs` output of
both packages — the regression check for the dual build. `send.cts`/
`receive.cts` are CJS counterparts of `send.ts`/`receive.ts` that are only
type-checked in CI (`pnpm run typecheck:examples`), never executed, since
running them would hit the live API the same as their `.ts` counterparts.

## Key constraints

- Source is ESM (`"type": "module"`), all relative imports must use `.js`
  extensions; each package builds a `require()`-compatible CommonJS output
  (`dist-cjs/`) alongside the ESM one (`dist/`) so both `import` and
  `require()` consumers work.
- Node ≥ 18.18 required (native `fetch`, `crypto`).
- `@ambosstech/core` must be built before `@ambosstech/payments` — root
  `build`/`test`/`typecheck` scripts handle the order.
- No framework dependencies. `fetch` is injectable for tests / other runtimes.
- Never commit files matching `.gitignore` (e.g. `examples/.env`).

## Releases

[release-please](https://github.com/googleapis/release-please) drives releases
from conventional commits on `main`; merging the release PR publishes to npm
via OIDC trusted publishing (pnpm ≥ 11). Use conventional commit messages
(`feat:`, `fix:`, `docs:`, ...) — they determine version bumps.

## Docs to keep in sync

When you change the public API surface, update all of:

1. `packages/payments/README.md` — package reference
2. `docs/INTEGRATION.md` — business integration guide
3. This file's resource table
