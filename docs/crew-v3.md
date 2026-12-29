# CREW v3: what changed, part by part

24 December 2026. Branch `crew-v3`. Not live yet.

**The idea.** In v2 the black hole was the opening and the prints were pictures. In v3 each print is a place with its own rules, the black hole reacts to you, and there is a door to those places from most of the site. The objects you see floating around (eyes, cassettes, clocks, TVs, keyholes) are cut out of your own five prints. No stock art was added and no new images were generated.

---

## 1. The black hole (home page)

- **It answers you.** Click or tap the hole and a knot of hot gas falls in, orbits, and stretches into an arc, the way flares are seen around real black holes. One also comes by itself every 13 seconds.
- **It takes the colour of the print you point at.** Point at any of the five pieces around it and the disk slowly burns in that print's colours.
- **You drift.** The view rises and dips a little above the disk, and the mouse takes it further.
- **There is a hole from the first moment.** A simple one is drawn with the page itself, in exactly the right place, and the live one fades in over it when the graphics card is ready. In v2 that half of the screen was empty until then. The about page, log in and "page not found" get it too.

## 2. The flight through the prints (home page)

- A flare goes off as each piece comes out of the hole.
- Every stop has an **Enter its world** link, straight from the flight into that print.
- On phones, the five dots now have names for screen readers. Before, they were read as nothing.

## 3. The five worlds

Each world now follows what its print says. Before, they all behaved the same way.

| World | Print | Its rule | What you can do | What floats in the air |
|---|---|---|---|---|
| The Hourglass | Time Doesn't Exist Here | Time runs, stops, and runs backwards | Press and hold to stop time | Sand, which falls up when time reverses |
| The Loop Corridor | Life in Scroll | Every eye follows you and blinks | Tap an eye to make it blink | Hearts |
| The Becoming Room | Unfinished Evolution | The TVs change channel by themselves | Tap a TV to change it | Pixels |
| The Signal Sea | Lost in the Frequency | One beat runs through everything, out from the hole | Tap anything to play a note | Rings of sound |
| The Open Tabs | Too Many Tabs | Things pop open as you get near | Tap empty space to open another tab | Stars |

- **Sound**, made for each world: ticking, humming, crackle, a beat, clicks. It is always off until the visitor presses Sound. Nothing is downloaded for it.
- **A hint** in the bar under each world says what to try, so nobody gets lost.
- **Every world has its own link** (`/shop/…#world`), so you can post one on Instagram and it opens straight into it.

## 4. Shop

- Point at a strip in the opening lineup and two objects from its print jump in.
- Every piece's screen has an **Enter its world** link.
- **Fixed:** a shared filter link (such as "size M") made the page draw itself twice. It now opens cleanly.
- **Fixed:** one line of code stopped the shop from opening at all on iPhones stuck on iOS 15. See part 14.

## 5. Product page

- **Enter The …** button at the top of the buying column. The way into the world used to be a small card buried under the delivery and size text.
- A full-width band lower down shows the print wound around a black hole with its own objects circling, what you can do inside, and the way in.
- Choosing a colour, size and adding to cart works as before.

## 6. The lineup (`/looks`)

- The five hoodies stand in a **3D ring** and turn to bring your choice to the front, with a glow in that print's colour and its objects around it.
- An **Enter its world** link for the chosen piece.
- On phones it is a row you swipe, with larger photos.
- It is now linked from the footer too, not only from the home and shop pages.

## 7. Cart

- Photos on the cart page are much larger.
- The empty cart has a small black hole with objects circling it. Touch one and it stretches, falls in, and a different one comes back.

## 8. Checkout

- Each section gets a **tick** when it is filled in correctly, so people can see what is left.
- Prices, payment, delivery rules and how an order is placed were **not touched**.

## 9. Order page

- Progress is now a line with a small **planet as the parcel**, sitting at the current step.
- **While you wait**: a door into the world of the print they just bought.

