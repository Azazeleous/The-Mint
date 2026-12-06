import React, { useState, useEffect, useCallback } from 'react';
import {
  Bitcoin,
  RefreshCw,
  Copy,
  Check,
  Search,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  ArrowUpRight,
  Receipt,
} from 'lucide-react';

interface RailStatus {
  additive_rail_active: boolean;
  direct_bip21_coinbase_wallet: boolean;
  coinbase_commerce_configured: boolean;
  webhook_hmac_configured: boolean;
  default_btc_address: string | null;
  receipts_count: number;
}

interface SpotData {
  currency_pair: string;
  spot_usd: number;
  buy_usd: number;
  sell_usd: number;
  fetched_at: string;
  source: string;
}

interface AddressValidation {
  valid: boolean;
  address: string;
  format: string;
  network: string;
  checksumVerified: boolean;
  reason?: string;
}

interface ChainObservation {
  schema: string;
  domain: string;
  source_id: string;
  status: string;
  observed_at: number;
  observation_id: string;
  payload_sha256: string;
  payload: {
    canonical_asset_id: string;
    wallet_address: string;
    address_format: string;
    confirmed_sats: number;
    confirmed_btc: number;
    mempool_delta_sats: number;
    tx_count: number;
    estimated_usd: number | null;
  };
}

export interface PaymentRailReceipt {
  schema: string;
  receipt_id: string;
  observation_id: string;
  created_at: string;
  rail_mode: 'coinbase_commerce_hosted' | 'bip21_coinbase_wallet_direct';
  destination_address: string;
  address_format: string;
  network: string;
  amount_btc: string;
  amount_sats: number;
  amount_usd: number | null;
  spot_rate_usd: number | null;
  label: string;
  memo: string;
  bip21_uri: string;
  coinbase_wallet_uri: string;
  qr_data_url: string;
  commerce_charge_code: string | null;
  commerce_hosted_url: string | null;
  status: string;
  payload_sha256: string;
}

