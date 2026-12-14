# CREW v3 UI Update Plan

**Date:** 2026-12-14  
**Scope:** UI/UX refresh while preserving the black hole core (Event Horizon direction)  
**Philosophy:** One unforgettable idea carried everywhere — the black hole stays, everything else sharpens.

---

## 1. What Stays Sacred (Do Not Touch)

| Element | Reason |
|---------|--------|
| **Black hole on Home** | The brand's centre of gravity |
| **Voyage scroll flight** | Signature motion, already refined |
| **Two materials (Space/Paper)** | Entire design system built on this |
| **One light (Disk yellow #fec652)** | Only action/focus/current position |
| **Nutmeg Headline + Nutmeg + Retroovy Vibes** | Typography is the voice |
| **Oval logo badge with star** | The mark |
| **Page lift curtain** | Transition language |
| **CSS @layer cascade** | Architecture is sound |
| **Prerender + hydration** | Performance foundation |
| **Worker proxy /api/*** | Same-origin cookies |

---

## 2. v3 Themes (Priority Order)

### Theme A: Mobile Performance & Accessibility (P0)
**Goal:** Lighthouse 95+ mobile, TBT < 200ms, LCP < 2.5s

| Task | Details |
|------|---------|
| **Font loading** | Preload Nutmeg Headline ExtraBold + Nutmeg Book; `font-display: swap` already set; add `link rel="preload" as="font" crossorigin` for both in `index.html` |
| **Image optimization** | Audit all `public/images/` — ensure WebP/AVIF at 480/800/1200w; add `srcset` + `sizes` where missing; lazy-load below fold; eager first 3 orbit cards |
| **JS chunk audit** | `Voyage` chunk is 48 KB gzipped — verify it only loads on Home; ensure `Three.js` stays isolated; check `LocationMap` (150 KB) only loads on Contact |
| **Reduce main-thread work** | Move `IntersectionObserver` scroll-reveal to `requestIdleCallback`; debounce resize handlers; use `content-visibility: auto` on chapters below fold |
| **Service Worker** | Add Workbox SW for offline: cache `index.html`, fonts, critical CSS, orbit images; `stale-while-revalidate` for API GETs; show "offline" badge in header |
| **A11y audit** | Full keyboard path: Home → Shop → Product → Cart → Checkout → Account; focus visible (disk ring); ARIA labels on all icon buttons; skip link works; reduced-motion respected everywhere |
| **Color contrast** | Verify all text on Space/Paper meets 4.5:1; `--star-dim` on `--space-2` is 8.4:1 — edge case, bump to `--star` or lighten `--space-2` |

### Theme B: Arabic / RTL for Egypt (P1)
**Goal:** First-class Arabic experience, not a translation layer

| Task | Details |
|------|---------|
| **RTL layout** | Add `[dir="rtl"]` on `<html>` when locale `ar`; logical CSS properties (`margin-inline-start`, `padding-inline-end`) already used in crew.css — verify; flip `transform: translateX` animations |
| **Arabic typography** | Add Arabic font (Noto Sans Arabic or Amiri) via WOFF2; `--text-ar: "Noto Sans Arabic", var(--text)`; display scale uses Latin Nutmeg for brand, Arabic for body |
| **Number formatting** | `Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' })` — shows `١٬٠٠٠ ج.م.`; update `src/crew/lib/money.ts` |
| **Date formatting** | `Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })` |
| **Mirrored icons** | Chevron, arrow, cart, menu icons flip via `[dir="rtl"] .icon { transform: scaleX(-1) }` |
| **Form direction** | Labels above inputs (already); placeholder text RTL; error messages RTL |
| **Font fallback chain** | `--text: "Nutmeg", "Noto Sans Arabic", system-ui, ...` |

### Theme C: Owner Content Unlock (P1)
**Goal:** Real copy replaces null placeholders — the site becomes publishable

| Content | Location | UI Change |
|--------|----------|-----------|
| **Story** | `src/crew/data/about.ts` → `ABOUT_OWNER_CONTENT.story` | About page chapter 1 |
| **Making** | `ABOUT_OWNER_CONTENT.making` | About page chapter 2 |
| **Belief** | `ABOUT_OWNER_CONTENT.belief` | About page chapter 3 |
| **Fabric** | `FACTS.fabric` | Product page accordion + Size guide |
| **Measurements** | `FACTS.measurements` | Size guide table (per size: chest/length/sleeve cm) |
| **Care** | `FACTS.care` | Product page accordion |
| **Returns window** | `FACTS.returns` | Product page + Checkout + Order page |
| **Contact email/phone** | `FACTS.contact` | Footer, Contact page, Order confirmation |
| **Delivery fees** | Confirm 7/16/free≥100 EGP | Checkout totals + FAQ |

**UI Pattern:** All nullable fields render as `<EmptyState>` with "Coming soon" until owner fills them — never invent.

### Theme D: Shopping Experience Polish (P1)
**Goal:** Details nobody asked for — the Awwwards checklist

| Feature | Spec |
|---------|------|
| **Cart orbit-in** | Added piece: photo flies from ProductCard position → cart icon (460ms ease-in-out), cart count bumps (320ms), then "Rest of drop" section updates |
| **Cart fall-out with Undo** | Remove line: piece falls toward black hole (scale→0, rotate), toast "Removed — Undo" (5s), if Undo: piece flies back to orbit position |
| **Tear-off receipt** | Order page: "Save receipt" button → generates PNG via `html2canvas` (receipt + order number + piece artwork); "Share to Instagram Stories" via Web Share API |
| **Order page live courier** | Bosta webhook already updates `courier_state`; add timeline: `Confirmed → Picked up → In transit → Out for delivery → Delivered` with timestamps; map pin for last scan |
| **Shop first-load fix** | Defer `Orbit` images until after `Horizon` paints; `content-visibility: auto` on chapters; move `useAllProducts` query to `staleTime: 5min`; target <100ms TTI |
| **Size guide in place** | Product page: "Size guide" button opens Dialog with measurement table (from `FACTS.measurements`); sticky header "Size guide — Mind 03" |
| **QuickBuy color/size** | Already works — verify on mobile: swatches scroll horizontally, size pills 44px tap target |

### Theme E: Worlds & Immersion (P2)
**Goal:** Each piece's world feels alive

| Feature | Spec |
|---------|-------|
| **Generated "inside" art** | Per piece: prompt the print's world "from within" (AI: Gemini/Flux); use as `World.tsx` backdrop behind black hole; label "AI-generated world art" |
| **Ambient sound per world** | 30s loop per piece (Web Audio API); off by default; toggle in World view; respect `prefers-reduced-motion` |
| **Gyroscope parallax** | On phones: `deviceorientation` event shifts black hole camera slightly (±2°); disabled if `prefers-reduced-motion` |
| **Open Graph per piece** | `scripts/og-image.mjs` — generates 1200×630 PNG: piece artwork + title + price + black hole silhouette; stored in `public/images/og/` |
| **Case study page** | `/case-study/black-hole` — interactive explanation: shader code, Kepler physics, lensing math, performance tricks; juries love this |

### Theme F: Admin Console v3 (P2)
**Goal:** Owner console feels as crafted as the storefront

| Improvement | Spec |
|-------------|------|
| **Dark/light toggle** | Admin uses same Space/Paper tokens; add `--oc-bg` (Space) / `--oc-panel` (Paper); toggle persists in localStorage |
| **Command palette** | `⌘K` opens: "Jump to order #", "Restock Mind 03", "Draft drop email", "View today's numbers" — uses AI advisor tools |
| **Realtime updates** | WebSocket from Railway (or SSE) → orders, stock, analytics update without refresh |
| **Export CSV** | Every list view: "Export" button → CSV download with current filters |
| **Bulk actions** | Orders: select multiple → "Mark shipped", "Print labels"; Products: select → "Restock +10", "Toggle sold out" |
| **AI advisor panel** | Right drawer: "Ask about today's numbers" → streams response; "Propose restock" → creates draft adjustment row |

### Theme G: DevOps & Reliability (P2)
**Goal:** "Never offline" + error visibility

| Task | Spec |
|------|------|
| **Sentry** | Free tier (5k errors/mo); capture frontend + backend; release tracking via GitHub SHA; alert on regression |
| **Status page** | `status.crew.eg` via Better Stack (free); components: Storefront, API, Database, Redis, Bosta, Email |
| **Weekly DB backup** | GitHub Action → `pg_dump` → Cloudflare R2 (10 GB free); 12-week retention; monthly test restore script |
| **Static backup shop** | Prerendered `/shop`, `/shop/:slug` already exist; add banner "API offline — order via WhatsApp" when `crewww:api-error` fires; CTA opens `wa.me/201XXXXXXXXX?text=Order%20...` |
| **Automatic rollback** | Railway health check fails → `wrangler rollback` + `railway rollback` via GitHub Action |

---

## 3. Implementation Sequence (Suggested 8-Week Sprint Plan)

| Week | Focus | Deliverables |
|------|-------|--------------|
| **1** | Mobile Perf + A11y | Font preload, image audit, SW, Lighthouse 95+ mobile |
| **2** | Arabic/RTL | `dir="rtl"`, Arabic font, number/date formatting, mirrored icons |
| **3** | Owner Content UI | About page chapters, Product accordions (fabric/care/size), Contact footer |
| **4** | Cart Motion + Receipt | Orbit-in, fall-out+Undo, tear-off PNG receipt, Web Share |
| **5** | Order Page + Courier | Bosta timeline, map pin, "Help with this order" CTA |
| **6** | Worlds + Case Study | Generated inside art, ambient sound, gyroscope, OG images, `/case-study` |
| **7** | Admin v3 | Command palette, realtime, bulk actions, AI panel |
| **8** | Reliability + Polish | Sentry, status page, backup shop, rollback, Sitemap.xml, robots.txt, final QA |

---

## 4. Files to Touch (Index)

### Core UI
- `src/crew/pages/Home.tsx` — defer Orbit, content-visibility
- `src/crew/pages/Shop.tsx` — first-load defer, orbit-in trigger
- `src/crew/pages/Product.tsx` — size guide dialog, fabric/care accordions, OG meta
- `src/crew/pages/Content.tsx` — About chapters, Contact form, FAQ
- `src/crew/pages/Commerce.tsx` — cart orbit-in, tear-off receipt, courier timeline
- `src/crew/pages/Account.tsx` — order page courier timeline, reorder button

### Shell
- `src/crew/shell/Header.tsx` — offline badge, language switcher
- `src/crew/shell/Footer.tsx` — Arabic contact, language switcher
- `src/crew/shell/CartDrawer.tsx` — orbit-in animation, undo toast
- `src/crew/shell/CrewLayout.tsx` — SW registration, Sentry init
- `src/crew/shell/ErrorBoundary.tsx` — Sentry capture

### Styles
- `src/crew/crew.css` — Arabic font, logical properties, RTL overrides
- `src/crew/styles/*.css` — audit for logical properties

### Config & Scripts
- `index.html` — font preloads, SW registration, `lang` attribute
- `vite.config.ts` — SW plugin (vite-plugin-pwa), chunk analysis
- `scripts/prerender.mjs` — OG image generation hook
- `scripts/og-image.mjs` — new: generates piece OG images
- `scripts/sw.ts` — new: Workbox SW

### Data & Lib
- `src/crew/data/about.ts` — type stays, content from owner
- `src/crew/lib/facts.ts` — measurements array type, Arabic number formatting
- `src/crew/lib/money.ts` — `ar-EG` locale support
- `src/crew/lib/deviceTier.ts` — gyroscope detection
- `src/crew/lib/reveal.ts` — `content-visibility` support

### Admin
- `src/crew/admin/AdminConsole.tsx` — command palette, WS/SSE, bulk actions
- `src/crew/admin/views/*.tsx` — export CSV, bulk actions
- `src/crew/admin/parts/AiAdvisor.tsx` — tool calling, streaming

### New Files
- `public/sw.js` — Workbox SW (generated)
- `public/images/og/` — piece OG images (generated)
- `src/crew/ui/CommandPalette.tsx` — new
- `src/crew/ui/SizeGuide.tsx` — new (Dialog + table)
- `src/crew/ui/TearOffReceipt.tsx` — new (html2canvas)
- `src/crew/horizon/WorldArt.tsx` — new (generated art display)
- `src/crew/horizon/AmbientSound.tsx` — new (Web Audio)
- `src/crew/horizon/GyroParallax.tsx` — new
- `src/crew/horizon/CaseStudy.tsx` — new page
- `src/crew/pages/CaseStudy.tsx` — new route

---

## 5. Performance Budgets (v3 Targets)

| Metric | Current | v3 Target |
|--------|---------|-----------|
| **Mobile LCP** | ~5.4s | < 2.5s |
| **Mobile TBT** | > 500ms | < 200ms |
| **Mobile CLS** | < 0.1 | < 0.05 |
| **Entry JS (gz)** | 91 KB | < 100 KB |
| **Voyage chunk (gz)** | 17 KB | < 20 KB |
| **Per-page CSS (gz)** | ~3-15 KB | < 20 KB |
| **Lighthouse Mobile** | ~70 | 95+ |
| **Lighthouse Desktop** | ~90 | 98+ |

---

## 6. Arabic/RTL Checklist

- [ ] `lang="ar"` / `dir="rtl"` on `<html>` via locale context
- [ ] Arabic font (Noto Sans Arabic WOFF2) preloaded
- [ ] All `margin-left/right` → `margin-inline-start/end`
- [ ] All `padding-left/right` → `padding-inline-start/end`
- [ ] All `left/right` positioning → `inset-inline-start/end`
- [ ] Transform animations flip: `[dir="rtl"] .slide-in { transform: translateX(-100%) }`
- [ ] Icon components: `[dir="rtl"] .icon { transform: scaleX(-1) }`
- [ ] Number formatting: `Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP' })`
- [ ] Date formatting: `Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' })`
- [ ] Form labels above inputs (already), placeholders RTL
- [ ] Error messages RTL
- [ ] Pagination: `01 / 05` → `٠٥ / ٠١` (Arabic-Indic digits)
- [ ] Search input: `dir="auto"` for mixed content

---

## 7. Accessibility Checklist (WCAG 2.1 AA)

- [ ] All interactive elements: 44×44px tap target (invisible `::after` grow)
- [ ] Focus visible: `outline: 3px solid var(--disk); outline-offset: 3px`
- [ ] Skip link: first focusable element, visible on focus
- [ ] ARIA labels: all icon-only buttons (`aria-label`)
- [ ] Live regions: cart count, toast, form errors (`aria-live="polite"`)
- [ ] Dialogs: `role="dialog"`, `aria-modal="true"`, focus trap, Esc closes
- [ ] Reduced motion: all animations respect `prefers-reduced-motion`
- [ ] Color contrast: 4.5:1 text, 3:1 UI components
- [ ] Keyboard: every mouse action has keyboard equivalent
- [ ] Form errors: `aria-invalid="true"`, `aria-describedby` error message
- [ ] Images: meaningful `alt`, decorative `alt=""` or `role="presentation"`
- [ ] Headings: hierarchical (h1 → h2 → h3), no skipped levels
- [ ] Language: `lang="en"` / `lang="ar"` on `<html>`, `lang` on mixed content

---

## 8. Risk Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Arabic breaks layout | High | Test every page in RTL; logical properties already used; snapshot tests |
| Mobile perf regresses | High | Lighthouse CI on every PR; budgets enforced in CI |
| Owner content delayed | Medium | Null-safe UI patterns; "Coming soon" states; ship without |
| Generated art quality | Low | Label as AI; fallback to existing artwork; ship behind flag |
| Sound auto-play blocked | Low | Off by default; user gesture required; `prefers-reduced-motion` off |
| SW caches stale API | Medium | `stale-while-revalidate: 60` for GET; no-cache for POST/mutations |
| Bosta webhook fails | Low | Idempotent (event ID stored); Discord alert on failure |

---

## 9. Success Criteria (Definition of Done)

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

## 10. Out of Scope for v3 (Future)

- Online payments (Paymob/Fawry) — business decision first
- 3D garment viewer (WebGL) — needs reference assets
- Multi-currency — single market (Egypt) for now
- Wholesale/B2B portal — repeat rate must prove brand holds
- Native mobile app — PWA + Web Share covers sharing needs
- AI-generated on-model photos — label requirement, owner approval

---

*This plan preserves the black hole core while sharpening every surface around it. The black hole is the brand; v3 makes everything else worthy of its gravity.*