## 10. Account, log in and saved pieces

- **Worlds you wear**: five doors. The ones they have ordered are lit, the rest are dark, with a count such as "1 of 5". Cancelled orders do not count.
- Orders show the same short reference as the confirmation page.
- **Fixed:** the page said "Tap the heart" when there is no heart. It now says "Save a piece from its page".
- Saved, unsubscribe and empty account screens have their own objects circling the hole.
- Log in and sign up: the form itself is unchanged. It uses the same black hole as the home page, so it gets the flares and the faster start.

## 11. About and Contact

- **About** ends with the five doors under "Pick the world you'd wear". Your text was not changed.
- **Contact**: an object from the prints looks over the top of the form and changes with the topic you pick (an eye for sizing, a record for returns, a planet for orders).
- **Fixed:** "Track an order" sent people to the account page, where guests have nothing. It now goes to Find my order, which works for everyone.

## 12. Help pages

Delivery, Returns, Privacy, Terms and Find my order each have their own object beside the text: a planet, a record, a keyhole, a stack of books and an eye. Touch it and it does a turn. The pages stay calm and the text is unchanged.

## 13. Menu, footer and "page not found"

- **Phone menu:** the five prints are at the bottom, one tap to any piece.
- **Footer:** a new Worlds column and a link to the lineup.
- **Page not found:** "These five doors do lead somewhere", with the five doors.
- The desktop header is **unchanged** on purpose: it is how people find their way.

## 14. Old phones and old browsers

- **iPhones stuck on iOS 15 (6s, 7, first SE)** had two serious problems. The shop page could not open, and every page used the desktop layout on a phone screen. Both causes are fixed in the code.
- Every build now checks for both mistakes and stops if one comes back.
- Weak devices still get a lighter version of the worlds and the hole, and anyone who has asked their device for less movement gets still pictures.

## 15. Problems found on the way and fixed

**The live site still has all of these** until v3 goes out:

- **Anyone with something in their cart** got the home page thrown away and drawn a second time, because the page was built saying "00" and their cart said "01".
- **Opening a link to the cart, log in, checkout or an order** showed the home page first, then switched to the right one. Now only the header shows until the right page is ready.
- **The home page jumped on phones** when the brand fonts arrived. The page now starts with the phone's own font, set to the same width, so the words hardly move.
- The two iPhone problems in part 14, the shop filter link in part 4 and "Track an order" in part 11.

---

## 16. After v3: the black hole takes you round (25 December 2026)

- **The hole in the header** goes with you on every page. Press it and it opens a map of the site, thrown out of the hole: pick a place and you fall in and come out there. At the end of the pages people browse, a **Next stop** has the next place ready.
- **Carry me** takes you through all five worlds by itself, each in time with its own animation. Before each new world it asks "Stop here?" for one second. Scrolling or touching takes over at any time. It starts from any world, from the map, or from the hole on the home page.
- **From art to art you fall through the hole.** On the way, the next art's shapes, colours and objects are already streaming past. The picture of the print with a hole in it is gone. The five worlds are as they were.
- **The hole has a sound**: a low voice that follows how close you are and swells as you fall. It starts off, and one switch covers the hole and the worlds.
- **The hole never turns into pictures on a slow machine.** It used to give up after four seconds of slow frames, which slow scrolling was enough to cause. Now it draws a little softer or a little less often, and recovers. Only a device with no graphics support gets the simple one.
- **Stop anywhere in the flight.** Wherever you stop scrolling, the view glides to the nearest art ahead and rests there whole. The page itself doesn't move.
- **Cart**: a live hole across the top. The objects round it are from the pieces in the cart, and its light takes their colours in turn. Lines, prices and buttons don't move.
- **Account**: your own solar system. Orders, Profile, Addresses, Saved and the owner console circle the hole, with a moon for each order, address or saved piece. The one you are in swings to the front. The side menu is still there and does the same.
- **Orders** show an object from each piece and a planet on its way along the four steps. **Profile** has the hang tag from log in, which writes your name as you type. **Addresses** shows the default one first, with the beach house.
- **Fixed on the way:** pieces ordered in the live shop were never recognised in the account, so "Worlds you wear" stayed at 0 and the order page offered no world to visit.

