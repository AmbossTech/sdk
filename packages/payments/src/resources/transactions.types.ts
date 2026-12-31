import type {
  CreateHoldReceiveInput as ApiCreateHoldReceiveInput,
  CreateReceiveTransactionInput,
  PaymentsTransactionFieldsFragment,
} from '../generated/sdk.js';
import type { NodePaymentResult, PaymentLifecycleStatus } from '../node/types.js';

export type CreateReceiveInput = Omit<CreateReceiveTransactionInput, 'metadata'> & {
  /** Arbitrary metadata stored on the transaction and sent on its webhooks (serialized to JSON). */
  metadata?: Record<string, string>;
};

/**
 * A receive whose invoice carries a payment hash you supply. The node holds an
 * incoming payment until you call `settleHold` with the preimage or
 * `cancelHold`. Live BTC wallets only.
 */
export type CreateHoldReceiveInput = Omit<ApiCreateHoldReceiveInput, 'metadata'> & {
  /** Arbitrary metadata stored on the transaction and sent on its webhooks (serialized to JSON). */
  metadata?: Record<string, string>;
};

/**
 * Where the payment goes. Provide exactly one:
 *  - `bolt11`: pay a BOLT11 invoice. Set `amountSats` only for a zero-amount
 *    invoice: it is required there and rejected for an invoice that encodes an
 *    amount. It is in sats for every wallet, Taproot Asset wallets included.
 *  - `lightningAddress` + `amountSats`: pay a Lightning address for a fixed amount.
 */
export type SendDestination =
  | { bolt11: string; amountSats?: string }
  | { lightningAddress: string; amountSats: string };

export interface SendProgress {
  status: PaymentLifecycleStatus;
}

/**
 * Credentials needed to resolve a wallet's send context — everything
 * {@link SendParams} carries except the payment itself. Used by
 * `Transactions.prepareSend` and by the `send` option on `PaymentsConfig`.
 */
export interface PrepareSendParams {
  /** Wallet to send from. */
  walletId: string;
  /**
   * Vault password — used to decrypt the node admin macaroon in-process.
   * Required for live wallets. Ignored for sandbox wallets, where the backend
   * settles the transaction itself and no node payment is executed.
   */
  password?: string;
  /**
   * Team id — the Argon2 salt for key derivation. Optional: it is resolved
   * automatically from the wallet. Provide it only to override the resolved
   * value.
   */
  teamId?: string;
}

/**
 * Everything `send()` needs before it can create and pay a transaction,
 * resolved once and cached per wallet. Only the decrypted macaroon is retained
 * — the Argon2 master key is discarded after the decrypt.
 */
export type PreparedSend =
  | { kind: 'sandbox' }
  | {
      kind: 'node';
      restHost: string;
      macaroon: string;
      tlsCert?: string | null;
      isAsset: boolean;
      /** Taproot asset group key, already converted to the base64 litd expects. */
      groupKeyBase64?: string;
    };

export interface SendParams extends PrepareSendParams {
  /**
   * Password required for every send so sandbox matches the production call
   * shape. Live sends require the real vault password; sandbox accepts any
   * non-empty value because settlement does not use it. Not checked while
   * credentials for the wallet are cached.
   */
  password: string;
  destination: SendDestination;
  /** Idempotency key forwarded to `create_send`. */
  idempotencyKey?: string;
  /** Arbitrary metadata stored on the transaction (serialized to JSON). */
  metadata?: Record<string, string>;
  /** Node payment timeout in seconds (default 60). */
  timeoutSeconds?: number;
  /** Called on each in-flight status update from the node. */
  onUpdate?: (progress: SendProgress) => void;
  /** Aborts the in-flight node payment. */
  signal?: AbortSignal;
  /**
   * Allows paying an invoice your own team issued, e.g. your Taproot Asset
   * wallet's invoice from your BTC wallet. Off by default.
   */
  allowSelfPayment?: boolean;
  /**
   * Most the node may spend on routing fees, as a whole number of sats (e.g.
   * `"50"`); anything else throws before the send is created. Unset, the node is given
   * no practical limit; set a cap for production payouts.
   */
  feeLimitSats?: string;
  /**
   * Most blocks the payment's HTLCs may stay locked on the first hop, as a
   * positive whole number. The node only picks routes whose total CLTV delta
   * fits. Unset, the node's own limit applies.
   */
  cltvLimit?: number;
}

export interface RetryPaymentOptions {
  /** Same as {@link SendParams.allowSelfPayment}; pass it again to retry a self-payment. */
  allowSelfPayment?: boolean;
  /** Same as {@link SendParams.feeLimitSats}. */
  feeLimitSats?: string;
  /** Same as {@link SendParams.cltvLimit}. */
  cltvLimit?: number;
}

export interface SendResult {
  /** The transaction record created by `create_send`. */
  transaction: PaymentsTransactionFieldsFragment;
  /**
   * Terminal outcome of the node payment, or `null` for sandbox wallets. In
   * sandbox the backend settles the transaction asynchronously (no node
   * payment runs), so observe the outcome via webhooks or by polling the
   * transaction status rather than this field.
   */
  payment: NodePaymentResult | null;
}
