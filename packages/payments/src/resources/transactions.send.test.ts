import assert from 'node:assert/strict';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { afterEach, describe, it } from 'node:test';

import { argon2id } from '@noble/hashes/argon2';
import { bytesToHex } from '@noble/hashes/utils';
import type { GraphQLClient } from 'graphql-request';

import { nip44Encrypt } from '../crypto/nip44.js';
import type { SendAssetPaymentBody } from '../node/types.js';
import { Transactions } from './transactions.js';
import { FIXED_AMOUNT_BOLT11, ZERO_AMOUNT_BOLT11 } from './bolt11.fixtures.js';

const PASSWORD = 'hunter2-pw'; // >= 8 chars: Argon2 salts (the password, in the 2nd hash) must be >= 8 bytes
const TEAM_ID = '11111111-1111-1111-1111-111111111111';
const MACAROON_HEX = '0201036c6e6402240a';
const SYMMETRIC_KEY = bytesToHex(new Uint8Array(64).map((_, i) => (i * 5 + 1) & 0xff));

let server: Server | undefined;
let lastBody: unknown;
afterEach(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
  lastBody = undefined;
});

async function startNode(lines: object[]): Promise<string> {
  server = createServer(async (req, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    lastBody = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    res.writeHead(200, { 'content-type': 'application/json' });
    for (const line of lines) res.write(`${JSON.stringify(line)}\n`);
    res.end();
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('no address');
  return `http://127.0.0.1:${addr.port}`;
}

type WalletAssetType = 'BASE_ASSET' | 'TAPROOT_ASSET';

// 33-byte compressed pubkey, as the API returns a taproot asset group key.
const GROUP_KEY_HEX = `02${'ab'.repeat(32)}`;

const walletAsset = (assetType: WalletAssetType): object =>
  assetType === 'TAPROOT_ASSET'
    ? { id: 'a1', type: assetType, taproot_asset_details: { group_key: GROUP_KEY_HEX } }
    : { id: 'a1', type: assetType };

const walletSockets = (assetType: WalletAssetType, restHost: string): object =>
  assetType === 'TAPROOT_ASSET'
    ? { id: 's1', lnd: null, litd: { id: 't1', rest: restHost } }
    : { id: 's1', lnd: { id: 'l1', rest: restHost }, litd: null };

/**
 * Fake GraphQLClient that answers the operations send() issues.
 *
 * The node credentials are always encrypted for `TEAM_ID`. `walletTeamId` is
 * the team the *wallet* reports; pointing it elsewhere models a wallet whose
 * credentials only an explicit `teamId` override can decrypt.
 */
function fakeClient(
  restHost: string,
  environmentType: 'LIVE' | 'SANDBOX' = 'LIVE',
  createSendTransaction: object = {
    id: 'tx1',
    status: 'PENDING',
    payment_request: FIXED_AMOUNT_BOLT11,
  },
  walletTeamId: string = TEAM_ID,
  assetType: WalletAssetType = 'BASE_ASSET',
): GraphQLClient {
  const masterKey = bytesToHex(argon2id(PASSWORD, TEAM_ID, { dkLen: 32, t: 3, m: 64000, p: 4 }));
  const encrypted_symmetric_key = nip44Encrypt(SYMMETRIC_KEY, masterKey);
  const encrypted_macaroon = nip44Encrypt(MACAROON_HEX, SYMMETRIC_KEY);

  const request = async ({ document }: { document: string }): Promise<unknown> => {
    if (document.includes('GetWalletSendContext')) {
      return {
        payment: {
          wallet: {
            find_one: {
              id: 'w1',
              team_id: walletTeamId,
              environment: { id: 'e1', type: environmentType },
            },
          },
        },
      };
    }
    if (document.includes('GetWalletNodePermissions')) {
      return {
        payment: {
          wallet: {
            find_one: {
              id: 'w1',
              asset: walletAsset(assetType),
              node_permissions: {
                id: 'np1',
                encrypted_symmetric_key,
                nodes: [
                  {
                    id: 'n1',
                    node_id: 'node-1',
                    network: 'regtest',
                    encrypted_macaroon,
                    tls_cert: null,
                    sockets: walletSockets(assetType, restHost),
                  },
                ],
              },
            },
          },
        },
      };
    }
    if (document.includes('CreateSendTransaction')) {
      return {
        payment: {
          transaction: {
            create_send: createSendTransaction,
          },
        },
      };
    }
    throw new Error(`unexpected document: ${document.slice(0, 40)}`);
  };

  return { request } as unknown as GraphQLClient;
}

/** Wraps a fake client so a test can assert which operations were issued. */
function withCallLog(inner: GraphQLClient): { client: GraphQLClient; ops: string[] } {
  const ops: string[] = [];
  const innerRequest = (inner as unknown as { request: (args: unknown) => Promise<unknown> })
    .request;
  const request = async (args: { document: string }): Promise<unknown> => {
    ops.push(args.document);
    return innerRequest(args);
  };
  return { client: { request } as unknown as GraphQLClient, ops };
}

const countOf = (ops: readonly string[], operation: string): number =>
  ops.filter((document) => document.includes(operation)).length;

describe('Transactions.send', () => {
  it('decrypts the macaroon, creates the send, and pays via the LND node', async () => {
    const host = await startNode([
      { result: { status: 'IN_FLIGHT' } },
      { result: { status: 'SUCCEEDED', payment_hash: 'ph', fee_sat: '1' } },
    ]);
    const transactions = new Transactions(fakeClient(host));

    const statuses: string[] = [];
    const result = await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      onUpdate: (p) => statuses.push(p.status),
    });

    assert.ok(result.payment); // live wallet pays over the node
    assert.equal(result.payment.status, 'SUCCEEDED');
    assert.equal(result.payment.paymentHash, 'ph');
    assert.equal(result.transaction.payment_request, FIXED_AMOUNT_BOLT11);
    assert.deepEqual(statuses, ['IN_FLIGHT', 'SUCCEEDED']);
    assert.equal((lastBody as { fee_limit_sat: string }).fee_limit_sat, '4294967296');
  });

  it('sends amountSats for a bolt11 destination to create_send as request.amount', async () => {
    const inner = fakeClient('http://127.0.0.1:1', 'SANDBOX');
    const innerRequest = (inner as unknown as { request: (args: unknown) => Promise<unknown> })
      .request;
    let createSendVariables: unknown;
    const request = async (args: { document: string; variables?: unknown }): Promise<unknown> => {
      if (args.document.includes('CreateSendTransaction')) createSendVariables = args.variables;
      return innerRequest(args);
    };
    const transactions = new Transactions({ request } as unknown as GraphQLClient);

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: ZERO_AMOUNT_BOLT11, amountSats: '250' },
    });

    assert.deepEqual(createSendVariables, {
      input: { wallet_id: 'w1', request: { bolt11: ZERO_AMOUNT_BOLT11, amount: '250' } },
    });
  });

  it('passes amountSats as amt for a zero-amount invoice from a Taproot Asset wallet', async () => {
    const host = await startNode([
      { result: { payment_result: { status: 'SUCCEEDED', payment_hash: 'ph' } } },
    ]);
    const transactions = new Transactions(
      fakeClient(
        host,
        'LIVE',
        { id: 'tx1', status: 'PENDING', payment_request: ZERO_AMOUNT_BOLT11 },
        TEAM_ID,
        'TAPROOT_ASSET',
      ),
    );

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: ZERO_AMOUNT_BOLT11, amountSats: '250' },
    });

    assert.equal((lastBody as SendAssetPaymentBody).payment_request.amt, '250');
  });

  it('leaves self-payment off by default', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph' } }]);
    const transactions = new Transactions(fakeClient(host));

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: 'lnbc1xyz' },
    });

    assert.equal((lastBody as { allow_self_payment?: boolean }).allow_self_payment, undefined);
  });

  it('forwards allowSelfPayment so a team can pay its own invoice', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph' } }]);
    const transactions = new Transactions(fakeClient(host));

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: 'lnbc1xyz' },
      allowSelfPayment: true,
    });

    assert.equal((lastBody as { allow_self_payment?: boolean }).allow_self_payment, true);
  });

  it('forwards feeLimitSats to LND', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph' } }]);
    const transactions = new Transactions(fakeClient(host));

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      feeLimitSats: '50',
    });

    assert.equal((lastBody as { fee_limit_sat: string }).fee_limit_sat, '50');
  });

  it('forwards feeLimitSats to litd for a Taproot Asset wallet', async () => {
    const host = await startNode([
      { result: { payment_result: { status: 'SUCCEEDED', payment_hash: 'ph' } } },
    ]);
    const transactions = new Transactions(
      fakeClient(
        host,
        'LIVE',
        { id: 'tx1', status: 'PENDING', payment_request: FIXED_AMOUNT_BOLT11 },
        TEAM_ID,
        'TAPROOT_ASSET',
      ),
    );

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      feeLimitSats: '50',
    });

    assert.equal((lastBody as SendAssetPaymentBody).payment_request.fee_limit_sat, '50');
  });

  it('rejects a malformed feeLimitSats before creating a transaction', async () => {
    const { client, ops } = withCallLog(fakeClient('http://127.0.0.1:1'));
    const transactions = new Transactions(client);

    for (const feeLimitSats of ['1%', '-5', '1.5', '']) {
      await assert.rejects(
        transactions.send({
          walletId: 'w1',
          password: PASSWORD,
          destination: { bolt11: FIXED_AMOUNT_BOLT11 },
          feeLimitSats,
        }),
        /feeLimitSats must be a whole number of sats/,
      );
    }
    assert.deepEqual(ops, []);
  });

  it('leaves cltv_limit to the node by default', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph' } }]);
    const transactions = new Transactions(fakeClient(host));

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

    assert.equal('cltv_limit' in (lastBody as object), false);
  });

  it('forwards cltvLimit to LND', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph' } }]);
    const transactions = new Transactions(fakeClient(host));

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      cltvLimit: 144,
    });

    assert.equal((lastBody as { cltv_limit?: number }).cltv_limit, 144);
  });

  it('forwards cltvLimit to litd for a Taproot Asset wallet', async () => {
    const host = await startNode([
      { result: { payment_result: { status: 'SUCCEEDED', payment_hash: 'ph' } } },
    ]);
    const transactions = new Transactions(
      fakeClient(
        host,
        'LIVE',
        { id: 'tx1', status: 'PENDING', payment_request: FIXED_AMOUNT_BOLT11 },
        TEAM_ID,
        'TAPROOT_ASSET',
      ),
    );

    await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      cltvLimit: 144,
    });

    assert.equal((lastBody as SendAssetPaymentBody).payment_request.cltv_limit, 144);
  });

  it('rejects a cltvLimit that is not a positive whole number before creating a transaction', async () => {
    const { client, ops } = withCallLog(fakeClient('http://127.0.0.1:1'));
    const transactions = new Transactions(client);

    for (const cltvLimit of [0, -1, 1.5, Number.NaN]) {
      await assert.rejects(
        transactions.send({
          walletId: 'w1',
          password: PASSWORD,
          destination: { bolt11: FIXED_AMOUNT_BOLT11 },
          cltvLimit,
        }),
        /cltvLimit must be a positive whole number/,
      );
    }
    assert.deepEqual(ops, []);
  });

  it('accepts any non-empty sandbox password and returns payment: null', async () => {
    // No node should be contacted for sandbox — point at an unroutable host
    // so any accidental node call would fail the test.
    const transactions = new Transactions(fakeClient('http://127.0.0.1:1', 'SANDBOX'));

    const result = await transactions.send({
      walletId: 'w1',
      password: 'Password123',
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

    assert.equal(result.payment, null);
    assert.equal(result.transaction.payment_request, FIXED_AMOUNT_BOLT11);
  });

  it('rejects a sandbox send without a password before creating a transaction', async () => {
    const { client, ops } = withCallLog(fakeClient('http://127.0.0.1:1', 'SANDBOX'));
    const transactions = new Transactions(client);

    await assert.rejects(
      transactions.send({
        walletId: 'w1',
        password: '',
        destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      }),
      /password is required/,
    );
    assert.deepEqual(ops, []);
  });

  it('accepts an explicit teamId override', async () => {
    const host = await startNode([
      { result: { status: 'SUCCEEDED', payment_hash: 'ph', fee_sat: '1' } },
    ]);
    const transactions = new Transactions(fakeClient(host));

    const result = await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      teamId: TEAM_ID, // overrides the value resolved from the wallet
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

    assert.ok(result.payment);
    assert.equal(result.payment.status, 'SUCCEEDED');
  });

  it('surfaces a wrong password as a DecryptionError before paying', async () => {
    const host = await startNode([{ result: { status: 'SUCCEEDED' } }]);
    const transactions = new Transactions(fakeClient(host));

    await assert.rejects(
      transactions.send({
        walletId: 'w1',
        password: 'wrong-password',
        destination: { bolt11: FIXED_AMOUNT_BOLT11 },
      }),
      /admin macaroon/,
    );
  });

  it('short-circuits an already-COMPLETED transaction without paying on the node', async () => {
    // Point at an unroutable host so any accidental node call fails the test.
    const transactions = new Transactions(
      fakeClient('http://127.0.0.1:1', 'LIVE', {
        id: 'tx1',
        status: 'COMPLETED',
        payment_hash: 'ph-existing',
        fee: '3',
        payment_request: FIXED_AMOUNT_BOLT11,
      }),
    );

    const result = await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

    assert.ok(result.payment);
    assert.equal(result.payment.status, 'SUCCEEDED');
    assert.equal(result.payment.paymentHash, 'ph-existing');
    assert.equal(result.payment.feeSat, '3');
    assert.equal(result.payment.paymentPreimage, undefined);
    assert.equal(result.transaction.status, 'COMPLETED');
  });

  it('still executes the node payment for a non-completed transaction', async () => {
    const host = await startNode([
      { result: { status: 'SUCCEEDED', payment_hash: 'ph', fee_sat: '1' } },
    ]);
    const transactions = new Transactions(
      fakeClient(host, 'LIVE', {
        id: 'tx1',
        status: 'PENDING',
        payment_request: FIXED_AMOUNT_BOLT11,
      }),
    );

    const result = await transactions.send({
      walletId: 'w1',
      password: PASSWORD,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

    assert.ok(result.payment);
    assert.equal(result.payment.status, 'SUCCEEDED');
    assert.ok(lastBody, 'node should have been called');
  });
});

describe('Transactions.prepareSend', () => {
  it('reports isSendReady false while preparing and true once resolved', async () => {
    const transactions = new Transactions(fakeClient('http://127.0.0.1:1'));

    const pending = transactions.prepareSend({ walletId: 'w1', password: PASSWORD });
    assert.equal(transactions.isSendReady('w1'), false, 'not ready while Argon2 is still running');

    await pending;
    assert.equal(transactions.isSendReady('w1'), true);

    transactions.forgetSend('w1');
    assert.equal(transactions.isSendReady('w1'), false);
  });

  it('marks a sandbox wallet ready without a password', async () => {
    const transactions = new Transactions(fakeClient('http://127.0.0.1:1', 'SANDBOX'));

    await transactions.prepareSend({ walletId: 'w1' });

    assert.equal(transactions.isSendReady('w1'), true);
  });
});

describe('Transactions.send credential cache', () => {
  const sendOnW1 = (transactions: Transactions, password = PASSWORD) =>
    transactions.send({
      walletId: 'w1',
      password,
      destination: { bolt11: FIXED_AMOUNT_BOLT11 },
    });

  const paidNode = (): Promise<string> =>
    startNode([{ result: { status: 'SUCCEEDED', payment_hash: 'ph', fee_sat: '1' } }]);

  it('uses prepared credentials without any derivation when a password is passed', async () => {
    const { client, ops } = withCallLog(fakeClient(await paidNode()));
    const transactions = new Transactions(client);
    await transactions.prepareSend({ walletId: 'w1', password: PASSWORD });
    ops.length = 0;

    await sendOnW1(transactions, 'a-different-password');

    assert.equal(
      countOf(ops, 'GetWalletNodePermissions') + countOf(ops, 'GetWalletSendContext'),
      0,
    );
  });

  it('pays with the cached credentials when a password is passed', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));
    await transactions.prepareSend({ walletId: 'w1', password: PASSWORD });

    const result = await sendOnW1(transactions, 'a-different-password');

    assert.equal(result.payment?.status, 'SUCCEEDED');
  });

  it('warms the cache on the first send', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    await sendOnW1(transactions);

    assert.equal(transactions.isSendReady('w1'), true);
  });

  it('derives only once across consecutive sends', async () => {
    const { client, ops } = withCallLog(fakeClient(await paidNode()));
    const transactions = new Transactions(client);

    await sendOnW1(transactions);
    await sendOnW1(transactions);

    assert.equal(countOf(ops, 'GetWalletNodePermissions'), 1);
  });

  it('shares one derivation between concurrent sends', async () => {
    const { client, ops } = withCallLog(fakeClient(await paidNode()));
    const transactions = new Transactions(client);

    await Promise.all([sendOnW1(transactions), sendOnW1(transactions)]);

    assert.equal(countOf(ops, 'GetWalletNodePermissions'), 1);
  });

  it('shares an in-flight prepareSend derivation with a concurrent send', async () => {
    const { client, ops } = withCallLog(fakeClient(await paidNode()));
    const transactions = new Transactions(client);

    await Promise.all([
      transactions.prepareSend({ walletId: 'w1', password: PASSWORD }),
      sendOnW1(transactions),
    ]);

    assert.equal(countOf(ops, 'GetWalletNodePermissions'), 1);
  });

  it('does not cache a failed derivation', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    await assert.rejects(sendOnW1(transactions, 'wrong-password'), /admin macaroon/);

    assert.equal(transactions.isSendReady('w1'), false);
  });

  it('derives again with the right password after a failed one', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));
    await assert.rejects(sendOnW1(transactions, 'wrong-password'), /admin macaroon/);

    const result = await sendOnW1(transactions);

    assert.equal(result.payment?.status, 'SUCCEEDED');
  });

  it('does not store credentials when forgetSend runs during the derivation', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    const sending = sendOnW1(transactions);
    transactions.forgetSend('w1');
    await sending;

    assert.equal(transactions.isSendReady('w1'), false);
  });

  it('still pays with the credentials it derived when forgetSend ran mid-derivation', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    const sending = sendOnW1(transactions);
    transactions.forgetSend('w1');

    assert.equal((await sending).payment?.status, 'SUCCEEDED');
  });

  it('derives again after forgetSend', async () => {
    const { client, ops } = withCallLog(fakeClient(await paidNode()));
    const transactions = new Transactions(client);
    await sendOnW1(transactions);

    transactions.forgetSend('w1');
    await sendOnW1(transactions);

    assert.equal(countOf(ops, 'GetWalletNodePermissions'), 2);
  });

  it('skips the wallet lookup on a second sandbox send', async () => {
    const { client, ops } = withCallLog(fakeClient('http://127.0.0.1:1', 'SANDBOX'));
    const transactions = new Transactions(client);

    await sendOnW1(transactions);
    await sendOnW1(transactions);

    assert.equal(countOf(ops, 'GetWalletSendContext'), 1);
  });

  it('pays with the right password when a concurrent send with a wrong password fails first', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    const [wrongPasswordSend, rightPasswordSend] = await Promise.allSettled([
      sendOnW1(transactions, 'wrong-password'),
      sendOnW1(transactions),
    ]);

    assert.equal(wrongPasswordSend.status, 'rejected');
    assert.equal(
      rightPasswordSend.status === 'fulfilled' && rightPasswordSend.value.payment?.status,
      'SUCCEEDED',
    );
  });

  it('pays with the right password when a concurrent passwordless prepare fails first', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    const [passwordlessPrepare, send] = await Promise.allSettled([
      transactions.prepareSend({ walletId: 'w1' }),
      sendOnW1(transactions),
    ]);

    assert.equal(passwordlessPrepare.status, 'rejected');
    assert.equal(send.status === 'fulfilled' && send.value.payment?.status, 'SUCCEEDED');
  });

  it('caches the credentials derived by the fallback send', async () => {
    const transactions = new Transactions(fakeClient(await paidNode()));

    await Promise.allSettled([sendOnW1(transactions, 'wrong-password'), sendOnW1(transactions)]);

    assert.equal(transactions.isSendReady('w1'), true);
  });
});