## 17. Walk into the art (29 December 2026)

- **Every world opens on its whole art**, lettering and all. You are walked up to it, its objects come out of it, and you go in through a place drawn in it: the neck of the hourglass, the whirlpool, the middle of the televisions, the record, the night arch. Inside, it wakes.
- **From art to art too.** The objects of the next print fly together out of the tunnel into the whole picture, and then you go in.
- **You can walk back out.** Scroll back, or press Home, and you stand in front of the print again.
- Lines printed in black on white paper are shown in the paper's colour here, or they could not be read on the dark.
- With reduced motion it opens on the still print and waits to be moved.

## Speed: before and after

Old version and v3 were measured in turn, three rounds each, on the same computer. The numbers are the middle of the three rounds, v2 → v3. "Jump" is how much the page moves by itself while loading: 0 is perfect, and above 0.1 is noticeable.

| Page | Old phone: first words | Old phone: jump | Middling phone: first words | Old laptop: first words |
|---|---|---|---|---|
| Home | 2.3 → 1.3 s | 0.075 → 0 | 1.9 → 1.3 s | 0.8 → 0.8 s |
| Shop | 0.9 → 0.7 s | 0 → 0 | 0.7 → 0.5 s | 0.5 → 0.5 s |
| Product | 1.2 → 0.6 s | 0 → 0 | 0.6 → 0.4 s | 0.5 → 0.5 s |
| Cart | see below | 0.13 → 0 | see below | see below |
| Log in | see below | 0.24 → 0 | see below | see below |

**Cart and log in, opened from a link.** In v2 the first words were the home page's, so the fair question is when the *right* page appears. On a slow phone: 3.6 → 2.5 s for both. On a fast computer it is slightly later: 0.62 → 0.69 s for the cart, 0.62 → 0.70 s for log in.

**Download size** is about 25% smaller for the home page on a middling phone, less than half for cart and log in opened from a link, and about the same elsewhere.

**Taps and smoothness are not worse, but I can't promise they are better.** Most middle numbers improved, but two rounds of the same version could differ by two or three times. On the old phone's home page, a tap took between 0.3 and 0.9 seconds in both versions.

## How it was checked

- 248 code tests pass (one is skipped on purpose).
- 71 of 72 browser tests pass on the final code (one is skipped on purpose): buying, cart, checkout, accounts, worlds, phone sizes.
- 15 more passed against a real, empty copy of the shop's server and database: ordering, accounts, saved pieces and the owner's console. They ran before the last few fixes, which only touch how pages are drawn.
- An automatic accessibility scan of 14 pages, on a phone and a computer size. The one real problem (the unnamed dots in part 2) is fixed.
- Every page was photographed at phone and computer size and looked at.
- Speed was measured on nine pretend devices: a new, a middling and an old Android phone, an old phone on 3G, an Edge phone, a normal computer, Edge on a computer, an old laptop, and an old laptop with no graphics card.

## Not done, or not proven

- **No real phone was used.** The devices above are a computer slowed down to act like them. Please open v3 on your own phone before it goes live.
- **Safari and Firefox were not tested.** They are not installed here. The old iPhone fixes come from reading the code against what iOS 15 supports, not from an iPhone.
- **Chrome itself is blocked on this computer.** Chromium, the engine Chrome is built on, and Edge were used.
- **Old phones still feel heavy on the home page.** A tap there can take up to 0.9 seconds, the same as v2.
- **The Returns and Terms text** still needs your real rules.
- **Arabic** is not started.
- The owner's console was not redesigned. v3 is the shop that customers see.