export default function CoinbaseBtcRailPanel({
  onReceiptRecorded,
}: {
  onReceiptRecorded?: (receipt: PaymentRailReceipt) => void;
}) {
  const [railStatus, setRailStatus] = useState<RailStatus | null>(null);
  const [spot, setSpot] = useState<SpotData | null>(null);
  const [spotError, setSpotError] = useState<string | null>(null);
  const [loadingSpot, setLoadingSpot] = useState(false);

  // Payment rail form state
  const [btcAddress, setBtcAddress] = useState('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh');
  const [validation, setValidation] = useState<AddressValidation | null>(null);
  const [amountMode, setAmountMode] = useState<'USD' | 'BTC'>('USD');
  const [amount, setAmount] = useState('25.00');
  const [label, setLabel] = useState('CRYPTIC Compute & Verification Settlement');
  const [memo, setMemo] = useState('Additive Coinbase BTC rail invoice');
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PaymentRailReceipt | null>(null);
  const [receipts, setReceipts] = useState<PaymentRailReceipt[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Read-only chain observer state
  const [observerAddr, setObserverAddr] = useState('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh');
  const [observing, setObserving] = useState(false);
  const [observation, setObservation] = useState<ChainObservation | null>(null);
  const [observeError, setObserveError] = useState<string | null>(null);

  const loadRailMeta = useCallback(async () => {
    try {
      const [statusRes, receiptsRes] = await Promise.all([
        fetch('/api/coinbase/rail-status'),
        fetch('/api/coinbase/receipts'),
      ]);
      if (statusRes.ok) {
        const st = (await statusRes.json()) as RailStatus;
        setRailStatus(st);
        if (st.default_btc_address) {
          setBtcAddress(st.default_btc_address);
          setObserverAddr(st.default_btc_address);
        }
      }
      if (receiptsRes.ok) {
        const recJson = (await receiptsRes.json()) as { receipts: PaymentRailReceipt[] };
        setReceipts(recJson.receipts);
        if (recJson.receipts.length > 0 && !activeReceipt) {
          setActiveReceipt(recJson.receipts[0]);
        }
      }
    } catch {
      // ignore initial offline error
    }
  }, [activeReceipt]);

  const fetchSpot = useCallback(async () => {
    setLoadingSpot(true);
    setSpotError(null);
    try {
      const res = await fetch('/api/coinbase/spot');
      const data = await res.json();
      if (!res.ok) {
        setSpotError(data.error || 'Failed to fetch Coinbase spot price');
      } else {
        setSpot(data as SpotData);
      }
    } catch {
      setSpotError('Network error reaching Coinbase pricing proxy');
    } finally {
      setLoadingSpot(false);
    }
  }, []);

  useEffect(() => {
    loadRailMeta();
    fetchSpot();
  }, [fetchSpot, loadRailMeta]);

  useEffect(() => {
    const trimmed = btcAddress.trim();
    if (!trimmed) {
      setValidation(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/coinbase/validate-address', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: trimmed }),
        });
        if (res.ok) {
          setValidation((await res.json()) as AddressValidation);
        }
      } catch {
        setValidation(null);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [btcAddress]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvoice(true);
    setInvoiceError(null);
    try {
      const res = await fetch('/api/coinbase/payment-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: btcAddress.trim(),
          amountMode,
          amount: Number(amount),
          label,
          memo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInvoiceError(data.error || 'Failed to create BTC payment request');
      } else {
        const created = data as PaymentRailReceipt;
        setActiveReceipt(created);
        setReceipts((prev) => [created, ...prev]);
        onReceiptRecorded?.(created);
      }
    } catch {
      setInvoiceError('Unable to reach payment rail server endpoint');
    } finally {
      setCreatingInvoice(false);
    }
  };

  const handleObserveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setObserving(true);
    setObserveError(null);
    try {
      const res = await fetch(`/api/coinbase/address/${encodeURIComponent(observerAddr.trim())}/summary`);
      const data = await res.json();
      if (!res.ok) {
        setObserveError(data.error || 'Unable to observe public Bitcoin address');
        setObservation(null);
      } else {
        setObservation(data as ChainObservation);
      }
    } catch {
      setObserveError('Network error querying read-only Bitcoin chain observer');
    } finally {
      setObserving(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const parsedNum = Number(amount);
  const previewBtc =
    amountMode === 'BTC'
      ? Number.isFinite(parsedNum) && parsedNum > 0
        ? parsedNum
        : 0
      : spot && Number.isFinite(parsedNum) && parsedNum > 0
        ? parsedNum / spot.spot_usd
        : 0;
  const previewSats = Math.round(previewBtc * 1e8);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-semibold text-white tracking-tight">Coinbase BTC Wallet Payment Rail</h2>
          <p className="text-sm text-slate-400 mt-1">
            Additive Bitcoin settlement rail supporting BIP-21 QR invoices, Coinbase Wallet deep-links, optional Coinbase Commerce charges, and read-only on-chain observation.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchSpot}
          disabled={loadingSpot}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingSpot ? 'animate-spin' : ''}`} />
          <span>Refresh Coinbase Spot</span>
        </button>
      </div>

      {/* Live Coinbase BTC-USD Pricing & Capability Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Coinbase BTC-USD Spot</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-1">
            {spot ? `$${spot.spot_usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : loadingSpot ? 'Loading...' : 'Unavailable'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {spotError ? spotError : spot ? `Source: ${spot.source}` : 'Fetching live market feed'}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Buy / Sell Spread</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-200 mt-1.5">
            {spot
              ? `$${spot.buy_usd.toLocaleString(undefined, { maximumFractionDigits: 0 })} / $${spot.sell_usd.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
              : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Public Coinbase v2 pricing API</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Active Settlement Mode</div>
          <div className="text-base font-semibold text-amber-400 mt-1.5">
            {railStatus?.coinbase_commerce_configured ? 'Commerce Hosted + BIP-21' : 'Direct BIP-21 & Wallet Rail'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {railStatus?.coinbase_commerce_configured
              ? 'Server Commerce API active'
              : 'Set COINBASE_COMMERCE_API_KEY on server for hosted charges'}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Custody & Key Boundary</div>
          <div className="text-base font-semibold text-emerald-400 mt-1.5 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Non-Custodial Read/Invoice</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">Zero private keys, seeds, or wallet signers</div>
        </div>
      </div>

      {/* Main Split: Create Additive Invoice vs Active Invoice QR & Deep-Link */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <form
          onSubmit={handleCreateInvoice}
          className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Create Additive BTC Payment Request</h3>
              <span className="text-xs text-slate-400 font-mono">BIP-21 · Coinbase Wallet</span>
            </div>

            <div>
              <label htmlFor="btc-dest-addr" className="block text-xs text-slate-400 mb-1.5">
                Coinbase / Public Bitcoin Receiving Address (Bech32, Taproot, P2PKH, or P2SH)
              </label>
              <input
                id="btc-dest-addr"
                type="text"
                value={btcAddress}
                onChange={(e) => setBtcAddress(e.target.value)}
                placeholder="bc1q... or 1... or 3..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
              />
              {validation && (
                <div className={`text-xs mt-1.5 font-mono ${validation.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {validation.valid
                    ? `Checksum verified · ${validation.format} · ${validation.network}`
                    : `Invalid address: ${validation.reason}`}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Denomination</label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setAmountMode('USD')}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                      amountMode === 'USD' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    USD (Live Rate)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountMode('BTC')}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                      amountMode === 'BTC' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    BTC Direct
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="btc-amount-input" className="block text-xs text-slate-400 mb-1.5">
                  Amount ({amountMode})
                </label>
                <input
                  id="btc-amount-input"
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 font-mono tabular-nums">
              <span>Computed BTC Output</span>
              <span className="text-amber-300 font-medium">
                {previewBtc > 0 ? `${previewBtc.toFixed(8)} BTC (${previewSats.toLocaleString()} sats)` : 'Enter amount'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="btc-label" className="block text-xs text-slate-400 mb-1.5">
                  Invoice Label
                </label>
                <input
                  id="btc-label"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={80}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="btc-memo" className="block text-xs text-slate-400 mb-1.5">
                  Reference Memo
                </label>
                <input
                  id="btc-memo"
                  type="text"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  maxLength={140}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {invoiceError && (
              <div className="flex items-center gap-2 text-xs text-rose-400 bg-rose-950/30 border border-rose-900/60 rounded-lg px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{invoiceError}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={creatingInvoice || (validation !== null && !validation.valid)}
            className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Bitcoin className="w-4 h-4" />
            <span>{creatingInvoice ? 'Generating Payment Rail Invoice...' : 'Generate Coinbase BTC Payment Request'}</span>
          </button>
        </form>

        {/* Active Invoice Preview & QR */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          {activeReceipt ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-white">Active Payment Rail Invoice</h3>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">
                    {activeReceipt.receipt_id} · {activeReceipt.address_format} · {activeReceipt.network}
                  </div>
                </div>
                <span className="text-xs font-mono text-amber-400">{activeReceipt.status}</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start">
                <div className="bg-white p-2.5 rounded-xl shrink-0">
                  <img
                    src={activeReceipt.qr_data_url}
                    alt={`Bitcoin BIP-21 QR Code for ${activeReceipt.receipt_id}`}
                    className="w-44 h-44 block"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2.5 text-sm w-full">
                  <div>
                    <div className="text-xs text-slate-400">Amount Due</div>
                    <div className="text-xl font-semibold font-mono tabular-nums text-white">
                      {activeReceipt.amount_btc} BTC
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-400">
                      {activeReceipt.amount_sats.toLocaleString()} sats
                      {activeReceipt.amount_usd !== null ? ` · $${activeReceipt.amount_usd.toFixed(2)} USD` : ''}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">Destination Address</div>
                    <div className="font-mono text-xs text-slate-200 break-all mt-0.5">
                      {activeReceipt.destination_address}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-400">Cryptographic Receipt SHA-256</div>
                    <div className="font-mono text-[11px] text-cyan-400 break-all mt-0.5">
                      {activeReceipt.payload_sha256}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-[11px] text-slate-400 mb-1">BIP-21 Payment URI</div>
                <div className="font-mono text-xs text-slate-200 break-all">{activeReceipt.bip21_uri}</div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => copyText('uri', activeReceipt.bip21_uri)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors"
                >
                  {copiedKey === 'uri' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'uri' ? 'Copied URI' : 'Copy BIP-21 URI'}</span>
                </button>

                <a
                  href={activeReceipt.coinbase_wallet_uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
                >
                  <span>Open in Coinbase Wallet</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>

                {activeReceipt.commerce_hosted_url && (
                  <a
                    href={activeReceipt.commerce_hosted_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors"
                  >
                    <span>Coinbase Commerce Checkout</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2">
              <Receipt className="w-8 h-8 text-slate-600" />
              <div className="text-sm font-medium text-slate-300">No active payment invoice yet</div>
              <p className="text-xs text-slate-500 max-w-sm">
                Enter a verified public Bitcoin receiving address and amount on the left to generate a BIP-21 QR code, Coinbase Wallet link, and SHA-256 ledger receipt.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Read-Only On-Chain Bitcoin Address Observer (Universal Mining digital_asset boundary) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">Read-Only Public BTC Address Observer</h3>
            <p className="text-xs text-slate-400">
              Queries live Bitcoin mainnet UTXO statistics via server proxy and emits a CRYPTIC <span className="font-mono text-slate-300">digital_asset</span> observation record (marked observed, never claiming ownership).
            </p>
          </div>
        </div>

        <form onSubmit={handleObserveAddress} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={observerAddr}
            onChange={(e) => setObserverAddr(e.target.value)}
            placeholder="Enter public mainnet Bitcoin address (bc1q..., 1..., 3...)"
            className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-sm font-mono text-white focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={observing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{observing ? 'Querying Chain...' : 'Observe Public Address'}</span>
          </button>
        </form>

        {observeError && (
          <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-900/60 rounded-lg px-3.5 py-2.5">
            {observeError}
          </div>
        )}

        {observation && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Confirmed Balance</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-white mt-0.5">
                {observation.payload.confirmed_btc.toFixed(8)} BTC
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                {observation.payload.confirmed_sats.toLocaleString()} sats
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Estimated USD (Coinbase Spot)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-400 mt-0.5">
                {observation.payload.estimated_usd !== null
                  ? `$${observation.payload.estimated_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                  : '—'}
              </div>
              <div className="text-xs text-slate-500 font-mono">status: {observation.status}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Transactions & Mempool</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-200 mt-0.5">
                {observation.payload.tx_count.toLocaleString()} txs
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Mempool delta: {observation.payload.mempool_delta_sats} sats
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
              <div className="text-xs text-slate-400">Observation ID (SHA-256)</div>
              <div className="text-xs font-mono text-cyan-400 break-all mt-1">
                {observation.observation_id.slice(0, 24)}...
              </div>
              <div className="text-xs text-slate-500 mt-1">{observation.payload.address_format}</div>
            </div>
          </div>
        )}
      </div>

      {/* Recorded Payment Rail Receipt Ledger */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-white">Append-Only Payment Rail Receipts</h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">{receipts.length} recorded</span>
        </div>

        {receipts.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            Generated Coinbase BTC payment invoices will appear here with their immutable SHA-256 observation digests.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Receipt ID</th>
                  <th className="py-2 pr-4 font-medium">Destination</th>
                  <th className="py-2 pr-4 font-medium text-right">Amount (BTC)</th>
                  <th className="py-2 pr-4 font-medium text-right">USD Value</th>
                  <th className="py-2 pr-4 font-medium">Rail Mode</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {receipts.map((r) => (
                  <tr key={r.receipt_id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 text-cyan-400">{r.receipt_id}</td>
                    <td className="py-2.5 pr-4 text-slate-300 max-w-[200px] truncate">{r.destination_address}</td>
                    <td className="py-2.5 pr-4 text-right text-white">{r.amount_btc}</td>
                    <td className="py-2.5 pr-4 text-right text-emerald-400">
                      {r.amount_usd !== null ? `$${r.amount_usd.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400">{r.rail_mode}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveReceipt(r)}
                        className="text-amber-400 hover:text-amber-300 font-sans font-medium"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
