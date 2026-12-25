# HarvestMate design direction

Read this before touching any UI.

**What this is:** a ledger of reward switches. HarvestMate lists every Montra
Composite on Elysium and shows, from the chain itself, which tokens inside
each basket were marked to collect holder rewards, and whether collecting
works right now.

**Character:** quiet, exact, dry. A tool a person checks before signing a
transaction, not a SaaS landing page.

## Tokens

- Surface: `#f4f4f1` page, `#ffffff` panels, hairline borders `#ddddd6`.
- Ink: `#1b1e1a`. Secondary text `#5c6259`.
- One accent: harvest green `#2f6b3a`. It means exactly two things: the
  primary action, and "reward collection is on". Nothing else gets it.
- Signal amber `#8a6c32` only for stranded-reward warnings. Red only errors.
- Type: IBM Plex Sans (400/500/600) for text and headings, IBM Plex Mono
  for addresses, masks and numbers that come from the chain.
- Headings weight 550, hierarchy by size. Labels in sentence case.
- Radius 4px. Borders, not shadows. Spacing on a 4px grid.

## Banned (the AI defaults)

- Gradients anywhere, including gradient text. Glows, blurred blobs, orbits.
- Marquees, floating chips, shine sweeps, tilted preview cards.
- Uppercase mono eyebrow labels above every heading.
- Big-number stat treatments. Numbers go in sentences, with their source.
- Identical rounded cards for everything. Lists are rows with hairlines;
  a panel only where the content is one object.
- Letter tiles / icon squares as decoration. Emoji as icons.
- Motion on every section. One quiet moment: rows settling in. Motion
  answers an action (hover, press, loading), nothing loops for decoration.
- Hype copy: seamless, supercharge, unlock, elevate, "built for" badges.
  Say what the thing does, for whom, with the product's own words:
  Composite, claim mask, harvest, stranded.

## The one memorable element

The landing page shows a real Composite's ledger, not a mockup: Bedrock's
actual tokens with their reward switches on or off, read the same way the
inspector reads them. If a visual could belong to any other product, cut it.
