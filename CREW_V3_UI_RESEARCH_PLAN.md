# CREW v3 UI Research & Implementation Plan

**Date:** 2026-12-14  
**Research Sources:** Nike (EG), Apple, Stripe, Current CREW Production  
**Core Constraint:** Keep the Black Hole / Voyage as the sacred center — everything else evolves around it.

---

## Executive Summary

The black hole is CREW's unique differentiator — no other brand owns "gravity as a metaphor." The v3 plan sharpens everything around it to Awwwards/FWA level while preserving the Voyage scroll flight.

**Current State:** Strong concept (Event Horizon), solid technical foundation, but gaps in mobile perf, Arabic/RTL, owner content, cart/checkout UX, and admin console.

**Target State:** Lighthouse 95+ mobile, full Arabic RTL, publishable owner content, tear-off receipts, live courier tracking, command-palette admin — all orbiting the black hole.

---

## Research Insights from Top Sites

| Site | Key Patterns to Adopt |
|------|----------------------|
| **Nike EG** | Localized hero, bold product imagery, clear "Shop/Find Store" CTAs, mega-menu nav, Egypt-specific content |
| **Apple** | Extreme minimalism, product-first hero, SF Pro typography system, subtle scroll animations, "Learn More / Buy" dual CTA |
| **Stripe** | Social proof (logos, $1.9T stats), interactive components, developer-friendly but beautiful, trust signals everywhere |
| **CREW (Current)** | Black hole = unique IP, Voyage scroll flight = signature motion, Event Horizon design language (Space/Paper/Disk) |

**Gap Analysis:** CREW has the strongest *concept* but needs execution polish to match the *craft* of Nike/Apple/Stripe.

---

## v3 Implementation Plan (8 Weeks)

### Week 1: Mobile Performance & Accessibility (P0)
**Goal:** Lighthouse 95+ mobile, TBT < 200ms, LCP < 2.5s

| Task | Details | Files |
|------|---------|-------|
| Font preloading | Preload Nutmeg Headline ExtraBold + Nutmeg Book; `font-display: swap` | `index.html` |
| Image optimization | Audit all `public/images/` — WebP/AVIF at 480/800/1200w; `srcset` + `sizes` where missing; eager first 3 orbit cards | `scripts/`, `src/crew/pages/` |
| JS chunk audit | Verify `Voyage` (48 KB gz) only loads on Home; `Three.js` isolated; `LocationMap` (150 KB) only on Contact | `vite.config.ts`, `src/crew/pages/` |
| Reduce main-thread work | Move `IntersectionObserver` to `requestIdleCallback`; debounce resize; `content-visibility: auto` on below-fold chapters | `src/crew/lib/reveal.ts`, `src/crew/pages/Home.tsx` |
| Service Worker | Workbox SW: cache `index.html`, fonts, critical CSS, orbit images; `stale-while-revalidate` for API GETs; offline badge in header | `vite.config.ts` (PWA), `src/crew/shell/CrewLayout.tsx` |
| A11y audit | Full keyboard path; focus visible (disk ring); ARIA labels; skip link; reduced-motion everywhere | `src/crew/shell/`, `src/crew/pages/` |
| Color contrast | Verify 4.5:1 everywhere; `--star-dim` on `--space-2` is 8.4:1 — bump or lighten | `src/crew/crew.css` |

### Week 2: Arabic / RTL for Egypt (P1)
**Goal:** First-class Arabic experience, not a translation layer

| Task | Details |
|------|---------|
| RTL layout | `[dir="rtl"]` on `<html>` via locale context; logical CSS properties (`margin-inline-start`, `inset-inline-end`) — verify crew.css |
| Arabic typography | Noto Sans Arabic WOFF2 preload; `--text-ar: "Noto Sans Arabic", var(--text)`; display scale keeps Latin Nutmeg for brand |
| Number formatting | `Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' })` → `١٬٠٠٠ ج.م.` |
| Date formatting | `Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })` |
| Mirrored icons | `[dir="rtl"] .icon { transform: scaleX(-1) }` for chevrons, arrows, cart, menu |
| Form direction | Labels above inputs (done); placeholder/error RTL; search `dir="auto"` |
| Font fallback | `--text: "Nutmeg", "Noto Sans Arabic", system-ui, ...` |

