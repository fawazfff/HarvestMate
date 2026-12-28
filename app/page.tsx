"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { driftLabel, formatGasPriceWei, preflightVerdict, sortCatalogueEntries, strandedRanking } from "@/lib/harvestmate.mjs";
import {
  disconnectWalletSession,
  ensureElysiumChain,
  readWalletDisconnected,
  writeWalletDisconnected
} from "@/lib/wallet.mjs";
import {
  createPublicClient,
  createWalletClient,
  custom,
  formatUnits,
  http,
  parseAbi,
  type Address,
  type EIP1193Provider
} from "viem";

const BEDROCK = "0x78688be7f30a2c57614ea3ac62ad48bcc8c69806";
const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://rpc.elysium.kinetiq.xyz", "https://rpc.montramarkets.xyz"]
    }
  }
} as const;
const COMPOSITE_ABI = parseAbi([
  "function claimMask() view returns (uint256)",
  "function harvest(uint256 mask)"
]);
const WATCHLIST_KEY = "harvestmate-watchlist";

type InjectedProvider = EIP1193Provider & {
  on?: (event: string, listener: (value: unknown) => void) => void;
  removeListener?: (event: string, listener: (value: unknown) => void) => void;
};
declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

type Asset = {
  address: string;
  symbol: string | null;
  decimals: number | null;
  balanceRaw: string | null;
  balanceFormatted: string | null;
  rewardEnabled: boolean;
  index: number;
  perShareRaw: string | null;
  perShareFormatted: string | null;
};
type Simulation = {
  aggregate: { status: "passed" | "failed" | "skipped"; reason?: string };
  legs: Array<{
    index: number;
    assetAddress: string;
    status: "passed" | "failed";
    reason?: string;
  }>;
  gasUnits: string | null;
  simulatedAt: string;
  note: string;
};
type Inspection = {
  address: string;
  network: string;
  chainId: number;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
  totalSupplyFormatted: string;
  claimMask: string;
  claimMaskHex: string;
  rewardLegCount: number;
  maskHasExtraBits: boolean;
  factoryVerified: boolean | null;
  assets: Asset[];
  inspectedAt: string;
  simulation?: Simulation;
  verification: string;
  market: {
    holders: number | null;
    heldUsd: number | null;
    valuePerShareUsd: number | null;
    change24hPct: number | null;
    poolPremiumBps: number | null;
    poolDepthHype: string | null;
    strandedSymbols: string[];
    rewardsInside: Array<{
      symbol: string;
      perShareFormatted: string;
      usd: number | null;
    }>;
    byMontra: boolean;
    imageUrl: string | null;
    tokenImages: Record<string, string>;
  } | null;
};
type CatalogueEntry = {
  address: string;
  name: string;
  symbol: string;
  assetCount: number;
  claimMask: string;
  rewardLegCount: number;
  rewardSymbols: string[];
  imageUrl: string | null;
  rewardTokens: Array<{ symbol: string; imageUrl: string | null }>;
  totalSupply: string;
  totalSupplyFormatted: string;
  holders: number | null;
  heldUsd: number | null;
  valuePerShareUsd: number | null;
  strandedCount: number;
  strandedSymbols: string[];
  rewardsInsideUsd: number;
  nameShared: boolean;
};
type Catalogue = {
  checkedAt: string;
  blockNumber: string;
  total: number;
  rewardEnabled: number;
  composites: CatalogueEntry[];
  note: string;
};
type HarvestRecord = {
  blockNumber: string;
  mask: string | null;
  transactionHash: string;
  time?: string | null;
  amounts?: Array<{ symbol: string; amountFormatted: string }>;
};
type History = {
  records: HarvestRecord[];
  source?: string;
  fromBlock: string | null;
  toBlock: string | null;
  checkedAt: string;
};
type NetworkIntel = {
  status: "verified";
  network: string;
  chainId: number;
  arbBlockNumber: string;
  checkedAt: string;
  gas: {
    totalGasWei: string;
    l1CalldataWeiPerByte: string;
    congestionWei: string;
    congestionActive: boolean;
  };
};
type BalanceDelta = { symbol: string; deltaFormatted: string };

const short = (value: string) =>
  value ? value.slice(0, 6) + "…" + value.slice(-4) : "";

function trimAmount(value: string | null, digits = 6) {
  if (value === null) return "Unavailable";
  const [whole, fraction = ""] = value.split(".");
  const trimmed = fraction.slice(0, digits).replace(/0+$/, "");
  const grouped = Number(whole).toLocaleString("en-US");
  return trimmed ? `${grouped}.${trimmed}` : grouped;
}

function checkedLabel(iso: string | null | undefined) {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : `Checked ${date.toLocaleTimeString()}`;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.error || "Request failed. Try again.");
  }
  return json as T;
}

function readComposite(
  value: string,
  action: "inspect" | "simulate" | "history" = "inspect",
  address?: string
) {
  return fetchJson<Inspection>("/api/inspect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value, address, action })
  });
}

function Brand() {
  return (
    <span className="brand-mark">
      <svg viewBox="0 0 36 36">
        <path d="M6 9h7v19H6zM15 5h7v23h-7zM24 11h7v17h-7z" />
      </svg>
    </span>
  );
}

function WalletButton({
  address,
  busy,
  onConnect,
  onDisconnect
}: {
  address: Address | null;
  busy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!address) {
    return (
      <button className="outline" onClick={onConnect} disabled={busy}>
        {busy ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  return (
    <div className="wallet-menu-wrap" ref={wrapRef}>
      <button
        className="outline wallet-pill"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Wallet options"
      >
        <span className="wallet-dot" aria-hidden="true" />
        {short(address)} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="wallet-menu" role="menu" aria-label="Wallet options">
          <small>CONNECTED WALLET · ELYSIUM 99901</small>
          <code>{address}</code>
          <button
            className="wallet-menu-copy"
            role="menuitem"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(address)
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
            }}
          >
            {copied ? "Copied ✓" : "Copy address"}
          </button>
          <button
            className="wallet-menu-disconnect"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDisconnect();
            }}
          >
            Disconnect wallet
          </button>
        </div>
      )}
    </div>
  );
}

function WalletStatus({
  status,
  onDismiss
}: {
  status: string;
  onDismiss: () => void;
}) {
  if (!status) return null;
  return (
    <div className="shell">
      <div className="wallet-status" role="status" aria-live="polite">
        <span>{status}</span>
        <button type="button" onClick={onDismiss} aria-label="Dismiss wallet message">
          ✕
        </button>
      </div>
    </div>
  );
}

function NetworkPanel({
  data,
  loading,
  error,
  checkedAt
}: {
  data: NetworkIntel | null;
  loading: boolean;
  error: string;
  checkedAt: string | null;
}) {
  const time = checkedAt ? new Date(checkedAt).toLocaleTimeString() : null;
  const stale = Boolean(data && error);
  return (
    <section className="network-intel">
      <div className="intel-head">
        <div>
          <span className="eyebrow">
            <i /> ELYSIUM PRECOMPILE READS
          </span>
          <h2>Elysium Network Intelligence</h2>
          <p>
            Live values read directly from ArbGasInfo and ArbSys. Refreshes every 30
            seconds, and prices the harvest gas estimate in the inspector.
          </p>
        </div>
        <span
          className={
            "intel-status " +
            (stale ? "stale" : data ? "live" : loading ? "checking" : "offline")
          }
        >
          {stale
            ? "● STALE DATA"
            : data
              ? "● VERIFIED"
              : loading
                ? "◌ CHECKING"
                : "● UNAVAILABLE"}
        </span>
      </div>
      {data ? (
        <>
          <div className="intel-grid">
            <div>
              <small>ARB L2 BLOCK</small>
              <b>{Number(data.arbBlockNumber).toLocaleString()}</b>
            </div>
            <div>
              <small>L2 GAS PRICE</small>
              <b>
                {formatGasPriceWei(data.gas.totalGasWei)} <em>/ gas</em>
              </b>
            </div>
            <div>
              <small>L1 CALLDATA PRICE</small>
              <b>
                {formatGasPriceWei(data.gas.l1CalldataWeiPerByte)} <em>/ byte</em>
              </b>
            </div>
            <div>
              <small>CONGESTION COMPONENT</small>
              <b>
                {data.gas.congestionActive
                  ? formatGasPriceWei(data.gas.congestionWei)
                  : "No surcharge"}
              </b>
            </div>
          </div>
          <div className="intel-foot">
            <span>
              {data.gas.congestionActive
                ? "Congestion component is present"
                : "No congestion surcharge reported"}
              {stale ? " · Refresh failed, showing last successful read" : ""}
            </span>
            <span>Updated {time}</span>
          </div>
        </>
      ) : (
        <div className="intel-message">
          {loading
            ? "Checking Elysium chain ID and both precompiles…"
            : error || "Live precompile data is currently unavailable."}
          {error && " Composite inspection remains available."}
        </div>
      )}
    </section>
  );
}

