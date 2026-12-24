"use client";
import { FormEvent, useEffect, useState } from "react";

const BEDROCK = "0x78688be7f30a2c57614ea3ac62ad48bcc8c69806";
const MEME = "0x5a4e29bffc1475b61cde0034181edbfde1983ddd";
const SAMPLES = [{name:"Bedrock",symbol:"B",address:BEDROCK,assets:"MONTRA",tone:"blue"},{name:"Meme Mania",symbol:"M",address:MEME,assets:"EACCAT · BLOB",tone:"purple"}];

type Asset = {address:string;symbol:string|null;decimals:number|null;balanceRaw:string|null;balanceFormatted:string|null;rewardEnabled:boolean;index:number};
type Simulation = {aggregate:{status:"passed"|"failed"|"skipped";reason?:string};legs:Array<{index:number;assetAddress:string;status:"passed"|"failed";reason?:string}>;simulatedAt:string;note:string};
type Inspection = {address:string;network:string;chainId:number;name:string;symbol:string;decimals:number;totalSupply:string;totalSupplyFormatted:string;claimMask:string;rewardLegCount:number;assets:Asset[];inspectedAt:string;simulation?:Simulation;verification:string};
type Sample = typeof SAMPLES[number] & {data?:Inspection;error?:string};

const short = (v:string) => v ? v.slice(0,6)+"..."+v.slice(-4) : "";
async function readComposite(value:string, action:"inspect"|"simulate"="inspect", address?:string):Promise<Inspection>{
 const r=await fetch("/api/inspect",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({value,address,action})});
 const j=await r.json(); if(!r.ok) throw new Error(j.error||"Could not inspect this Composite."); return j as Inspection;
}
function Brand(){return <span className="brand-mark"><svg viewBox="0 0 36 36"><path d="M6 9h7v19H6zM15 5h7v23h-7zM24 11h7v17h-7z"/></svg></span>}

