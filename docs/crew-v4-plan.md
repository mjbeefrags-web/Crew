# CREW v4: see the hoodie

31 December 2026. What seven big shops do that CREW doesn't, what we take from
them, and what gets built now.

## What was studied

Home, a listing and a product page on each, at 1440 px, plus phone screens
where they loaded. Read in a normal browser: Firecrawl isn't connected here.

| Site | Seen | Worth taking | Not for CREW |
|---|---|---|---|
| Off-White | Home, listings (no product page) | Real garments right under the first picture | Four category doors per screen: CREW has five pieces |
| Fear of God | Home, listing, product, phone | On a phone, colour, size and Add to cart stay in one bar at the bottom. States the fabric weight | A home page of campaign photos only |
| Nike Egypt | Home | Nothing to copy: it sells nothing online, only a store finder | |
| A-Cold-Wall | Home, listing, product | Every garment shot the same way on one ground. States fabric make-up, and the model's height and size | Sale code in a bar over every page |
| Kith | Home, listing, a product (not a hoodie) | A row of garments under every story, prices in EGP | A welcome box over the shop |
| Represent | Home, listing, product | You choose a colour by looking at the garment in it, not at a dot. One switch shows the whole listing on a model or as a garment | Pop-ups, countdown sales, points |
| SSENSE | Not studied | | It turns automated visits away, and we don't work round that |

## What it means

1. **They show the garment first.** CREW's first screen shows five prints on
   white paper. Nothing says "hoodie" except the words.
2. **They let you choose with your eyes.** CREW's product page uses dots, though
   every print has been photographed in every colour.
3. **They keep the choice in reach on a phone.** CREW's bar says "Choose a size"
   and then scrolls you away to do it.
4. **They state facts.** Fabric, weight, measurements, the model's size. CREW
   says "still being confirmed". This is the biggest gap and only the owners can
   close it.
5. **CREW already wins on two things**: a world nobody else has, and free
   delivery with cash on arrival inside Egypt. Home never mentions the second.

## Build now

Rules for all of it: brand-guidelines.md holds (space and paper, one yellow,
sentence case, no new accents); reduced motion gets the finished picture;
everything works by keyboard; nothing on the black hole or the flight changes.

### 1. The five hang under their arts (Home)

A rail runs across the page just under the row of arts, close enough that the
hangers show on the first screen. As you scroll, each print leaves its card
without its white paper, drops onto its own hoodie and soaks in, and that hoodie
lights up. Each opens its piece in the colour shown.

- `scripts/cut-rail.py`: cuts the hoodies out of the studio photos, finds
  where the print sits on the cloth, writes `public/images/rail/`.
- `src/crew/ui/HoodieRail.tsx`, `src/crew/styles/hang.css`, used in `Home.tsx`.
- Browsers without scroll timelines, and reduced motion: five lit hoodies.
- Phone: two across, the fifth on its own row, so all five are seen without
  swiping.
- Done when: all five hoodies are links to the right piece and colour.

### 2. Free delivery and cash, said on Home

One line under the rail, from the same rule checkout uses, so it can't disagree.

### 3. Choose a colour by looking at the hoodie (product page)

Small photos of this print in each colour replace the dots. A colour that was
never photographed keeps its dot. Same radio buttons, names and sold-out state.

### 4. Choose a size in the phone's bar (product page)

"Choose a size" opens the sizes inside the bar; you never leave the photo.

## Needs the owners

- Fabric make-up and weight, care, and chest, length and sleeve per size. The
  pages are ready: fill in `src/crew/lib/facts.ts`.
- The returns window.
- Real photos of the hoodies worn, with the wearer's height and size.

## Left out, and why

- One switch for "on a model" or "on a hanger" in the Shop (Represent has it):
  the line-up's tall strips would crop the print, each piece already has Back,
  Front and Print, and the rail on Home now shows all five on hangers.
- Reviews: needs delivered orders and a way to check them first.
- Recently viewed: with five pieces, "The other pieces" already shows them all.
- Points, sale bars, pop-ups: they'd cheapen it.