function avatarHue(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return hash % 360;
}

function avatarStyle(seed: string) {
  const hue = avatarHue(seed || "?");
  return {
    background: `linear-gradient(135deg, hsl(${hue} 68% 46%), hsl(${(hue + 45) % 360} 72% 36%))`,
    color: "#fff"
  };
}

function initials(label: string) {
  const clean = (label || "?").replace(/[^a-zA-Z0-9 ]/g, "").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase() || "?";
}

function TokenIcon({
  symbol,
  imageUrl,
  seed,
  size = 22
}: {
  symbol: string;
  imageUrl?: string | null;
  seed?: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (imageUrl && !failed) {
    return (
      // Token images come from Montra's public metadata API; plain img keeps
      // this working for any host without next/image remote config.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="token-icon"
        src={imageUrl}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      className="token-icon token-icon-fallback"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, size * 0.36),
        ...avatarStyle(seed || symbol)
      }}
      aria-hidden="true"
    >
      {initials(symbol)}
    </span>
  );
}

function CountUp({ value }: { value: number | null }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value == null) return;
    const start = performance.now();
    const duration = 900;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{value == null ? "—" : shown.toLocaleString()}</>;
}

type PreflightAsset = {
  address: string;
  symbol: string;
  name: string | null;
  imageUrl: string | null;
  paysRewards: boolean;
  rewardSymbol: string | null;
  unknown?: boolean;
};

function StrandedBoard({
  catalogue,
  loading,
  onInspect
}: {
  catalogue: Catalogue | null;
  loading: boolean;
  onInspect: (address: string) => void;
}) {
  const ranked = catalogue ? strandedRanking(catalogue.composites) : [];
  const strandedLegs = catalogue
    ? catalogue.composites.reduce((sum, c) => sum + (c.strandedCount || 0), 0)
    : 0;
  const strandedComposites = catalogue
    ? catalogue.composites.filter((c) => (c.strandedCount || 0) > 0).length
    : 0;
  return (
    <section className="dashboard shell">
      <div className="dash-head">
        <div>
          <span className="eyebrow">
            <i /> STRANDED LEADERBOARD
          </span>
          <h1>
            Rewards stuck for good<span>.</span>
          </h1>
          <p>
            When a Composite is created, each token gets a reward switch. Leave
            it off for a token that pays holder rewards and those rewards are
            stranded forever. Nobody can flip the switch later.
          </p>
        </div>
      </div>
      <div className="list-meta">
        <span>
          <b>{catalogue ? strandedLegs : "…"}</b> stranded reward legs across{" "}
          {catalogue ? strandedComposites : "…"} Composites
        </span>
        <span>{loading ? "Checking the chain…" : "Read live from Elysium"}</span>
      </div>
      <div className="sample-list">
        {ranked.map((entry, i) => (
          <article className="sample" key={entry.address}>
            <div
              className="sample-icon"
              style={entry.imageUrl ? undefined : avatarStyle(entry.address)}
            >
              {entry.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={entry.imageUrl} alt="" loading="lazy" />
              ) : (
                initials(entry.name || entry.symbol)
              )}
            </div>
            <div className="sample-info">
              <div className="sample-title">
                <h2>
                  #{i + 1} {entry.name}
                </h2>
                {entry.strandedCount > 0 ? (
                  <span className="failed">
                    ⚠ {entry.strandedCount} STRANDED LEG{entry.strandedCount === 1 ? "" : "S"}
                  </span>
                ) : (
                  <span className="verified">REWARDS WAITING INSIDE</span>
                )}
              </div>
              <p>
                {entry.strandedCount > 0
                  ? `Rewards from ${(entry.strandedSymbols || []).join(", ") || "some tokens"} can never be collected by this basket.`
                  : "Rewards are sitting inside this basket, waiting for a harvest."}
                {entry.rewardsInsideUsd > 0.0001
                  ? ` About $${entry.rewardsInsideUsd.toFixed(4)} per share is waiting inside.`
                  : ""}
              </p>
              <span className="address">{entry.address}</span>
            </div>
            <div className="sample-actions">
              <b>
                {entry.strandedCount}
                <small>STRANDED LEGS</small>
              </b>
              <button onClick={() => onInspect(entry.address)}>Inspect →</button>
            </div>
          </article>
        ))}
        {!loading && catalogue && ranked.length === 0 && (
          <div className="empty">
            <p>No stranded reward legs found right now. That is good news.</p>
          </div>
        )}
      </div>
      <div className="list-note">
        <b>PREVENT IT</b>
        <p>
          Creating a Composite? Run the Creator check tab before you create it.
          It warns you which switches to leave on, while you can still change
          them.
        </p>
      </div>
    </section>
  );
}

