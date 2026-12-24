"use client";

import { FormEvent, useState } from "react";

const BEDROCK_URL = "https://composites.montramarkets.xyz/c/0x78688be7f30a2c57614ea3ac62ad48bcc8c69806";

type Asset = {
  address: string;
  symbol: string | null;
  decimals: number | null;
  balanceRaw: string | null;
  balanceFormatted: string | null;
  rewardEnabled: boolean;
  index: number;
};

type Simulation = {
  aggregate: { status: "passed" | "failed" | "skipped"; reason?: string };
  legs: Array<{ index: number; assetAddress: string; status: "passed" | "failed"; reason?: string }>;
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
  rewardLegCount: number;
  assets: Asset[];
  inspectedAt: string;
  simulation?: Simulation;
  verification: string;
};

function shortAddress(value: string) {
  return value ? value.slice(0, 6) + "..." + value.slice(-4) : "Unknown";
}

function readableError(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "message" in value) {
    return String((value as { message: unknown }).message);
  }
  return "Something went wrong while reading the Composite.";
}

export default function HomePage() {
  const [compositeUrl, setCompositeUrl] = useState(BEDROCK_URL);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState("");

  async function callInspector(action: "inspect" | "simulate") {
    if (action === "inspect") {
      setLoading(true);
      setInspection(null);
    } else {
      setSimulating(true);
    }
    setError("");

    try {
      const response = await fetch("/api/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          value: compositeUrl,
          address: inspection?.address,
          action
        })
      });

      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to inspect this Composite.");
      setInspection(payload as Inspection);
    } catch (reason) {
      setError(readableError(reason));
    } finally {
      setLoading(false);
      setSimulating(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void callInspector("inspect");
  }

  const markedAssets = inspection?.assets.filter((asset) => asset.rewardEnabled) ?? [];
  const passedLegs = inspection?.simulation?.legs.filter((leg) => leg.status === "passed").length ?? 0;
  const failedLegs = inspection?.simulation?.legs.filter((leg) => leg.status === "failed").length ?? 0;

  return (
    <main>
      <nav className="nav shell">
        <a className="brand" href="#top" aria-label="HarvestMate home">
          <span className="brand-mark">H</span>
          <span>HarvestMate</span>
        </a>
        <div className="nav-links">
          <a href="#inspector">Inspector</a>
          <a href="#how-it-works">How it works</a>
          <a href="https://montralaunch.com/docs/composites" target="_blank" rel="noreferrer">Montra docs ↗</a>
        </div>
        <div className="nav-actions">
          <span className="network-pill"><i /> Elysium · 99901</span>
        </div>
      </nav>

      <section className="hero shell" id="top">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> MONTRA COMPOSITE TOOLKIT</span>
          <h1>Rewards inside.<br /><em>Clarity outside.</em></h1>
          <p>See which assets in a Composite are marked for reward collection. Test the harvest path before anyone signs a transaction.</p>
          <form className="inspect-form" onSubmit={handleSubmit} id="inspector">
            <label htmlFor="composite-link">PASTE A MONTRA COMPOSITE LINK OR ADDRESS</label>
            <div className="inspect-input-wrap">
              <input
                id="composite-link"
                value={compositeUrl}
                onChange={(event) => setCompositeUrl(event.target.value)}
                placeholder="https://composites.montramarkets.xyz/c/0x..."
                spellCheck={false}
                autoComplete="off"
              />
              <button className="primary-button" type="submit" disabled={loading || !compositeUrl.trim()}>
                {loading ? <><span className="spinner" /> Inspecting</> : <>Inspect Composite <span>→</span></>}
              </button>
            </div>
            <div className="form-foot">
              <button className="text-button" type="button" onClick={() => setCompositeUrl(BEDROCK_URL)}>Use Bedrock demo ↗</button>
              <span>Read-only inspection · No wallet required</span>
            </div>
          </form>
          {error ? <div className="error-message" role="alert"><b>Inspection failed</b><span>{error}</span></div> : null}
          <div className="trust-row"><span>Built for</span><strong>MONTRA</strong><b>×</b><strong>ELYSIUM</strong><span className="trust-note">Mainnet data, not mock balances</span></div>
        </div>

        <div className="hero-stage" aria-label="HarvestMate preview">
          <div className="sun-disc" />
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <article className="inspector-preview">
            <div className="preview-topline"><span>COMPOSITE INSPECTOR</span><span className="preview-live"><i /> LIVE</span></div>
            <div className="preview-title"><div className="preview-token-mark">B</div><div><b>Bedrock</b><small>BEDROCK · ELYSIUM</small></div><span className="preview-verified">↗</span></div>
            <div className="preview-stats">
              <div><small>ASSETS</small><strong>03</strong></div>
              <div><small>CLAIM LEGS</small><strong>01</strong></div>
              <div><small>MODE</small><strong>READ</strong></div>
            </div>
            <div className="preview-divider" />
            <div className="preview-row"><span className="preview-dot active" /><div><b>Reward leg marked</b><small>MONTRA · KNTQ rewards</small></div><span className="row-check">✓</span></div>
            <div className="preview-row"><span className="preview-dot" /><div><b>Preflight ready</b><small>Simulate without a wallet</small></div><span className="row-arrow">→</span></div>
            <div className="preview-bottom"><span>BEDROCK EXAMPLE</span><span>99901</span></div>
          </article>
          <span className="float-chip chip-one">No approvals needed ✓</span>
          <span className="float-chip chip-two">Onchain state only</span>
        </div>
      </section>

      <section className="proof-band">
        <div className="shell proof-band-inner">
          <div><span className="eyebrow">THE POINT</span><h2>Know what can be collected<br />before you press anything.</h2></div>
          <p>HarvestMate reads the Composite itself, maps its reward flags to the underlying assets, and runs a call simulation. It never broadcasts a transaction in this demo.</p>
        </div>
      </section>

      <section className="results-section shell" aria-live="polite">
        <div className="section-heading">
          <span className="eyebrow">LIVE COMPOSITE INSPECTION</span>
          <h2>{inspection ? "Here is what the contract holds." : "Your inspection will appear here."}</h2>
          <p>{inspection ? "These values were read from Elysium. Reward flags come from the Composite's onchain claim mask." : "Start with the Bedrock example or paste any Composite address from Montra."}</p>
        </div>

        {inspection ? (
          <div className="results-wrap">
            <div className="results-header">
              <div className="results-identity">
                <div className="token-avatar">{inspection.symbol.slice(0, 1).toUpperCase()}</div>
                <div><h3>{inspection.name}</h3><span>{inspection.symbol} <small>·</small> {shortAddress(inspection.address)}</span></div>
              </div>
              <div className="result-actions">
                <a className="secondary-button" href={"https://composites.montramarkets.xyz/c/" + inspection.address} target="_blank" rel="noreferrer">Open on Montra ↗</a>
                <a className="secondary-button" href={"https://elysiumexplore.com/address/" + inspection.address} target="_blank" rel="noreferrer">Explorer ↗</a>
              </div>
            </div>

            <div className="metric-grid">
              <div className="metric"><small>UNDERLYING ASSETS</small><strong>{inspection.assets.length.toString().padStart(2, "0")}</strong><span>Fixed Composite recipe</span></div>
              <div className="metric"><small>REWARD-ENABLED LEGS</small><strong>{inspection.rewardLegCount.toString().padStart(2, "0")}</strong><span>Read from claimMask</span></div>
              <div className="metric"><small>TOTAL SHARE SUPPLY</small><strong>{Number(inspection.totalSupplyFormatted).toLocaleString("en-US", { maximumFractionDigits: 3 })}</strong><span>{inspection.symbol} shares</span></div>
              <div className="metric"><small>INSPECTED</small><strong className="metric-live">LIVE <i /></strong><span>{new Date(inspection.inspectedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} local time</span></div>
            </div>

            <div className="assets-panel">
              <div className="panel-heading"><div><span className="eyebrow">THE RECIPE</span><h3>Underlying assets</h3></div><span className="panel-count">{inspection.assets.length} ASSETS</span></div>
              <div className="asset-table">
                <div className="asset-table-head"><span>ASSET</span><span>HELD BY COMPOSITE</span><span>REWARD FLAG</span></div>
                {inspection.assets.map((asset) => (
                  <div className="asset-row" key={asset.address}>
                    <div className="asset-name"><span className="asset-index">{String(asset.index + 1).padStart(2, "0")}</span><div><b>{asset.symbol || "Unknown token"}</b><small>{shortAddress(asset.address)}</small></div></div>
                    <div className="asset-balance">{asset.balanceFormatted ?? "Balance unavailable"}<small>{asset.balanceRaw ? "Onchain token balance" : "Could not read balance"}</small></div>
                    <div>{asset.rewardEnabled ? <span className="status-tag enabled"><i /> Collects rewards</span> : <span className="status-tag disabled">Not marked</span>}</div>
                  </div>
                ))}
              </div>
              <p className="asset-note">Balances show what the Composite currently holds. They are not a pending-rewards estimate.</p>
            </div>

            <div className="preflight-panel">
              <div className="preflight-copy">
                <span className="eyebrow">READ-ONLY DRY RUN</span>
                <h3>Check the harvest path.</h3>
                <p>Simulate the marked reward legs against the current chain state. This is an <b>eth_call</b>, not a transaction. No wallet, approval or gas payment is involved.</p>
                <button className="primary-button" type="button" onClick={() => void callInspector("simulate")} disabled={simulating || inspection.rewardLegCount === 0}>
                  {simulating ? <><span className="spinner" /> Running check</> : <>Simulate harvest <span>→</span></>}
                </button>
                {inspection.rewardLegCount === 0 ? <small className="button-note">This Composite has no reward-enabled assets in its claim mask.</small> : <small className="button-note">The simulation does not collect or move rewards.</small>}
              </div>
              <div className="preflight-result">
                {!inspection.simulation ? (
                  <div className="preflight-empty"><span className="preflight-icon">↗</span><b>Waiting for preflight</b><small>Run the read-only check to inspect the claim path.</small></div>
                ) : (
                  <>
                    <div className={"simulation-status " + inspection.simulation.aggregate.status}>
                      <span>{inspection.simulation.aggregate.status === "passed" ? "✓" : inspection.simulation.aggregate.status === "failed" ? "!" : "–"}</span>
                      <div><b>{inspection.simulation.aggregate.status === "passed" ? "Full harvest call simulated" : inspection.simulation.aggregate.status === "failed" ? "Full harvest call reverted" : "Simulation skipped"}</b><small>{inspection.simulation.note}</small></div>
                    </div>
                    <div className="leg-results">
                      {inspection.simulation.legs.map((leg) => {
                        const asset = inspection.assets.find((item) => item.index === leg.index);
                        return <div className="leg-result" key={leg.index}><span>{asset?.symbol || shortAddress(leg.assetAddress)}</span><b className={leg.status}>{leg.status === "passed" ? "Preflight passed" : "Preflight reverted"}</b>{leg.reason ? <small title={leg.reason}>{leg.reason}</small> : null}</div>;
                      })}
                    </div>
                    <div className="simulation-foot">Simulated {new Date(inspection.simulation.simulatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. No transaction was sent.</div>
                    {failedLegs > 0 && passedLegs > 0 ? <div className="partial-note">Some individual calls passed while others reverted. This is diagnostic only. No harvest was executed.</div> : null}
                  </>
                )}
              </div>
            </div>

            <div className="safety-strip"><span className="safety-check">✓</span><div><b>Nothing has been signed or sent.</b><small>HarvestMate's demo mode is strictly read-only. A successful simulation is not proof that rewards are currently owed, and it does not guarantee a later transaction will succeed.</small></div><span className="read-only-pill">READ ONLY</span></div>
            <div className="contract-line"><span>CONTRACT</span><code>{inspection.address}</code><button onClick={() => navigator.clipboard.writeText(inspection.address)} type="button">Copy address</button></div>
          </div>
        ) : (
          <div className="empty-results"><div className="empty-orbit">H</div><b>Nothing inspected yet.</b><span>The Composite details and reward diagnostics will show up here.</span></div>
        )}
      </section>

      <section className="how-section" id="how-it-works">
        <div className="shell">
          <div className="section-heading"><span className="eyebrow">HOW HARVESTMATE WORKS</span><h2>One link. Three clear steps.</h2><p>Designed around the way Montra Composites actually work.</p></div>
          <div className="steps-grid">
            <article><span className="step-number">01</span><h3>Paste a Composite</h3><p>Use a Montra Composite page link or its contract address. HarvestMate extracts the address and reads the contract on Elysium.</p></article>
            <article><span className="step-number">02</span><h3>Map the reward legs</h3><p>Read the Composite's assets and claim mask. Each mask bit is paired with the asset at the same index.</p></article>
            <article><span className="step-number">03</span><h3>Run a preflight</h3><p>Use read-only simulations to see whether the full harvest call and individual marked legs currently revert.</p></article>
          </div>
          <div className="truth-strip"><b>What this version does not claim:</b><span>It does not estimate unclaimed reward amounts, run a background keeper, or submit transactions. Those require additional verified contract interfaces and an explicitly enabled execution flow.</span></div>
        </div>
      </section>

      <footer className="footer shell">
        <a className="brand" href="#top"><span className="brand-mark">H</span><span>HarvestMate</span></a>
        <div className="footer-links"><a href="#inspector">Inspector</a><a href="#how-it-works">How it works</a><a href="https://montralaunch.com/docs/composites" target="_blank" rel="noreferrer">Montra docs ↗</a><a href="https://github.com/fawazfff/HarvestMate" target="_blank" rel="noreferrer">GitHub ↗</a></div>
        <p>Built for Montra Holidays Builders · Elysium</p>
      </footer>
    </main>
  );
}