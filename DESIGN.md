# HarvestMate design direction

Read this before touching any UI.

**The chosen design is the blue one** (landing/motion v4): navy `#101b35`,
blue `#2868e8`, light blue-grey ground, DM Sans/Mono, gradient headline,
tilted Bedrock preview card with orbits and chips, live counters, marquee,
navy footer band. Fawaz picked this design explicitly. Do not flatten it
into a generic ledger or swap the palette/type without him asking.

**What the site is:** every Montra Composite on Elysium, checked live.
Which tokens in each basket were marked to collect holder rewards (the
claim mask), what one share holds, whether a harvest would work, and a
wallet-approved harvest when the user is ready.

## Anti-slop guardrails that keep the design honest

The look is chosen; the slop rules apply to content and craft:

- **Real numbers only.** Counters come from the live catalogue. No invented
  stats, testimonials, logos or proof.
- **Real example.** The preview card shows Bedrock's actual tokens and
  reward switches, not a mockup of a product that does not exist.
- **Specific copy.** Say what the thing does in the product's own words:
  Composite, claim mask, harvest, stranded. No seamless, supercharge,
  unlock, elevate.
- **Everything works.** Every button and link does what it says. Check the
  render at desktop and phone widths before shipping UI changes.
- **Motion respects the user.** Entrance, float and marquee stay, and
  `prefers-reduced-motion` turns them down.
- **Colour means something.** Blue is action, green is reward-on, amber is
  a stranded-reward warning, red is an error.