function CreatorPreflight({ catalogue }: { catalogue: Catalogue | null }) {
  const [assets, setAssets] = useState<PreflightAsset[]>([]);
  const [loadError, setLoadError] = useState("");
  const [picks, setPicks] = useState<Array<{ asset: PreflightAsset; on: boolean }>>([]);
  const [paste, setPaste] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [copiedMask, setCopiedMask] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/preflight-assets", { cache: "no-store" })
      .then((r) => r.json())
      .then((body) => {
        if (cancelled) return;
        if (body.error) setLoadError(body.error);
        else setAssets(body.assets || []);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load the asset list. Try again.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reward-paying tokens seen in the catalogue, beyond Montra's core list.
  const catalogueRewardSymbols = useMemo(() => {
    const seen = new Map<string, string | null>();
    (catalogue?.composites || []).forEach((c) =>
      (c.rewardTokens || []).forEach((t) => {
        if (!seen.has(t.symbol)) seen.set(t.symbol, t.imageUrl);
      })
    );
    return seen;
  }, [catalogue]);

  const verdict = preflightVerdict(
    picks.map((p) => ({
      symbol: p.asset.symbol,
      paysRewards: p.asset.paysRewards,
      rewardSymbol: p.asset.rewardSymbol,
      unknown: p.asset.unknown,
      on: p.on
    }))
  );

  function addAsset(asset: PreflightAsset) {
    setPicks((prev) =>
      prev.some((p) => p.asset.address.toLowerCase() === asset.address.toLowerCase())
        ? prev
        : [...prev, { asset, on: asset.paysRewards || Boolean(asset.unknown) }]
    );
  }

  function addPasted() {
    const address = paste.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      setPasteError("Paste a full token address: 0x followed by 40 characters.");
      return;
    }
    setPasteError("");
    const known = assets.find(
      (a) => a.address.toLowerCase() === address.toLowerCase()
    );
    addAsset(
      known || {
        address,
        symbol: address.slice(0, 6) + "…" + address.slice(-4),
        name: null,
        imageUrl: null,
        paysRewards: false,
        rewardSymbol: null,
        unknown: true
      }
    );
    setPaste("");
  }

  return (
    <section className="dashboard shell">
      <div className="dash-head">
        <div>
          <span className="eyebrow">
            <i /> CREATOR PREFLIGHT
          </span>
          <h1>
            Check before you create<span>.</span>
          </h1>
          <p>
            Pick the tokens for your planned Composite and set their reward
            switches. HarvestMate warns you before a switch gets locked off
            forever.
          </p>
        </div>
      </div>
      {loadError && <div className="error">{loadError}</div>}
      <div className="preflight-grid">
        <div className="inspect-form">
          <label>ADD TOKENS TO YOUR BASKET</label>
          <div className="asset-chips">
            {assets.map((asset) => (
              <button
                key={asset.address}
                className="asset-chip"
                onClick={() => addAsset(asset)}
                disabled={picks.some(
                  (p) => p.asset.address.toLowerCase() === asset.address.toLowerCase()
                )}
              >
                <TokenIcon symbol={asset.symbol} imageUrl={asset.imageUrl} seed={asset.address} size={18} />
                {asset.symbol}
                {asset.paysRewards ? <small>pays {asset.rewardSymbol || "rewards"}</small> : null}
              </button>
            ))}
          </div>
          <div className="input-row" style={{ marginTop: 14 }}>
            <input
              value={paste}
              onChange={(e) => {
                setPaste(e.target.value);
                setPasteError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") addPasted();
              }}
              spellCheck={false}
              placeholder="Or paste a token address 0x…"
            />
            <button className="primary" onClick={addPasted} disabled={!paste.trim()}>
              Add
            </button>
          </div>
          {pasteError && <p className="preflight-note">{pasteError}</p>}
          <p className="preflight-note">
            Reward-paying tokens seen in live Composites:{" "}
            {[...catalogueRewardSymbols.keys()].slice(0, 14).join(", ") || "loading…"}.
            If your token pays holder rewards, its switch must be on.
          </p>
        </div>
        <div className="inspect-form">
          <label>YOUR BASKET AND SWITCHES</label>
          {picks.length === 0 ? (
            <p className="preflight-note">
              Nothing picked yet. Add tokens on the left. Try MONTRA with its
              switch off to see the warning.
            </p>
          ) : (
            picks.map((pick, i) => (
              <div className="pick-row" key={pick.asset.address}>
                <TokenIcon symbol={pick.asset.symbol} imageUrl={pick.asset.imageUrl} seed={pick.asset.address} size={24} />
                <div>
                  <b>{pick.asset.symbol}</b>
                  <small>
                    {pick.asset.unknown
                      ? "Unknown token. Reward behaviour not verified"
                      : pick.asset.paysRewards
                        ? `Pays holder rewards in ${pick.asset.rewardSymbol || "another token"}`
                        : "No holder rewards known"}
                  </small>
                </div>
                <button
                  className={pick.on ? "switch-pill on" : "switch-pill"}
                  onClick={() =>
                    setPicks((prev) =>
                      prev.map((p, j) => (j === i ? { ...p, on: !p.on } : p))
                    )
                  }
                  aria-pressed={pick.on}
                >
                  {pick.on ? "ON" : "OFF"}
                </button>
                <button
                  className="pick-remove"
                  onClick={() => setPicks((prev) => prev.filter((_, j) => j !== i))}
                  aria-label={`Remove ${pick.asset.symbol}`}
                >
                  ✕
                </button>
              </div>
            ))
          )}
          {picks.length > 0 && (
            <div className={verdict.safe ? "verdict safe" : "verdict warn"}>
              {verdict.safe ? (
                <p>
                  <b>Safe to create.</b> Every token that pays rewards has its
                  switch on. Recommended claim mask: {verdict.recommendedMask} (
                  {verdict.recommendedHex}).
                </p>
              ) : (
                <>
                  <p>
                    <b>
                      {verdict.warnings.length > 0
                        ? "Do not create it like this yet."
                        : "Not verified safe yet."}
                    </b>
                  </p>
                  {verdict.unknown.map((w) => (
                    <p key={w.symbol}>
                      ⚠ {w.symbol} is unknown to HarvestMate, so we cannot say
                      whether it pays holder rewards. This is not a safe
                      verdict. Keep its switch ON unless you have verified it
                      pays no rewards.
                    </p>
                  ))}
                  {verdict.warnings.map((w) => (
                    <p key={w.symbol}>
                      ⚠ {w.symbol}{" "}
                      {w.unknown
                        ? "is unknown and its switch is OFF. If it pays holder rewards, they will be stranded forever."
                        : "pays holder rewards"}
                      {!w.unknown &&
                        `${w.rewardSymbol ? ` in ${w.rewardSymbol}` : ""}, but its switch is OFF. Those rewards will be stranded forever, and the switch is locked at creation.`}
                    </p>
                  ))}
                  <p>
                    Recommended claim mask: {verdict.recommendedMask} (
                    {verdict.recommendedHex}).
                  </p>
                </>
              )}
              <button
                className="outline"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(verdict.recommendedMask)
                    .then(() => setCopiedMask(true))
                    .catch(() => setCopiedMask(false));
                }}
              >
                {copiedMask ? "Copied ✓" : "Copy recommended mask"}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}


export default function Home() {
  const [welcome, setWelcome] = useState(true);
  const [tab, setTab] = useState<"rewards" | "inspect" | "stranded" | "preflight">("rewards");
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [catalogueError, setCatalogueError] = useState("");
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [rewardOnly, setRewardOnly] = useState(true);
  const [sortMode, setSortMode] = useState<"reward" | "held" | "holders">("reward");
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "[]");
      return Array.isArray(saved)
        ? saved.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [value, setValue] = useState("");
  const [data, setData] = useState<Inspection | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [networkIntel, setNetworkIntel] = useState<NetworkIntel | null>(null);
  const [networkError, setNetworkError] = useState("");
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkCheckedAt, setNetworkCheckedAt] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<Address | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  // True only after an explicit Connect click in this session, so provider
  // events cannot silently reconnect after Disconnect (persisted flag) or
  // before the user ever asked to connect.
  const walletOptInRef = useRef(false);
  const [txBusy, setTxBusy] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [txStatus, setTxStatus] = useState("");
  const [deltas, setDeltas] = useState<BalanceDelta[]>([]);

  const loadCatalogue = useCallback(async () => {
    setCatalogueLoading(true);
    try {
      const result = await fetchJson<Catalogue>("/api/catalogue", {
        cache: "no-store"
      });
      setCatalogue(result);
      setCatalogueError("");
    } catch (e) {
      setCatalogueError(
        e instanceof Error ? e.message : "Could not load the catalogue."
      );
    } finally {
      setCatalogueLoading(false);
    }
  }, []);

  const inspect = useCallback(
    async (input: string, action: "inspect" | "simulate" = "inspect", address?: string) => {
      if (action === "inspect") {
        // Keep the previous inspection on screen until the new one loads,
        // so a bad paste does not wipe what the user was reading.
        setLoading(true);
        setValue(input);
      } else {
        setSimulating(true);
      }
      setError("");
      try {
        const result = await readComposite(input, action, address);
        if (action === "inspect") {
          setHistory(null);
          setTxHash("");
          setTxStatus("");
          setDeltas([]);
        }
        setData(result);
        setTab("inspect");
        setWelcome(false);
        const url = new URL(window.location.href);
        url.searchParams.set("c", result.address);
        window.history.replaceState(null, "", url.toString());
        if (action === "inspect") {
          setHistoryLoading(true);
          fetchJson<History>("/api/inspect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ address: result.address, action: "history" })
          })
            .then(setHistory)
            .catch(() => setHistory(null))
            .finally(() => setHistoryLoading(false));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Inspection failed");
      } finally {
        setLoading(false);
        setSimulating(false);
      }
    },
    []
  );

  // Deep link: ?c=<address> opens straight into the inspector.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const linked = params.get("c");
    if (linked && /^0x[a-fA-F0-9]{40}$/.test(linked)) {
      // Deep links are external input; loading the linked Composite on
      // mount is exactly the synchronisation this effect exists for.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void inspect(linked);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureCatalogue = useCallback(() => {
    if (!catalogue && !catalogueLoading) void loadCatalogue();
  }, [catalogue, catalogueLoading, loadCatalogue]);

  useEffect(() => {
    // Landing page shows live catalogue counts, so start loading on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    ensureCatalogue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const result = await fetchJson<NetworkIntel>("/api/network-intelligence", {
          cache: "no-store"
        });
        if (result.status !== "verified") throw new Error("Precompile data unavailable");
        if (alive) {
          setNetworkIntel(result);
          setNetworkError("");
          setNetworkCheckedAt(result.checkedAt);
        }
      } catch (e) {
        if (alive) {
          setNetworkError(
            e instanceof Error ? e.message : "Network intelligence unavailable"
          );
        }
      } finally {
        if (alive) setNetworkLoading(false);
      }
    };
    void load();
    const timer = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccounts = (accounts: unknown) => {
      if (!Array.isArray(accounts) || !accounts[0]) {
        setWalletAddress(null);
        return;
      }
      if (!walletOptInRef.current && readWalletDisconnected(localStorage)) return;
      setWalletAddress(accounts[0] as Address);
    };
    const handleChain = (chainId: unknown) => {
      if (readWalletDisconnected(localStorage) && !walletOptInRef.current) return;
      if (chainId !== "0x1863d" && walletOptInRef.current && window.ethereum) {
        const provider = window.ethereum;
        const wallet = createWalletClient({ chain: ELYSIUM, transport: custom(provider) });
        setTxStatus("Wallet left Elysium (99901). Approve the switch back to keep harvesting.");
        void ensureElysiumChain(provider, () => wallet.getChainId())
          .then(() => setTxStatus("Wallet back on Elysium (99901)."))
          .catch((e) =>
            setTxStatus(
              e instanceof Error
                ? e.message
                : "Wallet left Elysium (99901). Switch back before harvesting."
            )
          );
      }
    };
    window.ethereum.on?.("accountsChanged", handleAccounts);
    window.ethereum.on?.("chainChanged", handleChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccounts);
      window.ethereum?.removeListener?.("chainChanged", handleChain);
    };
  }, []);

  function toggleWatch(address: string) {
    setWatchlist((current) => {
      const next = current.includes(address)
        ? current.filter((item) => item !== address)
        : [...current, address];
      try {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  }

  async function connectWallet() {
    if (!window.ethereum) {
      setTxStatus(
        "No EVM wallet detected. Install or open MetaMask, Rabby, or another injected wallet."
      );
      return;
    }
    setWalletBusy(true);
    setTxStatus("");
    walletOptInRef.current = true;
    try {
      const provider = window.ethereum;
      const accounts = (await provider.request({
        method: "eth_requestAccounts"
      })) as string[];
      if (!accounts?.[0]) throw new Error("Wallet returned no account.");
      const wallet = createWalletClient({ chain: ELYSIUM, transport: custom(provider) });
      // Wrong chain: prompt switch to Elysium, add it first if unknown.
      await ensureElysiumChain(provider, () => wallet.getChainId());
      writeWalletDisconnected(localStorage, false);
      setWalletAddress(accounts[0] as Address);
      setTxStatus(
        "Wallet connected on Elysium. Harvests require a separate confirmation in your wallet."
      );
    } catch (e) {
      walletOptInRef.current = false;
      // A rejected switch/add must not leave a silent reconnect behind:
      // eth_requestAccounts may already have granted permission.
      writeWalletDisconnected(localStorage, true);
      setWalletAddress(null);
      setTxStatus(e instanceof Error ? e.message : "Wallet connection failed.");
    } finally {
      setWalletBusy(false);
    }
  }

  function disconnectWallet() {
    walletOptInRef.current = false;
    // Flag + state clear synchronously inside the session helper, then the
    // eth_accounts permission is revoked best-effort in the background.
    void disconnectWalletSession({
      provider: window.ethereum,
      storage: localStorage,
      clear: () => setWalletAddress(null)
    });
    setTxStatus("Wallet disconnected from HarvestMate.");
  }

  async function executeHarvest() {
    if (!data || !walletAddress || !window.ethereum) return;
    setTxBusy(true);
    setTxHash("");
    setTxStatus("");
    setDeltas([]);
    // Fresh baseline right before signing, so deltas are not measured
    // against a stale inspection from minutes earlier.
    let balancesBefore = new Map(
      data.assets.map((asset) => [asset.address.toLowerCase(), asset])
    );
    try {
      const provider = window.ethereum;
      const wallet = createWalletClient({
        account: walletAddress,
        chain: ELYSIUM,
        transport: custom(provider)
      });
      const publicClient = createPublicClient({
        chain: ELYSIUM,
        transport: http(ELYSIUM.rpcUrls.default.http[0])
      });
      await ensureElysiumChain(provider, () => wallet.getChainId());
      const currentMask = await publicClient.readContract({
        address: data.address as Address,
        abi: COMPOSITE_ABI,
        functionName: "claimMask"
      });
      if (currentMask === 0n) {
        throw new Error("This Composite currently has no reward-enabled harvest legs.");
      }
      if (currentMask.toString() !== data.claimMask) {
        throw new Error(
          "The Composite claim mask changed since inspection. Inspect it again before harvesting."
        );
      }
      const { request } = await publicClient.simulateContract({
        account: walletAddress,
        address: data.address as Address,
        abi: COMPOSITE_ABI,
        functionName: "harvest",
        args: [currentMask]
      });
      try {
        const fresh = await readComposite(data.address);
        balancesBefore = new Map(
          fresh.assets.map((asset) => [asset.address.toLowerCase(), asset])
        );
      } catch {
        // Keep the inspection baseline if the fresh read fails.
      }
      setTxStatus("Simulation passed. Confirm the harvest transaction in your wallet.");
      const hash = await wallet.writeContract(request);
      setTxHash(hash);
      setTxStatus("Transaction submitted. Waiting for Elysium confirmation…");
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
        timeout: 120_000
      });
      if (receipt.status !== "success") {
        setTxStatus("Transaction was mined but reverted.");
        return;
      }
      setTxStatus("Harvest transaction confirmed successfully.");
      // Re-read the Composite and show what actually changed.
      try {
        const after = await readComposite(data.address);
        const changes: BalanceDelta[] = [];
        for (const asset of after.assets) {
          const before = balancesBefore.get(asset.address.toLowerCase());
          if (
            before?.balanceRaw != null &&
            asset.balanceRaw != null &&
            asset.decimals !== null
          ) {
            const delta = BigInt(asset.balanceRaw) - BigInt(before.balanceRaw);
            if (delta !== 0n) {
              changes.push({
                symbol: asset.symbol || short(asset.address),
                deltaFormatted:
                  (delta > 0n ? "+" : "") + formatUnits(delta, asset.decimals)
              });
            }
          }
        }
        setDeltas(changes);
        setData((current) =>
          current ? { ...after, simulation: current.simulation } : after
        );
      } catch {
        // The transaction is confirmed either way; deltas are a bonus.
      }
    } catch (e) {
      // Never dump a raw viem/RPC error wall on the user.
      const raw = e instanceof Error ? e.message : "";
      setTxStatus(
        /user rejected|rejected the request/i.test(raw)
          ? "Harvest cancelled in your wallet. Nothing was sent."
          : /claim mask changed|no reward-enabled harvest legs/i.test(raw)
            ? raw
            : /revert/i.test(raw)
              ? "The harvest reverted in simulation on Elysium, so nothing was sent. Inspect the Composite again before retrying."
              : /http request failed|fetch|network|timeout|bad gateway/i.test(raw)
                ? "Could not reach Elysium to check the harvest. Nothing was sent. Try again in a moment."
                : "Harvest failed or was rejected. Nothing was sent unless your wallet shows a transaction."
      );
    } finally {
      setTxBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void inspect(value);
  }

  const visibleCatalogue = useMemo(() => {
    if (!catalogue) return [];
    const query = search.trim().toLowerCase();
    const filtered = catalogue.composites.filter((entry) => {
      if (rewardOnly && entry.rewardLegCount === 0 && !watchlist.includes(entry.address)) {
        return false;
      }
      if (!query) return true;
      return (
        entry.name.toLowerCase().includes(query) ||
        entry.symbol.toLowerCase().includes(query) ||
        entry.address.toLowerCase().includes(query) ||
        entry.rewardSymbols.some((symbol) => symbol.toLowerCase().includes(query))
      );
    });
    return sortCatalogueEntries(filtered, sortMode);
  }, [catalogue, search, rewardOnly, watchlist, sortMode]);

  const passed =
    data?.simulation?.legs.filter((leg) => leg.status === "passed").length || 0;
  const failed =
    data?.simulation?.legs.filter((leg) => leg.status === "failed").length || 0;
  const gasEstimateHype =
    data?.simulation?.gasUnits && networkIntel
      ? trimAmount(
          formatUnits(
            BigInt(data.simulation.gasUnits) * BigInt(networkIntel.gas.totalGasWei),
            18
          ),
          8
        )
      : null;

  if (welcome) {
    return (
      <main className="welcome">
        <nav className="nav shell">
          <a className="brand" href="#">
            <Brand />
            harvestmate
          </a>
          <div className="nav-links">
            <WalletButton
              address={walletAddress}
              busy={walletBusy}
              onConnect={() => void connectWallet()}
              onDisconnect={disconnectWallet}
            />
            <a
              className="external"
              href="https://x.com/fawaztechyt_/status/2136473800946622603"
              target="_blank"
              rel="noreferrer"
            >
              Demo thread on X ↗
            </a>
            <a
              className="external"
              href="https://github.com/fawazfff/HarvestMate"
              target="_blank"
              rel="noreferrer"
            >
              GitHub ↗
            </a>
            <a
              className="external"
              href="https://composites.montramarkets.xyz/"
              target="_blank"
              rel="noreferrer"
            >
              Montra Composites ↗
            </a>
          </div>
        </nav>
        <WalletStatus status={txStatus} onDismiss={() => setTxStatus("")} />
        <section className="welcome-hero shell">
          <div className="welcome-copy">
            <span className="eyebrow">
              <i /> BUILT FOR MONTRA COMPOSITES
            </span>
            <h1>
              See what your
              <br />
              <em>Composite can earn.</em>
            </h1>
            <p>
              A Composite is a basket of tokens. Some tokens inside pay rewards
              to their holders, but only if the basket was set up to collect
              them. HarvestMate checks every Composite on Elysium and shows
              you, in plain terms, which ones can collect rewards, what one
              share holds, and whether collecting works right now.
            </p>
            <div className="live-stats" aria-label="Live catalogue statistics">
              <div>
                <b>
                  <CountUp value={catalogue?.total ?? null} />
                </b>
                <span>Composites tracked live</span>
              </div>
              <div>
                <b>
                  <CountUp value={catalogue?.rewardEnabled ?? null} />
                </b>
                <span>can collect rewards</span>
              </div>
              <div>
                <b>No wallet</b>
                <span>needed to browse and test</span>
              </div>
            </div>
            <button
              className="primary welcome-cta"
              onClick={() => {
                setWelcome(false);
                ensureCatalogue();
              }}
            >
              Browse reward Composites <b>→</b>
            </button>
            <button
              className="outline welcome-secondary"
              onClick={() => {
                setWelcome(false);
                void inspect(BEDROCK);
              }}
            >
              See a live example: Bedrock
            </button>
            <div className="welcome-points">
              <span>
                <b>01</b> Find a Composite that can collect rewards
              </span>
              <span>
                <b>02</b> See what is inside and what one share holds
              </span>
              <span>
                <b>03</b> Test the harvest free, then collect with your wallet
              </span>
            </div>
          </div>
          <div className="hero-art">
            <div className="orbit o1" />
            <div className="orbit o2" />
            <article className="preview">
              <div className="preview-top">
                <span>REWARD WATCHLIST</span>
                <b>LIVE EXAMPLE</b>
              </div>
              <div className="preview-name">
                <span>B</span>
                <div>
                  <strong>Bedrock</strong>
                  <small>COMPOSITE · ELYSIUM</small>
                </div>
              </div>
              <div className="preview-token glow-row">
                <TokenIcon
                  symbol="MONTRA"
                  imageUrl="https://api.montramarkets.xyz/metadata/43e7a49c-c227-4fed-a5a9-d598ffc83073/image"
                  size={24}
                />
                <b>MONTRA</b>
                <span>Rewards can be collected</span>
                <i>ON</i>
              </div>
              <div className="preview-token dim-row">
                <TokenIcon symbol="WHYPE" seed="0xba876237b0f021a6c6d852d6c26e107997cc5e81" size={24} />
                <b>WHYPE</b>
                <span>Not marked for rewards</span>
                <i className="off">OFF</i>
              </div>
              <div className="preview-token dim-row">
                <TokenIcon symbol="KNTQ" seed="0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0" size={24} />
                <b>KNTQ</b>
                <span>Collected rewards land here</span>
                <i className="off">IN</i>
              </div>
              <div className="preview-foot">
                <span>CLAIM MASK</span>
                <b>0x01</b>
              </div>
            </article>
            <span className="chip chip-a">Elysium · 99901</span>
            <span className="chip chip-b">Factory-verified</span>
          </div>
        </section>
        <div className="marquee" aria-hidden="true">
          <div className="marquee-track">
            {[0, 1].map((copy) => (
              <span key={copy}>
                REWARD-ENABLED TOKENS ✦ CLAIM MASKS CHECKED ONCHAIN ✦
                FACTORY-VERIFIED ✦ HARVEST SIMULATION ✦ GAS PRICED IN HYPE ✦
                POOL DRIFT ✦ STRANDED-REWARD WARNINGS ✦&nbsp;
              </span>
            ))}
          </div>
        </div>
        <div className="welcome-foot">
          <div className="shell">
            <b>READ FIRST, SIGN LAST</b>
            <span>
              Browsing, inspection and simulation need no wallet. A harvest is only
              sent after you approve it in your wallet.
            </span>
            <span className="welcome-foot-links">
              <a href="https://x.com/fawaztechyt_/status/2136473800946622603" target="_blank" rel="noreferrer">
                Demo thread on X ↗
              </a>
              <a href="https://github.com/fawazfff/HarvestMate" target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            </span>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      <nav className="nav shell app-nav">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            setWelcome(true);
          }}
        >
          <Brand />
          harvestmate
        </a>
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === "rewards"}
            className={tab === "rewards" ? "selected" : ""}
            onClick={() => {
              setTab("rewards");
              setError("");
              ensureCatalogue();
            }}
          >
            Catalogue{" "}
            <small>{catalogue ? catalogue.rewardEnabled : "…"}</small>
          </button>
          <button
            role="tab"
            aria-selected={tab === "inspect"}
            className={tab === "inspect" ? "selected" : ""}
            onClick={() => {
              setTab("inspect");
              setError("");
            }}
          >
            Inspector
          </button>
          <button
            role="tab"
            aria-selected={tab === "stranded"}
            className={tab === "stranded" ? "selected" : ""}
            onClick={() => {
              setTab("stranded");
              setError("");
              ensureCatalogue();
            }}
          >
            Stranded
          </button>
          <button
            role="tab"
            aria-selected={tab === "preflight"}
            className={tab === "preflight" ? "selected" : ""}
            onClick={() => {
              setTab("preflight");
              setError("");
              ensureCatalogue();
            }}
          >
            Creator check
          </button>
        </div>
        <div className="nav-right">
          <span className="network">
            <i /> ELYSIUM · 99901
          </span>
          <WalletButton
            address={walletAddress}
            busy={walletBusy}
            onConnect={() => void connectWallet()}
            onDisconnect={disconnectWallet}
          />
          <a
            className="external"
            href="https://composites.montramarkets.xyz/"
            target="_blank"
            rel="noreferrer"
          >
            Montra ↗
          </a>
        </div>
      </nav>
      <WalletStatus status={txStatus} onDismiss={() => setTxStatus("")} />

      {tab === "stranded" ? (
        <StrandedBoard
          catalogue={catalogue}
          loading={catalogueLoading}
          onInspect={(address) => {
            setTab("inspect");
            void inspect(address);
          }}
        />
      ) : tab === "preflight" ? (
        <CreatorPreflight catalogue={catalogue} />
      ) : tab === "rewards" ? (
        <section className="dashboard shell">
          <NetworkPanel
            data={networkIntel}
            loading={networkLoading}
            error={networkError}
            checkedAt={networkCheckedAt}
          />
          <div className="dash-head">
            <div>
              <span className="eyebrow">
                <i /> COMPOSITE DISCOVERY
              </span>
              <h1>
                Rewards catalogue<span>.</span>
              </h1>
              <p>
                {rewardOnly
                  ? "Composites with reward collection enabled in their onchain configuration, read live from Elysium."
                  : "Every Composite on Elysium, including ones with no reward collection, read live from the chain."}
              </p>
            </div>
            <a
              className="outline"
              href="https://composites.montramarkets.xyz/"
              target="_blank"
              rel="noreferrer"
            >
              Explore on Montra ↗
            </a>
          </div>

          <div className="catalogue-tools">
            <input
              aria-label="Search Composites"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, symbol, reward token or address"
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={rewardOnly}
                onChange={(event) => setRewardOnly(event.target.checked)}
              />
              Reward-enabled only
            </label>
            <label className="toggle">
              Sort
              <select
                aria-label="Sort catalogue"
                value={sortMode}
                onChange={(event) =>
                  setSortMode(event.target.value as "reward" | "held" | "holders")
                }
              >
                <option value="reward">Reward legs</option>
                <option value="held">Held value</option>
                <option value="holders">Holders</option>
              </select>
            </label>
            <button
              className="outline"
              onClick={() => void loadCatalogue()}
              disabled={catalogueLoading}
            >
              {catalogueLoading ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          <div className="list-meta">
            <div>
              <b>{catalogue ? visibleCatalogue.length : "—"}</b>
              {catalogue
                ? `of ${catalogue.total} Composites · ${catalogue.rewardEnabled} reward-enabled`
                : "Composites"}
            </div>
            <span>
              {catalogueLoading ? (
                <>
                  <i className="spinner" /> Checking Elysium…
                </>
              ) : catalogue ? (
                `BLOCK ${Number(catalogue.blockNumber).toLocaleString()} · ${checkedLabel(catalogue.checkedAt) || ""}`
              ) : (
                "ONCHAIN CHECK"
              )}
            </span>
          </div>

          {catalogueError && (
            <div className="error">
              <b>Catalogue failed to load</b>
              <p>{catalogueError}</p>
            </div>
          )}
          {error && <div className="error">{error}</div>}

          {!catalogue && catalogueLoading ? (
            <div className="loading-list" aria-label="Loading catalogue">
              <div />
              <div />
              <div />
            </div>
          ) : (
            <div className="sample-list">
              {visibleCatalogue.map((entry, index) => (
                <article
                  className="sample"
                  key={entry.address}
                  style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}
                >
                  <div
                    className="sample-icon"
                    style={entry.imageUrl ? undefined : avatarStyle(entry.address)}
                  >
                    {entry.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={entry.imageUrl} alt="" loading="lazy" />
                    ) : (
                      initials(entry.name || entry.symbol)
                    )}
                  </div>
                  <div className="sample-info">
                    <div className="sample-title">
                      <h2>{entry.name}</h2>
                      {entry.nameShared && (
                        <span
                          className="pending"
                          title="Another Composite uses this name. Check the address."
                        >
                          ⚠ NAME SHARED
                        </span>
                      )}
                      <span className={entry.rewardLegCount > 0 ? "verified" : "pending"}>
                        {entry.rewardLegCount > 0
                          ? "● REWARD-ENABLED"
                          : "○ NO REWARD LEGS"}
                      </span>
                      <button
                        className="watch-button"
                        aria-pressed={watchlist.includes(entry.address)}
                        title={
                          watchlist.includes(entry.address)
                            ? "Remove from watchlist"
                            : "Add to watchlist"
                        }
                        onClick={() => toggleWatch(entry.address)}
                      >
                        {watchlist.includes(entry.address) ? "★ Watching" : "☆ Watch"}
                      </button>
                    </div>
                    <p>
                      {entry.rewardLegCount > 0 ? (
                        <>
                          <span className="reward-token-icons">
                            {(entry.rewardTokens || []).map((token: { symbol: string; imageUrl: string | null }) => (
                              <TokenIcon
                                key={token.symbol}
                                symbol={token.symbol}
                                imageUrl={token.imageUrl}
                                seed={entry.address + token.symbol}
                                size={18}
                              />
                            ))}
                          </span>
                          {entry.rewardSymbols.join(" · ") + " reward-enabled"}
                        </>
                      ) : (
                        "No tokens marked for reward collection"
                      )}
                      {" · "}
                      {entry.assetCount} asset{entry.assetCount === 1 ? "" : "s"} · supply{" "}
                      {trimAmount(entry.totalSupplyFormatted, 2)} {entry.symbol}
                      {entry.holders !== null && ` · ${entry.holders} holder${entry.holders === 1 ? "" : "s"}`}
                      {entry.heldUsd !== null &&
                        ` · $${entry.heldUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} held`}
                      {entry.valuePerShareUsd !== null &&
                        entry.totalSupply !== "0" &&
                        ` · $${entry.valuePerShareUsd.toFixed(2)}/share`}
                      {entry.strandedCount > 0 &&
                        ` · ⚠ ${entry.strandedCount} stranded reward leg${entry.strandedCount === 1 ? "" : "s"}`}
                    </p>
                    <div className="address">
                      {short(entry.address)}{" "}
                      <button
                        onClick={() => void copyText(entry.address, entry.address)}
                      >
                        {copied === entry.address ? "Copied" : "Copy address"}
                      </button>
                    </div>
                  </div>
                  <div className="sample-actions">
                    <b>
                      {String(entry.rewardLegCount).padStart(2, "0")}
                      <small>REWARD LEGS</small>
                    </b>
                    <button
                      onClick={() =>
                        void inspect(
                          "https://composites.montramarkets.xyz/c/" + entry.address,
                          "inspect",
                          entry.address
                        )
                      }
                    >
                      Inspect →
                    </button>
                    <a
                      href={"https://composites.montramarkets.xyz/c/" + entry.address}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View on Montra ↗
                    </a>
                  </div>
                </article>
              ))}
              {catalogue && visibleCatalogue.length === 0 && (
                <div className="empty">
                  <b>No Composites match.</b>
                  <p>Try a different search, or turn off the reward-only filter.</p>
                  <button
                    className="outline"
                    onClick={() => {
                      setSearch("");
                      setRewardOnly(false);
                    }}
                  >
                    Clear search and filters
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="list-note">
            <b>About this list</b>
            <p>
              {catalogue?.note ||
                "Seeded from Montra's CompositeFactory creations and extended by scanning factory logs, then read live from Elysium. A Composite is listed as reward-enabled only when its current claim mask marks at least one asset."}{" "}
              Starred Composites stay in your watchlist on this device.
            </p>
          </div>
        </section>
      ) : (
        <section className="inspector shell">
          <NetworkPanel
            data={networkIntel}
            loading={networkLoading}
            error={networkError}
            checkedAt={networkCheckedAt}
          />
          <div className="inspect-heading">
            <span className="eyebrow">
              <i /> LIVE COMPOSITE INSPECTOR
            </span>
            <h1>
              Inspect a Composite<span>.</span>
            </h1>
            <p>
              Read its recipe, verify reward settings and factory provenance, see
              what one share holds, simulate the call, and harvest with your wallet.
            </p>
          </div>
          <form className="inspect-form" onSubmit={submit}>
            <label htmlFor="composite">COMPOSITE LINK OR CONTRACT ADDRESS</label>
            <div className="input-row">
              <input
                id="composite"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                spellCheck={false}
                placeholder="Paste a Composite link or 0x address"
              />
              <button className="primary" disabled={loading || !value.trim()}>
                {loading ? "Inspecting…" : "Inspect →"}
              </button>
            </div>
            <div className="form-foot">
              <button
                type="button"
                onClick={() => void inspect(BEDROCK)}
              >
                Use Bedrock demo
              </button>
              <span>Live Elysium reads · Wallet optional</span>
            </div>
          </form>

          {error && (
            <div className="error">
              <b>Inspection failed</b>
              <p>{error}</p>
            </div>
          )}

          {data ? (
            <div className="result">
              <div className="result-head">
                <div>
                  <span className="result-avatar">
                      {data.market?.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={data.market.imageUrl} alt="" loading="lazy" />
                      ) : (
                        data.symbol.slice(0, 1)
                      )}
                    </span>
                  <div>
                    <h2>{data.name}</h2>
                    <small>
                      {data.symbol} · {short(data.address)}
                      {checkedLabel(data.inspectedAt)
                        ? ` · ${checkedLabel(data.inspectedAt)}`
                        : ""}
                    </small>
                  </div>
                  <span
                    className={
                      data.factoryVerified === true
                        ? "verified"
                        : data.factoryVerified === false
                          ? "failed"
                          : "pending"
                    }
                  >
                    {data.factoryVerified === true
                      ? "● FACTORY VERIFIED"
                      : data.factoryVerified === false
                        ? "● NOT FACTORY RECOGNISED"
                        : "○ PROVENANCE UNCHECKED"}
                  </span>
                </div>
                <div className="result-links">
                  <button
                    onClick={() =>
                      void copyText(
                        window.location.origin + "/?c=" + data.address,
                        "share"
                      )
                    }
                  >
                    {copied === "share" ? "Link copied" : "Copy share link"}
                  </button>
                  <button
                    onClick={() =>
                      void copyText(
                        [
                          `${data.name} (${data.symbol}) on Elysium`,
                          `Address: ${data.address}`,
                          `Factory verified: ${data.factoryVerified === true ? "yes" : data.factoryVerified === false ? "no" : "unchecked"}`,
                          `Claim mask: ${data.claimMask} (${data.claimMaskHex})`,
                          `Reward-enabled: ${
                            data.assets
                              .filter((a) => a.rewardEnabled)
                              .map((a) => a.symbol)
                              .join(", ") || "none"
                          }`,
                          data.market?.valuePerShareUsd != null
                            ? `Value per share: $${data.market.valuePerShareUsd.toFixed(2)}`
                            : null,
                          `Checked with HarvestMate: ${window.location.origin}/?c=${data.address}`
                        ]
                          .filter(Boolean)
                          .join("\n"),
                        "summary"
                      )
                    }
                  >
                    {copied === "summary" ? "Summary copied" : "Copy summary"}
                  </button>
                  <a
                    href={"https://composites.montramarkets.xyz/c/" + data.address}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on Montra ↗
                  </a>
                </div>
              </div>

              <div className="metrics">
                <div>
                  <small>UNDERLYING ASSETS</small>
                  <b>{data.assets.length}</b>
                </div>
                <div>
                  <small>REWARD-ENABLED TOKENS</small>
                  <b>{data.rewardLegCount}</b>
                </div>
                <div>
                  <small>CLAIM MASK</small>
                  <b>
                    {data.claimMask} <span className="metric-sub">{data.claimMaskHex}</span>
                  </b>
                </div>
                <div>
                  <small>TOTAL SUPPLY</small>
                  <b>{trimAmount(data.totalSupplyFormatted, 2)}</b>
                </div>
              </div>

              {data.maskHasExtraBits && (
                <div className="error">
                  <b>Unusual claim mask</b>
                  <p>
                    This mask sets bits beyond the asset list. HarvestMate will not
                    treat those bits as reward legs; check the contract before
                    harvesting.
                  </p>
                </div>
              )}

              <div className="asset-panel">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">THE RECIPE</span>
                    <h3>Tokens held by this Composite</h3>
                  </div>
                  <span>{data.assets.length} ASSETS</span>
                </div>
                {data.assets.map((asset) => (
                  <div className="asset" key={asset.address}>
                    <div>
                      <small>{String(asset.index + 1).padStart(2, "0")}</small>
                      <TokenIcon
                        symbol={asset.symbol || "?"}
                        imageUrl={data.market?.tokenImages?.[asset.address.toLowerCase()]}
                        seed={asset.address}
                        size={26}
                      />
                      <b>{asset.symbol || short(asset.address)}</b>
                      <code>{short(asset.address)}</code>
                    </div>
                    <div>
                      <b>{trimAmount(asset.balanceFormatted)}</b>
                      <small>Balance held, not pending rewards</small>
                    </div>
                    <div>
                      <b>
                        {data.totalSupply === "0"
                          ? "—"
                          : trimAmount(asset.perShareFormatted)}
                      </b>
                      <small>
                        {data.totalSupply === "0"
                          ? "No shares issued yet"
                          : "What one share holds"}
                      </small>
                    </div>
                    <span className={asset.rewardEnabled ? "flag-on" : "flag-off"}>
                      {asset.rewardEnabled ? "REWARD ENABLED" : "NOT ENABLED"}
                    </span>
                  </div>
                ))}
                <p>
                  A reward-enabled flag means the Composite is configured to collect
                  this token&apos;s holder rewards. It does not mean rewards are
                  currently waiting. Redeeming does not collect waiting rewards, so
                  collect first if you want your part of them. {data.verification}
                </p>
              </div>

              {data.market && (
                <div className="history-panel market-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">MARKET</span>
                      <h3>Value, holders and pool drift</h3>
                    </div>
                    <span>
                      {data.market.byMontra ? "BY MONTRA" : "COMMUNITY"}
                      {checkedLabel(data.inspectedAt)
                        ? ` · ${checkedLabel(data.inspectedAt)}`
                        : ""}
                    </span>
                  </div>
                  <div className="metrics market-metrics">
                    <div>
                      <small>VALUE PER SHARE</small>
                      <b>
                        {data.totalSupply !== "0" && data.market.valuePerShareUsd != null
                          ? "$" + data.market.valuePerShareUsd.toFixed(2)
                          : "—"}
                      </b>
                      {data.market.change24hPct != null && (
                        <small>
                          {data.market.change24hPct >= 0 ? "+" : ""}
                          {data.market.change24hPct.toFixed(1)}% 24h
                        </small>
                      )}
                    </div>
                    <div>
                      <small>HELD VALUE</small>
                      <b>
                        {data.market.heldUsd != null
                          ? "$" +
                            data.market.heldUsd.toLocaleString(undefined, {
                              maximumFractionDigits: 0
                            })
                          : "—"}
                      </b>
                    </div>
                    <div>
                      <small>HOLDERS</small>
                      <b>{data.market.holders ?? "—"}</b>
                    </div>
                    <div>
                      <small>POOL DRIFT</small>
                      <b>
                        {driftLabel(data.market.poolPremiumBps)?.text || "No pool"}
                      </b>
                    </div>
                  </div>
                  {data.market.strandedSymbols.length > 0 && (
                    <p className="history-note">
                      ⚠ Stranded rewards: {data.market.strandedSymbols.join(", ")}{" "}
                      holder rewards were not marked at creation and can never be
                      collected by this Composite.
                    </p>
                  )}
                  {data.market.rewardsInside.length > 0 && (
                    <p className="history-note">
                      Rewards inside per share:{" "}
                      {data.market.rewardsInside
                        .map(
                          (r) =>
                            `${trimAmount(r.perShareFormatted)} ${r.symbol}` +
                            (r.usd != null ? ` ($${r.usd.toFixed(4)})` : "")
                        )
                        .join(" · ")}
                    </p>
                  )}
                </div>
              )}

              <div className="history-panel">
                <div className="panel-head">
                  <div>
                    <span className="eyebrow">HARVEST HISTORY</span>
                    <h3>Recent Harvested events</h3>
                  </div>
                  <span>
                    {history
                      ? history.source === "montra-activity"
                        ? "VIA MONTRA ACTIVITY"
                        : `BLOCKS ${Number(history.fromBlock).toLocaleString()}–${Number(history.toBlock).toLocaleString()}`
                      : historyLoading
                        ? "SCANNING…"
                        : "UNAVAILABLE"}
                  </span>
                </div>
                {historyLoading ? (
                  <p className="history-note">
                    <i className="spinner" /> Loading harvest history…
                  </p>
                ) : history && history.records.length > 0 ? (
                  history.records.slice(0, 8).map((record) => (
                    <div className="leg" key={record.transactionHash}>
                      <span>
                        {record.time
                          ? new Date(record.time).toLocaleString()
                          : `Block ${Number(record.blockNumber).toLocaleString()}`}
                        {record.mask ? ` · mask ${record.mask}` : ""}
                        {record.amounts && record.amounts.length > 0
                          ? " · collected " +
                            record.amounts
                              .map(
                                (a) =>
                                  `${trimAmount(a.amountFormatted)} ${a.symbol}`
                              )
                              .join(", ")
                          : ""}
                      </span>
                      <a
                        href={"https://explorer.elysium.xyz/tx/" + record.transactionHash}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {short(record.transactionHash)} ↗
                      </a>
                    </div>
                  ))
                ) : (
                  <p className="history-note">
                    {history
                      ? `No harvests found yet${checkedLabel(history.checkedAt) ? ` (${checkedLabel(history.checkedAt)?.toLowerCase()})` : ""}. That does not mean none are waiting — run the simulation below.`
                      : "Harvest history could not be read this time. Inspection and simulation still work."}
                  </p>
                )}
              </div>

              <div className="preflight">
                <div>
                  <span className="eyebrow">TRANSACTION PREFLIGHT</span>
                  <h3>Test the harvest path.</h3>
                  <p>
                    Simulate each enabled reward leg and the full harvest call before
                    you decide whether to submit.
                  </p>
                  <button
                    className="primary"
                    disabled={simulating || data.rewardLegCount === 0 || data.maskHasExtraBits}
                    onClick={() => void inspect(value, "simulate", data.address)}
                  >
                    {simulating ? "Checking…" : "Simulate harvest →"}
                  </button>
                  {data.rewardLegCount === 0 && (
                    <p className="hint">
                      Nothing to simulate: no reward legs are enabled.
                    </p>
                  )}
                  {data.maskHasExtraBits && (
                    <p className="hint">
                      Simulation and harvest are blocked while the claim mask
                      sets bits beyond the asset list.
                    </p>
                  )}
                </div>
                <div className="preflight-box">
                  {data.simulation ? (
                    <>
                      <b className={data.simulation.aggregate.status}>
                        {data.simulation.aggregate.status === "passed"
                          ? "Full harvest simulation passed"
                          : data.simulation.aggregate.status === "failed"
                            ? "Full harvest simulation reverted"
                            : "Simulation skipped"}
                      </b>
                      <p>{data.simulation.note}</p>
                      {data.simulation.legs.map((leg) => (
                        <div className="leg" key={leg.index}>
                          <span>
                            {data.assets.find((asset) => asset.index === leg.index)
                              ?.symbol || short(leg.assetAddress)}
                          </span>
                          <b className={leg.status}>
                            {leg.status === "passed"
                              ? "Preflight passed"
                              : "Preflight reverted"}
                          </b>
                        </div>
                      ))}
                      {data.simulation.gasUnits && (
                        <div className="leg">
                          <span>Estimated gas</span>
                          <b>
                            {Number(data.simulation.gasUnits).toLocaleString()} units
                            {gasEstimateHype
                              ? ` · ≈ ${gasEstimateHype} HYPE at the live precompile price`
                              : ""}
                          </b>
                        </div>
                      )}
                      {failed > 0 && passed > 0 && (
                        <p>
                          Some individual legs passed while others reverted. No
                          harvest was executed.
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="waiting">
                      Run the check to see whether the harvest call currently
                      simulates, and what it would cost in gas.
                    </div>
                  )}
                </div>
              </div>

              <section className="live-harvest">
                <div className="live-harvest-head">
                  <div>
                    <span className="eyebrow">LIVE HARVEST</span>
                    <h3>Submit harvest on Elysium</h3>
                    <p>
                      Connect your wallet, review the claim mask, then approve the
                      transaction in your wallet.
                    </p>
                  </div>
                  <span className="live-chain">CHAIN 99901</span>
                </div>
                <div className="live-harvest-details">
                  <div>
                    <small>CONTRACT</small>
                    <b>{short(data.address)}</b>
                  </div>
                  <div>
                    <small>HARVEST MASK</small>
                    <b>{data.claimMask}</b>
                  </div>
                  <div>
                    <small>REWARD LEGS</small>
                    <b>{data.rewardLegCount}</b>
                  </div>
                </div>
                <div className="live-actions">
                  {!walletAddress ? (
                    <button
                      className="primary"
                      onClick={() => void connectWallet()}
                      disabled={walletBusy}
                    >
                      {walletBusy ? "Connecting…" : "Connect wallet →"}
                    </button>
                  ) : (
                    <>
                      <span className="connected-wallet" title={walletAddress}>
                        Connected: {short(walletAddress)}
                      </span>
                      <button
                        className="outline disconnect-inline"
                        onClick={disconnectWallet}
                        disabled={txBusy}
                      >
                        Disconnect wallet
                      </button>
                      <button
                        className="primary"
                        onClick={() => void executeHarvest()}
                        disabled={
                          txBusy ||
                          data.maskHasExtraBits ||
                          data.rewardLegCount === 0 ||
                          !data.simulation ||
                          data.simulation.aggregate.status !== "passed"
                        }
                      >
                        {txBusy ? "Waiting…" : "Review & harvest →"}
                      </button>
                    </>
                  )}
                </div>
                {walletAddress &&
                  data.rewardLegCount > 0 &&
                  (!data.simulation ||
                    data.simulation.aggregate.status !== "passed") && (
                    <p className="hint">
                      Run “Simulate harvest” first — the live harvest unlocks when
                      the full simulation passes.
                    </p>
                  )}
                {txStatus && <p className="tx-status">{txStatus}</p>}
                {txHash && (
                  <p className="tx-status">
                    Transaction:{" "}
                    <a
                      href={"https://explorer.elysium.xyz/tx/" + txHash}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {short(txHash)} · View on explorer ↗
                    </a>
                  </p>
                )}
                {deltas.length > 0 && (
                  <div className="delta-box">
                    <b>What changed in the Composite</b>
                    {deltas.map((delta) => (
                      <div className="leg" key={delta.symbol}>
                        <span>{delta.symbol}</span>
                        <b className="passed">{delta.deltaFormatted}</b>
                      </div>
                    ))}
                  </div>
                )}
                <p className="live-warning">
                  This sends <code>harvest({data.claimMask})</code> to the Composite.
                  It may spend HYPE gas
                  {gasEstimateHype ? ` (estimated ≈ ${gasEstimateHype} HYPE)` : ""}.
                  The Composite&apos;s harvest logic determines where collected
                  rewards go. Only proceed if you understand and accept the
                  transaction shown in your wallet.
                </p>
              </section>

              <div className="safety">
                <b>✓ No transaction is sent until you approve it in your wallet.</b>
                <span>
                  Simulation is a preflight check, not proof that rewards are owed
                  or a guarantee of success.
                </span>
              </div>
            </div>
          ) : (
            <div className="empty">
              <b>No Composite inspected yet.</b>
              <p>Paste a link above or pick one from the catalogue.</p>
              <button
                onClick={() => {
                  setTab("rewards");
                  ensureCatalogue();
                }}
              >
                Back to catalogue
              </button>
            </div>
          )}
        </section>
      )}

      <footer className="footer shell">
        <a
          className="brand"
          href="#"
          onClick={(event) => {
            event.preventDefault();
            setWelcome(true);
          }}
        >
          <Brand />
          harvestmate
        </a>
        <div>
          <a
            href="https://composites.montramarkets.xyz/"
            target="_blank"
            rel="noreferrer"
          >
            Montra Composites ↗
          </a>
          <a
            href="https://composites.montramarkets.xyz/competition"
            target="_blank"
            rel="noreferrer"
          >
            Competition ↗
          </a>
          <a href="https://montralaunch.com/docs/composites" target="_blank" rel="noreferrer">
            Docs ↗
          </a>
          <a href="https://github.com/fawazfff/HarvestMate" target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
          <a
            href="https://x.com/fawaztechyt_/status/2136473800946622603"
            target="_blank"
            rel="noreferrer"
          >
            Demo thread on X ↗
          </a>
        </div>
        <small>Live harvest tools for Montra Composites · Elysium</small>
      </footer>
    </main>
  );
}
