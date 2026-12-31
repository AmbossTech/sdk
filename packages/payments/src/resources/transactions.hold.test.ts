import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { GraphQLClient } from 'graphql-request';

import { Transactions } from './transactions.js';

const PAYMENT_HASH = '02d449a31fbb267c8f352e9968a79e3e5fc95c1bbeaa502fd6454ebde5a4bedc';
const PREIMAGE = '11'.repeat(32);

const HOLD = {
  state: 'AWAITING_PAYMENT',
  amount_msat: '1000500',
  min_final_cltv_delta: 80,
  held_at: null,
  htlc_expiry_height: null,
  held_at_block_height: null,
};

type Call = { document: string; variables: unknown };

function fakeClient(): { client: GraphQLClient; calls: Call[] } {
  const calls: Call[] = [];
  const request = async (call: Call): Promise<unknown> => {
    calls.push(call);
    const tx = { id: 'tx1', wallet_id: 'w1', status: 'PENDING', hold: HOLD };
    return {
      payment: {
        transaction: {
          create_hold_receive: tx,
          settle_hold_receive: { ...tx, status: 'COMPLETED', hold: { ...HOLD, state: 'SETTLED' } },
          cancel_hold_receive: { ...tx, status: 'FAILED', hold: { ...HOLD, state: 'CANCELED' } },
        },
      },
    };
  };
  return { client: { request } as unknown as GraphQLClient, calls };
}

describe('Transactions hold receives', () => {
  it("creates a receive with the caller's payment hash and metadata as JSON", async () => {
    const { client, calls } = fakeClient();
    const transactions = new Transactions(client);

    const result = await transactions.createHoldReceive({
      wallet_id: 'w1',
      payment_hash: PAYMENT_HASH,
      amount_msat: '1000500',
      min_final_cltv_delta: 80,
      metadata: { order_id: '42' },
    });

    assert.equal(result.hold?.state, 'AWAITING_PAYMENT');
    assert.match(calls[0]?.document ?? '', /create_hold_receive/);
    assert.deepEqual(calls[0]?.variables, {
      input: {
        wallet_id: 'w1',
        payment_hash: PAYMENT_HASH,
        amount_msat: '1000500',
        min_final_cltv_delta: 80,
        metadata: '{"order_id":"42"}',
      },
    });
  });

  it('settles with the preimage', async () => {
    const { client, calls } = fakeClient();
    const transactions = new Transactions(client);

    const result = await transactions.settleHold('tx1', PREIMAGE);

    assert.equal(result.status, 'COMPLETED');
    assert.deepEqual(calls[0]?.variables, {
      input: { transaction_id: 'tx1', preimage: PREIMAGE },
    });
  });

  it('cancels by transaction id', async () => {
    const { client, calls } = fakeClient();
    const transactions = new Transactions(client);

    const result = await transactions.cancelHold('tx1');

    assert.equal(result.hold?.state, 'CANCELED');
    assert.deepEqual(calls[0]?.variables, { input: { transaction_id: 'tx1' } });
  });
});
