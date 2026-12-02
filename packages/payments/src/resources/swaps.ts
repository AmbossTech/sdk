import type { GraphQLClient } from 'graphql-request';

import {
  getSdk,
  type CreateSwapInput,
  type CreateSwapMutation,
  type GetSwapOptionsQuery,
} from '../generated/sdk.js';
import { translateSdkErrors } from './sdkErrors.js';

type SwapOption = GetSwapOptionsQuery['public']['payments']['swap_options'][number];
type Swap = CreateSwapMutation['public']['create_swap'];

/**
 * Lets a payer pay a receive with a stablecoin. The API needs no key for
 * these calls, so this resource works without `serviceApiKey`.
 */
export class Swaps {
  readonly #sdk: ReturnType<typeof getSdk>;

  constructor(graphqlClient: GraphQLClient) {
    this.#sdk = getSdk(graphqlClient, translateSdkErrors);
  }

  /** Chains and assets the receive can be paid from, with an estimated price. */
  async options(transactionId: string): Promise<SwapOption[]> {
    const res = await this.#sdk.GetSwapOptions({ input: { transaction_id: transactionId } });
    return res.public.payments.swap_options;
  }

  /** Quotes the swap and returns the deposit address the payer sends to. */
  async create(input: CreateSwapInput): Promise<Swap> {
    const res = await this.#sdk.CreateSwap({ input });
    return res.public.create_swap;
  }
}
