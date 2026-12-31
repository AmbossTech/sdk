export type PaymentEventType =
  | 'payment.pending'
  | 'payment.held'
  | 'payment.completed'
  | 'payment.failed';

export type PaymentDirection = 'send' | 'receive';

export type PaymentStatus = 'pending' | 'completed' | 'failed';

export type PaymentType = 'bolt11' | 'bolt12' | 'onchain' | 'lnurl';

export type AssetAmount = {
  amount: string;
  asset_id: string;
  precision: number;
  asset_symbol: string;
};

export type PaymentDetails = {
  payment_hash: string;
  payment_type: PaymentType;
  payment_request: string;
};

/**
 * Set on a hold receive. `held_at` and the heights are set once the node holds
 * an incoming payment; `htlc_expiry_height` is the earliest CLTV expiry among
 * the held HTLCs.
 */
export type PaymentHold = {
  amount_msat: string;
  min_final_cltv_delta: number;
  held_at: string | null;
  htlc_expiry_height: number | null;
  held_at_block_height: number | null;
};

export type PaymentEventData = {
  id: string;
  fee: AssetAmount | null;
  amount: AssetAmount;
  status: PaymentStatus;
  metadata: Record<string, unknown> | null;
  direction: PaymentDirection;
  expires_at: string | null;
  settled_at: string | null;
  description: string | null;
  exchange_rate: string | null;
  settle_amount: AssetAmount;
  payment_details: PaymentDetails;
  /** Present on hold receives only. */
  hold?: PaymentHold | null;
};

export type PaymentEvent = {
  id: string;
  data: PaymentEventData;
  node_id: string | null;
  wallet_id: string;
  event_type: PaymentEventType;
  environment: 'sandbox' | 'production';
  environment_id: string;
};

export type VerifyWebhookEventInput = {
  payload: string | Buffer;
  signature: string;
  timestamp: string | number;
  toleranceSeconds?: number;
  now?: () => number;
};

export type VerifyWebhookEventParams = VerifyWebhookEventInput & {
  secret: string;
};
