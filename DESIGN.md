# The Arena — Live Broadcast, Program 74

Concept: The Gamemaker's split-screen broadcast console. Left pane: the live arena feed (full-bleed, always visible). Right pane: the scrolling transmission timeline — every event, hazard, sponsor line, and tribute status as a live ticker. The entire page is a single screen that never scrolls; time advances the content.
Audience + goal: Someone who opens the page to *watch*. The simulation starts immediately on load (or with one key press), and the right pane becomes a living broadcast log they can't look away from.
Real vs sample content: Fictional demo (Hunger Games). Tribute names, weapons, sponsors, districts from the project database. Broadcast chrome (program number, viewer count, timecode, terminal labels) is invented sample content.

Art direction: **Swiss Grid** broadcast variant | palette: paper `#fafafa`, surface `#f0f0f0`, ink `#111111`, muted `#777777`, signal blue `#0047ff`, alert red `#e60012`, confirm green `#007a33` | type: **Archivo** (giant numerals, headlines, tabular figures), **IBM Plex Mono** (all labels, timeline, readouts, data) | Swiss rules: flush-left, modular 12-col grid, hairlines only, generous whitespace, no rounded corners, no shadows, no gradients. The grid is the layout.
Night edition: at nightfall the entire console inverts — `#111111` paper, `#fafafa` ink, signal blue stays `#0047ff`.

Layout idea: **Split-screen, zero scroll.**
- Left pane (60%): full-bleed arena map, 16:9, corner registration marks, live tally, phase pill, program clock overlay.
- Right pane (40%): fixed-height broadcast timeline. Top rail: game state, clock, hazard keys (three icon buttons). Middle: infinite scrolling event feed (newest at top, auto-advances). Bottom rail: sponsor line (docks inline, never overlays map), tribute counter, viewer count.
- Desktop: 60/40 split, both panes full viewport height.
- Tablet (<1024px): stacked — map top (16:9, max-h 50vh), timeline bottom (scrollable).
- Mobile (<640px): same stack, map 16:9, timeline fills rest.

Signature interaction: **Time-based broadcast.** The timeline is a live ticker — new events push in from top with a single-frame "ink-in" flash, hazard triggers flash the entire right pane border in alert red for 120ms, nightfall inverts the whole console in a 400ms cross-fade. The program clock ticks in real time (Archivo tabular numerals). `prefers-reduced-motion` reduces flashes to color-only and disables the cross-fade.

Sections: 1 top bar (authority, live badge, timecode, credits) · 2 left pane: arena plate (map + overlay clock + phase) · 3 right pane top: directive strip (state, clock, three hazard keys) · 4 right pane middle: transmission timeline (live feed) · 5 right pane bottom: sponsor dock + footer stats.

Content inventory: "PANEM BROADCAST AUTHORITY" / "PROGRAM 74" / "LIVE" / "24 TRIBUTES · 10:00 AIRTIME" / Hazards: FIREBALL WAVE / TRACKER JACKERS / BLACKOUT / "NO SECOND TAKES" / "ALL ARENA EVENTS ARE FINAL" / "4,207,113,882 VIEWERS".

Assets: `assets/Map.svg`, `FireBall.svg`, `Wasps.svg`; all chrome drawn in CSS (hairlines, registration marks, broadcast tally, timeline rails).

Done when: (1) split-screen at 1440×900 with map fully visible and timeline full-height, no scroll on page, (2) timeline auto-advances, newest event always visible at top, (3) hazard flash + night invert work as described, (4) sponsor line opens inline in right pane (never covers map), (5) 24 tribute cards render in timeline footer area on desktop, stacked on mobile, (6) zero console errors, no horizontal overflow at 390/768/1024/1440, (7) `prefers-reduced-motion` honored.