export default function Home(){
 const [welcome,setWelcome]=useState(true),[tab,setTab]=useState<"rewards"|"inspect">("rewards");
 const [samples,setSamples]=useState<Sample[]>(SAMPLES.map(s=>({...s}))),[checking,setChecking]=useState(false);
 const [value,setValue]=useState("https://composites.montramarkets.xyz/c/"+BEDROCK);
 const [data,setData]=useState<Inspection|null>(null),[loading,setLoading]=useState(false),[simulating,setSimulating]=useState(false),[error,setError]=useState("");
 useEffect(()=>{if(welcome||tab!=="rewards"||samples.some(s=>s.data||s.error))return;let alive=true;setChecking(true);
 Promise.all(SAMPLES.map(async s=>{try{return {...s,data:await readComposite(s.address)}}catch(e){return {...s,error:e instanceof Error?e.message:"Read failed"}}})).then(x=>{if(alive)setSamples(x)}).finally(()=>{if(alive)setChecking(false)});
 return()=>{alive=false};
 },[welcome,tab,samples]);
 async function inspect(input:string,action:"inspect"|"simulate"="inspect",address?:string){
  if(action==="inspect"){setLoading(true);setData(null);setValue(input)}else setSimulating(true);setError("");
  try{const result=await readComposite(input,action,address);setData(result);setTab("inspect")}
  catch(e){setError(e instanceof Error?e.message:"Inspection failed")}finally{setLoading(false);setSimulating(false)}
 }
 function submit(e:FormEvent){e.preventDefault();void inspect(value)}
 const rewardSamples=samples.filter(s=>(s.data?.rewardLegCount||0)>0);
 const passed=data?.simulation?.legs.filter(x=>x.status==="passed").length||0,failed=data?.simulation?.legs.filter(x=>x.status==="failed").length||0;
 if(welcome)return <main className="welcome">
  <nav className="nav shell"><a className="brand" href="#"><Brand/>harvestmate</a><a className="external" href="https://composites.montramarkets.xyz/" target="_blank" rel="noreferrer">Montra Composites ↗</a></nav>
  <section className="welcome-hero shell"><div className="welcome-copy"><span className="eyebrow"><i/> BUILT FOR MONTRA COMPOSITES</span><h1>See what your<br/><em>Composite can earn.</em></h1><p>Find Composites with reward-enabled tokens. Check their onchain settings and test the harvest path before any transaction is sent.</p><button className="primary" onClick={()=>setWelcome(false)}>Open HarvestMate <b>→</b></button><div className="welcome-points"><span><b>01</b> Find reward-enabled Composites</span><span><b>02</b> Inspect reward tokens</span><span><b>03</b> Test harvest safely</span></div></div>
  <div className="hero-art"><div className="orbit o1"/><div className="orbit o2"/><article className="preview"><div className="preview-top"><span>REWARD WATCHLIST</span><b>LIVE EXAMPLE</b></div><div className="preview-name"><span>B</span><div><strong>Bedrock</strong><small>COMPOSITE · ELYSIUM</small></div></div><div className="preview-token"><b>MONTRA</b><span>Reward enabled</span><i>ON</i></div><div className="preview-foot"><span>CLAIM MASK</span><b>0x01</b></div></article><span className="chip chip-a">Elysium · 99901</span><span className="chip chip-b">No wallet needed</span></div></section>
  <div className="welcome-foot"><div className="shell"><b>READ-ONLY BY DESIGN</b><span>No wallet connection, approvals, gas or transactions. Just clear information from the Composite contract.</span></div></div>
 </main>;
 return <main className="app">
  <nav className="nav shell app-nav"><a className="brand" href="#" onClick={e=>{e.preventDefault();setWelcome(true)}}><Brand/>harvestmate</a><div className="tabs"><button className={tab==="rewards"?"selected":""} onClick={()=>{setTab("rewards");setError("")}}>Rewards <small>{rewardSamples.length||2}</small></button><button className={tab==="inspect"?"selected":""} onClick={()=>{setTab("inspect");setError("")}}>Inspector</button></div><div className="nav-right"><span className="network"><i/> ELYSIUM · 99901</span><a className="external" href="https://composites.montramarkets.xyz/" target="_blank" rel="noreferrer">Montra ↗</a></div></nav>
  {tab==="rewards"?<section className="dashboard shell">
   <div className="dash-head"><div><span className="eyebrow"><i/> COMPOSITE DISCOVERY</span><h1>Rewards watchlist<span>.</span></h1><p>Composites with reward collection enabled in their onchain configuration.</p></div><a className="outline" href="https://composites.montramarkets.xyz/" target="_blank" rel="noreferrer">Explore all Composites ↗</a></div>
   <div className="list-meta"><div><b>{rewardSamples.length}</b> verified demo Composites</div><span>{checking?<><i className="spinner"/> Checking Elysium…</>:"ONCHAIN CHECK"}</span></div>
   {error&&<div className="error">{error}</div>}
   <div className="sample-list">{samples.map(s=>{const d=s.data;if(!d||d.rewardLegCount===0)return null;const legs=d.assets.filter(a=>a.rewardEnabled);return <article className="sample" key={s.address}><div className={"sample-icon "+s.tone}>{s.symbol}</div><div className="sample-info"><div className="sample-title"><h2>{d?.name||s.name}</h2><span className={d?"verified":s.error?"failed":"pending"}>{d?"● ONCHAIN VERIFIED":s.error?"CHECK FAILED":"CHECKING"}</span></div><p>{legs.length?legs.map(a=>a.symbol||short(a.address)).join(" · ")+" reward-enabled":s.assets+" reward-enabled"}</p><div className="address">{short(s.address)} <button onClick={()=>void navigator.clipboard.writeText(s.address)}>Copy address</button></div></div><div className="sample-actions"><b>{d?String(d.rewardLegCount).padStart(2,"0"):"—"}<small>REWARD LEGS</small></b><button disabled={!d} onClick={()=>{setValue("https://composites.montramarkets.xyz/c/"+s.address);setData(d||null);setTab("inspect")}}>Inspect →</button><a href={"https://composites.montramarkets.xyz/c/"+s.address} target="_blank" rel="noreferrer">View on Montra ↗</a></div></article>})}</div>
   <section className="next-checks"><div className="next-head"><b>MORE COMPOSITES TO CHECK</b><span>ADDRESS NEEDED TO VERIFY</span></div><div className="next-grid">{["L1","Megacap","Compute","Agent Reserve"].map(name=><article key={name}><div><b>{name}</b><small>Reward flags not checked yet</small></div><a href="https://composites.montramarkets.xyz/" target="_blank" rel="noreferrer">Find on Montra ↗</a></article>)}</div><p>These are additional examples from the Montra Explore catalogue you mentioned. Open one on Montra, then paste its contract link into Inspector. HarvestMate will check its reward flags before treating it as eligible.</p></section>
   {!checking&&samples.every(s=>s.error)?<div className="empty"><b>Could not read the demo contracts.</b><p>Try refreshing, or inspect a Composite manually.</p></div>:null}
   <div className="list-note"><b>About this list</b><p>These are verified demo examples, not a complete index of every Composite on Montra. Use Explore all Composites to browse the full catalogue. HarvestMate reads each sample directly from Elysium and lists it only when at least one reward flag is enabled.</p></div>
  </section>:<section className="inspector shell">
   <div className="inspect-heading"><span className="eyebrow"><i/> READ-ONLY CONTRACT INSPECTOR</span><h1>Inspect a Composite<span>.</span></h1><p>Paste a Montra Composite link or contract address to read its recipe and reward settings.</p></div>
   <form className="inspect-form" onSubmit={submit}><label htmlFor="composite">COMPOSITE LINK OR CONTRACT ADDRESS</label><div className="input-row"><input id="composite" value={value} onChange={e=>setValue(e.target.value)} spellCheck={false} placeholder="Paste a Composite link or 0x address"/><button className="primary" disabled={loading||!value.trim()}>{loading?"Inspecting…":"Inspect →"}</button></div><div className="form-foot"><button type="button" onClick={()=>setValue("https://composites.montramarkets.xyz/c/"+BEDROCK)}>Use Bedrock demo</button><span>Live Elysium reads · No wallet required</span></div></form>
   {error&&<div className="error"><b>Inspection failed</b><p>{error}</p></div>}
   {data?<div className="result"><div className="result-head"><div><span className="result-avatar">{data.symbol.slice(0,1)}</span><div><h2>{data.name}</h2><small>{data.symbol} · {short(data.address)}</small></div></div><a href={"https://composites.montramarkets.xyz/c/"+data.address} target="_blank" rel="noreferrer">Open on Montra ↗</a></div>
    <div className="metrics"><div><small>UNDERLYING ASSETS</small><b>{data.assets.length}</b></div><div><small>REWARD-ENABLED TOKENS</small><b>{data.rewardLegCount}</b></div><div><small>CLAIM MASK</small><b>{data.claimMask}</b></div></div>
    <div className="asset-panel"><div className="panel-head"><div><span className="eyebrow">THE RECIPE</span><h3>Tokens held by this Composite</h3></div><span>{data.assets.length} ASSETS</span></div>{data.assets.map(a=><div className="asset" key={a.address}><div><small>{String(a.index+1).padStart(2,"0")}</small><b>{a.symbol||short(a.address)}</b><code>{short(a.address)}</code></div><div><b>{a.balanceFormatted??"Unavailable"}</b><small>Token balance, not pending rewards</small></div><span className={a.rewardEnabled?"flag-on":"flag-off"}>{a.rewardEnabled?"REWARD ENABLED":"NOT ENABLED"}</span></div>)}<p>A reward-enabled flag means the Composite is configured to collect this token's holder rewards. It does not mean rewards are currently waiting to be collected.</p></div>
    <div className="preflight"><div><span className="eyebrow">READ-ONLY DRY RUN</span><h3>Test the harvest path.</h3><p>Simulate each enabled reward leg and the full harvest call. This is an eth_call, not a transaction.</p><button className="primary" disabled={simulating||data.rewardLegCount===0} onClick={()=>void inspect(value,"simulate",data.address)}>{simulating?"Checking…":"Simulate harvest →"}</button></div><div className="preflight-box">{data.simulation?<><b className={data.simulation.aggregate.status}>{data.simulation.aggregate.status==="passed"?"Full harvest simulation passed":data.simulation.aggregate.status==="failed"?"Full harvest simulation reverted":"Simulation skipped"}</b><p>{data.simulation.note}</p>{data.simulation.legs.map(l=><div className="leg" key={l.index}><span>{data.assets.find(a=>a.index===l.index)?.symbol||short(l.assetAddress)}</span><b className={l.status}>{l.status==="passed"?"Preflight passed":"Preflight reverted"}</b></div>)}{failed>0&&passed>0?<p>Some individual legs passed while others reverted. No harvest was executed.</p>:null}</>:<div className="waiting">Run the check to inspect whether the harvest call currently simulates.</div>}</div></div>
    <div className="safety"><b>✓ Nothing has been signed or sent.</b><span>A passing simulation is not proof that rewards are owed or that a future transaction will succeed.</span></div>
   </div>:<div className="empty"><b>No Composite inspected yet.</b><p>Paste a link above or select one from the Rewards watchlist.</p><button onClick={()=>setTab("rewards")}>Back to Rewards</button></div>}
  </section>}
  <footer className="footer shell"><a className="brand" href="#" onClick={e=>{e.preventDefault();setWelcome(true)}}><Brand/>harvestmate</a><div><a href="https://composites.montramarkets.xyz/" target="_blank" rel="noreferrer">Montra Composites ↗</a><a href="https://montralaunch.com/docs/composites" target="_blank" rel="noreferrer">Docs ↗</a><a href="https://github.com/fawazfff/HarvestMate" target="_blank" rel="noreferrer">GitHub ↗</a></div><small>Read-only tools for Montra Composites · Elysium</small></footer>
 </main>
}