### Week 3: Owner Content Unlock (P1)
**Goal:** Real copy replaces nulls — site becomes publishable

| Content | Source | UI Location |
|---------|--------|-------------|
| Story / Making / Belief | `ABOUT_OWNER_CONTENT` | About page chapters 1-3 |
| Fabric / Care / Measurements | `FACTS` | Product accordion + Size Guide dialog |
| Returns window | `FACTS.returns` | Product page + Checkout + Order page |
| Contact email/phone | `FACTS.contact` | Footer, Contact, Order confirmation |
| Delivery fees | Confirm 7/16/free≥100 EGP | Checkout totals + FAQ |

**Pattern:** Null-safe `<EmptyState>` with "Coming soon" — never invent.

### Week 4: Cart Motion & Tear-Off Receipt (P1)
**Goal:** Details nobody asked for — Awwwards checklist

| Feature | Spec |
|---------|------|
| **Cart orbit-in** | Added piece: photo flies from ProductCard → cart icon (460ms ease-in-out), count bumps (320ms), "Rest of drop" updates |
| **Fall-out with Undo** | Remove: piece falls toward black hole (scale→0, rotate), toast "Removed — Undo" (5s), Undo = flies back |
| **Tear-off receipt** | Order page: "Save receipt" → PNG via `html2canvas` (artwork + order #); "Share to Instagram Stories" via Web Share API |
| **QuickBuy polish** | Mobile: swatches horizontal scroll, size pills 44px tap target, color crossfade |

### Week 5: Order Page + Live Courier (P1)
**Goal:** Post-purchase experience matches pre-purchase magic

| Feature | Spec |
|---------|------|
| **Bosta timeline** | `Confirmed → Picked up → In transit → Out for delivery → Delivered` with timestamps |
| **Map pin** | Last scan location on interactive map (Leaflet/MapLibre) |
| **Help CTA** | "Help with this order" → pre-fills order # in contact form / opens WhatsApp |
| **Reorder button** | One-click reorder from past order (if in stock) |

### Week 6: Worlds & Immersion (P2)
**Goal:** Each piece's world feels alive

| Feature | Spec |
|---------|------|
| **Generated "inside" art** | Per piece: AI prompt for print's world "from within" (Gemini/Flux); backdrop for `World.tsx`; labeled "AI-generated world art" |
| **Ambient sound** | 30s loop per piece (Web Audio API); off by default; toggle in World view; respects `prefers-reduced-motion` |
| **Gyroscope parallax** | `deviceorientation` shifts black hole camera ±2°; disabled if reduced-motion |
| **OG images per piece** | `scripts/og-image.mjs` → 1200×630 PNG: artwork + title + price + black hole silhouette |
| **Case study page** | `/case-study/black-hole` — interactive: shader code, Kepler physics, lensing math, performance tricks |

### Week 7: Admin Console v3 (P2)
**Goal:** Owner console as crafted as storefront

| Feature | Spec |
|---------|------|
| **Command palette** | `⌘K` → "Jump to order #", "Restock Mind 03", "Draft drop email", "View today's numbers" — uses AI advisor tools |
| **Realtime updates** | SSE from Railway → orders, stock, analytics update without refresh |
| **Export CSV** | Every list view: "Export" → CSV with current filters |
| **Bulk actions** | Orders: multi-select → "Mark shipped", "Print labels"; Products: "Restock +10", "Toggle sold out" |
| **AI advisor panel** | Right drawer: "Ask about today" → streams; "Propose restock" → draft adjustment row |

### Week 8: Reliability & Polish (P2)
**Goal:** "Never offline" + error visibility

| Task | Spec |
|------|------|
| **Sentry** | Free tier (5k errors/mo); frontend + backend; release tracking via GitHub SHA |
| **Status page** | `status.crew.eg` via Better Stack (free); components: Storefront, API, DB, Redis, Bosta, Email |
| **Weekly DB backup** | GitHub Action → `pg_dump` → Cloudflare R2 (10 GB free); 12-week retention; monthly test restore |
| **Static backup shop** | Prerendered `/shop`, `/shop/:slug` exist; banner "API offline — order via WhatsApp" on `crewww:api-error` |
| **Auto rollback** | Railway health check fails → `wrangler rollback` + `railway rollback` via GitHub Action |

---

## Technical Architecture Decisions

### CSS Architecture (Keep)
- `@layer` cascade in `crew.css` — single source of truth
- Page stylesheets in `src/crew/styles/<page>.css` — code-split with lazy routes
- Logical properties for RTL — already partially there, complete them

### State Management (Keep)
- Zustand for UI/cart/auth — lightweight, no provider hell
- TanStack Query for server state — staleTime, cache, deduping

### Build & Deploy (Keep)
- Vite 8 + Cloudflare Workers + Railway
- Prerender 14 routes → static HTML + hydration
- Worker proxies `/api/*` same-origin (cookies work)

### New Dependencies (Minimal)
| Package | Purpose | Size |
|---------|---------|------|
| `vite-plugin-pwa` + `workbox` | Service Worker | ~5 KB gz |
| `html2canvas` | Tear-off receipt PNG | ~12 KB gz |
| `maplibre-gl` | Courier map (Contact + Order) | ~40 KB gz |
| `@sentry/browser` + `@sentry/node` | Error tracking | ~15 KB gz |

---

## File Index — What to Touch

### Core Pages
- `src/crew/pages/Home.tsx` — defer Orbit, `content-visibility: auto`
- `src/crew/pages/Shop.tsx` — first-load defer, orbit-in trigger
- `src/crew/pages/Product.tsx` — SizeGuide dialog, fabric/care accordions, OG meta
- `src/crew/pages/Content.tsx` — About chapters, Contact form, FAQ
- `src/crew/pages/Commerce.tsx` — cart orbit-in, tear-off receipt, courier timeline
- `src/crew/pages/Account.tsx` — order page courier timeline, reorder button

### Shell
- `src/crew/shell/Header.tsx` — language switcher, offline badge
- `src/crew/shell/Footer.tsx` — Arabic contact, language switcher
- `src/crew/shell/CartDrawer.tsx` — orbit-in animation, undo toast
- `src/crew/shell/CrewLayout.tsx` — SW registration, Sentry init
- `src/crew/shell/ErrorBoundary.tsx` — Sentry capture

### Styles
- `src/crew/crew.css` — Arabic font, logical properties, RTL overrides
- `src/crew/styles/*.css` — audit for logical properties

### Config & Scripts
- `vite.config.ts` — PWA plugin, chunk analysis
- `index.html` — font preloads, SW registration, `lang` attribute
- `scripts/prerender.mjs` — OG image generation hook
- `scripts/og-image.mjs` — NEW: generates piece OG images
- `scripts/sw.ts` — NEW: Workbox SW config

### Data & Lib
- `src/crew/data/about.ts` — type stays, content from owner
- `src/crew/lib/facts.ts` — measurements array, Arabic number formatting
- `src/crew/lib/money.ts` — `ar-EG` locale support
- `src/crew/lib/deviceTier.ts` — gyroscope detection
- `src/crew/lib/reveal.ts` — `content-visibility` support

### Admin
- `src/crew/admin/AdminConsole.tsx` — command palette, SSE, bulk actions
- `src/crew/admin/views/*.tsx` — export CSV, bulk actions
- `src/crew/admin/parts/AiAdvisor.tsx` — tool calling, streaming

### New Files
- `src/crew/ui/CommandPalette.tsx` — `⌘K` palette
- `src/crew/ui/SizeGuide.tsx` — Dialog + measurement table
- `src/crew/ui/TearOffReceipt.tsx` — `html2canvas` receipt generator
- `src/crew/horizon/WorldArt.tsx` — generated art display
- `src/crew/horizon/AmbientSound.tsx` — Web Audio per world
- `src/crew/horizon/GyroParallax.tsx` — deviceorientation
- `src/crew/horizon/CaseStudy.tsx` — case study components
- `src/crew/pages/CaseStudy.tsx` — `/case-study/black-hole` route

---

## Performance Budgets (v3 Targets)

| Metric | Current | v3 Target |
|--------|---------|-----------|
| Mobile LCP | ~5.4s | **< 2.5s** |
| Mobile TBT | >500ms | **< 200ms** |
| Mobile CLS | <0.1 | **< 0.05** |
| Entry JS (gz) | 91 KB | **< 100 KB** |
| Voyage chunk (gz) | 17 KB | **< 20 KB** |
| Per-page CSS (gz) | 3-15 KB | **< 20 KB** |
| Lighthouse Mobile | ~70 | **95+** |
| Lighthouse Desktop | ~90 | **98+** |

---

## Arabic/RTL Checklist

- [ ] `lang="ar"` / `dir="rtl"` on `<html>` via locale context
- [ ] Arabic font (Noto Sans Arabic WOFF2) preloaded
- [ ] All `margin-left/right` → `margin-inline-start/end`
- [ ] All `padding-left/right` → `padding-inline-start/end`
- [ ] All `left/right` positioning → `inset-inline-start/end`
- [ ] Transform animations flip: `[dir="rtl"] .slide-in { transform: translateX(-100%) }`
- [ ] Icon components: `[dir="rtl"] .icon { transform: scaleX(-1) }`
- [ ] Number formatting: `Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' })`
- [ ] Date formatting: `Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' })`
- [ ] Form labels above inputs (done), placeholders RTL
- [ ] Error messages RTL
- [ ] Pagination: `01 / 05` → `٠٥ / ٠١` (Arabic-Indic digits)
- [ ] Search input: `dir="auto"` for mixed content

---

## Accessibility Checklist (WCAG 2.1 AA)

- [ ] 44×44px tap targets (invisible `::after` grow)
- [ ] Focus visible: `outline: 3px solid var(--disk); outline-offset: 3px`
- [ ] Skip link: first focusable, visible on focus
- [ ] ARIA labels: all icon-only buttons
- [ ] Live regions: cart count, toast, form errors (`aria-live="polite"`)
- [ ] Dialogs: `role="dialog"`, `aria-modal="true"`, focus trap, Esc closes
- [ ] Reduced motion: all animations respect `prefers-reduced-motion`
- [ ] Color contrast: 4.5:1 text, 3:1 UI components
- [ ] Keyboard: every mouse action has keyboard equivalent
- [ ] Form errors: `aria-invalid="true"`, `aria-describedby` error message
- [ ] Images: meaningful `alt`, decorative `alt=""` or `role="presentation"`
- [ ] Headings: hierarchical (h1→h2→h3), no skipped levels
- [ ] Language: `lang="en"` / `lang="ar"` on `<html>`, `lang` on mixed content

---

## Risk Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Arabic breaks layout | High | Logical properties already used; snapshot tests |
| Mobile perf regresses | High | Lighthouse CI on every PR; budgets enforced |
| Owner content delayed | Medium | Null-safe "Coming soon" patterns; ship without |
| Generated art quality | Low | Label as AI; fallback to existing artwork; flag-gated |
| Sound auto-play blocked | Low | Off by default; user gesture required |
| SW caches stale API | Medium | `stale-while-revalidate: 60` for GET only |
| Bosta webhook fails | Low | Idempotent (event ID stored); Discord alert |

---

## Success Criteria (Definition of Done)

1. **Lighthouse Mobile ≥ 95** on all 4 prerendered routes (/, /shop, /about, /contact)
2. **Arabic RTL** works on every page — no horizontal scroll, no clipped text
3. **Owner content** renders on About, Product, Contact, Footer — no nulls visible
4. **Cart motion** — orbit-in, fall-out+Undo, tear-off receipt works
5. **Order page** shows live Bosta timeline with map pin
6. **Admin** has command palette, realtime updates, bulk actions
7. **Sentry** captures errors; status page shows green
8. **Static backup shop** shows WhatsApp CTA when API offline
9. **Automatic rollback** works on failed deploy
10. **Case study page** `/case-study/black-hole` loads and is interactive

---

## Out of Scope for v3 (Future)

- Online payments (Paymob/Fawry) — business decision first
- 3D garment viewer (WebGL) — needs reference assets
- Multi-currency — single market (Egypt) for now
- Wholesale/B2B portal — repeat rate must prove brand holds
- Native mobile app — PWA + Web Share covers sharing needs
- AI-generated on-model photos — label requirement, owner approval

---

*The black hole is the brand. v3 makes everything else worthy of its gravity.*