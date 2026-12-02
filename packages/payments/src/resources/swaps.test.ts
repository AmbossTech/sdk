import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Payments } from '../client.js';

type SentRequest = { query: string; variables: unknown; headers: Headers };

function paymentsAnswering(data: unknown): { payments: Payments; sent: SentRequest[] } {
  const sent: SentRequest[] = [];
  const fetchStub: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { query: string; variables: unknown };
    sent.push({ ...body, headers: new Headers(init?.headers) });
    return new Response(JSON.stringify({ data }), {
      headers: { 'content-type': 'application/json' },
    });
  };
  return { payments: new Payments({ fetch: fetchStub }), sent };
}

describe('Swaps', () => {
  it('lists swap options without a serviceApiKey', async () => {
    const option = {
      source_chain: 'tron',
      source_asset: 'USDT',
      decimals: 6,
      amount_in: '10450000',
      total_fee_amount: '120000',
      total_fee_usd: '0.12',
      fee_asset: 'USDT',
    };
    const { payments, sent } = paymentsAnswering({
      public: { payments: { swap_options: [option] } },
    });

    const options = await payments.swaps.options('tx1');

    assert.deepEqual(
      { options, variables: sent[0]?.variables, apiKey: sent[0]?.headers.get('x-api-key') },
      { options: [option], variables: { input: { transaction_id: 'tx1' } }, apiKey: null },
    );
  });

  it('creates a swap and returns the deposit details', async () => {
    const swap = {
      source_chain: 'tron',
      source_asset: 'USDT',
      deposit_address: 'TDeposit',
      deposit_memo: null,
      amount_in: '10450000',
      expires_at: '2026-12-02T16:00:00.000Z',
    };
    const { payments, sent } = paymentsAnswering({ public: { create_swap: swap } });
    const input = {
      transaction_id: 'tx1',
      source_chain: 'tron',
      source_asset: 'USDT',
      refund_address: 'TRefund',
    };

    const result = await payments.swaps.create(input);

    assert.deepEqual(
      { result, variables: sent[0]?.variables },
      { result: swap, variables: { input } },
    );
  });
});
