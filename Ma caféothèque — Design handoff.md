# Ma caféothèque — Design handoff

Nov 29, 2026 · @Antonin LAUDON

## Overview

Ma caféothèque is a mobile-first web app where every screen borrows a physical coffee object: a grinder dial, a sheet of music, a printed label, a counter shelf and a cup. The reference is the [design canvas](https://claude.ai/artifact/KWmgfyEikYcsTnREKogNmb): 7 screens at 390 × 844, cream paper, black ink and one orange accent. UI copy stays in French, exactly as written in the mockup.

| Screen | Object | Canvas file |
| --- | --- | --- |
| Le cadran (home) | Grinder dial | Main.dc.html |
| La partition (recipe sheet) | Sheet of music | Detail.dc.html |
| L'étiquette (add a coffee) | Printed label | Ajouter.dc.html |
| Le comptoir (profile, equipment) | Counter shelf | Profil.dc.html |
| Jouer la partition (guided brew) | 3D cup that fills | Minuteur.dc.html |
| Écrire ma partition (recipe editor) | Musical staff | Ecrire.dc.html |
| Le cartel (add equipment) | Museum label | Equipement.dc.html |

**Open decisions**

- [ ] Recipe sheet vs guided mode: both list the steps. Either replace the sheet's step list with a compact summary, or drop the sheet and open the guided mode directly.
- [ ] Dial scale: the mockup uses an illustrative 0–30 scale at 7° per unit. Use the real DF54 graduation, and let each user's grinder set the scale.
- [ ] Placeholders in brackets (\[Torréfacteur\], \[Prénom\], \[DATE\], \[Marque\] \[Modèle\]) come from data; all grind settings and recipes in the mockup are invented examples.

## Design tokens

Three fonts, one ground, one ink, one accent. Define them as CSS variables; everything else derives from them.

| Token | Value | Use |
| --- | --- | --- |
| paper | #E9E3D8 | Screen background |
| paper-raised | #F6F1E8 | Tickets, labels, nav pill, saucer |
| ink | #191512 | Text, dial, slot, dark screens |
| ink-raised | #2A2520 | Viewfinder on dark screens |
| muted | #6A6057 | Secondary text on paper (passes 4.5:1) |
| muted-on-ink | #A99E91 / #C9BFB2 / #D9D0C3 | Labels and notes on ink |
| rule | #CFC7BA | Step separators |
| accent | #F2542D | Primary buttons, pointer, EXTRA tag, selected marker; text on it is ink |
| danger-text | #B23A17 | Se déconnecter |
| coffee / crema / chocolate | #3E1E0C / #C98848 / #3B2314 | Cup contents |
| glaze | #E8492A | 3D cup ceramic |

Accent is never used for small text on paper: it fails contrast there.

| Font | Weights | Role and sizes (px) |
| --- | --- | --- |
| Instrument Serif, italic | 400 | Display: 104 (dial header), 84, 80, 60, 52, 38 (step), 21 (tickets, captions); notes 19 |
| JetBrains Mono | 400, 500 | Labels in caps 10–12 with 1–1.5 letter-spacing; figures 13–30 |
| Inter | 400, 500, 600 | Body 14–16, buttons 15–16 / 600 |

- **Layout:** 20 px screen gutter; gaps of 8, 10, 12 and 16.
- **Touch targets:** 44 px minimum; primary buttons 56 px tall, fully rounded.
- **Radii:** 28 (step slot, viewfinder 24), 18–20 (cards), 14 (steppers), 6 (tickets), 4 (labels, tags).
- **Strokes:** 1.5 px ink outlines on secondary buttons and pills; icons are 2 px stroke line icons, never emoji.

## Navigation and flow

&#91;embedded content: screen flow · 7 screens\]

The nav pill (Cadran, Scanner, Comptoir) sits on the dial and the counter; everything else is reached from a screen. « Mes partitions » on the counter also opens recipe sheets.

## Screens: browse and manage

### Le cadran (home)

The home screen is a giant black grinder dial; turning it selects a coffee.

- **Header:** « MA CAFÉOTHÈQUE » (mono 12) and a 44 px avatar circle that opens the counter.
- **Selected coffee:** country · N° (mono 12), region (serif 104), roaster · roast (Inter 14), then DOSE / SORTIE / TEMPS in three columns (mono 28) and a « Lire la partition » link.
- **Dial:** an ink disc 640 px wide whose top edge sits at y 522, so only its upper arc shows. One tick per grind unit at 7°, a long tick and a number every 5.
- **Markers:** each coffee is a 44 px button with its 2-letter code, placed on the dial at its grind setting. The selected one turns accent.
- **Selecting:** tap a marker or the ← → buttons. The dial rotates by −grind × 7° so the coffee lands under the accent pointer, in 600 ms, cubic-bezier(.2,.8,.2,1). A « MOUTURE 14 » readout sits above the pointer.
- **Nav pill:** 230 × 64, 24 px from the bottom: Cadran, Scanner (56 px accent circle), Comptoir. The active item is an ink circle.

> **Changed since the mockup (2026-12-01, owner's request).** The dial answers one question: which grind for which coffee. Coffees sit one stop apart from A to Z, the rim prints the index letter where a new one starts, and the readout above the pointer is the answer: « MOUTURE » and the setting (mono 60), with − and + on either side to change it (half steps, within the grinder's scale). DOSE / SORTIE / TEMPS leave the dial; « Lire la partition » becomes « Les partitions », which opens the coffee's recipes page (mine, then other people's, and « Écrire ma partition »). On the same line, right-aligned, a sort switch (sort icon, « NOM », « TORRÉFACTEUR »; mono labels, an accent line under the one in use, like L'étiquette's tabs) lines the coffees up by name or by roaster (unknown roasters last, « ? » on the rim); the coffee under the pointer stays, its neighbours fade in. See PLAN.md, « Grind per coffee ».

> **Changed since the mockup (2026-12-29, owner's request).** « Les partitions » on the dial becomes « Le carnet »: a coffee's page is a journal (my 1-to-5 stars, the next thing to try on a paper card, my cups as ruled rows), no longer its recipes. « Noter une tasse » opens a form of outlined pills (ink when chosen) and steppers; the advice that follows is an ink screen with one instruction in large serif and the setting « 14 → 12 ». See PLAN.md, « Journal and advice ».

### La partition (recipe sheet)

A recipe reads like a score, with others' recipes as tear-off tickets.

- **Header:** « ← CADRAN » and « PARTITION N° 01 » (mono 12), country · roaster, coffee name (serif 80), « Écrite par \[Prénom\] · machine · grinder ».
- **Extraction curve:** 350 × 136; weight against time from 0 to 30 s. The pre-infusion window is a tinted band, an extra is a diamond at its time, the end is a dot labelled with the yield.
- **Steps:** a 56 px time column, then the step. Extras get an « EXTRA » tag; notes sit between steps in serif italic 19.
- **Autres partitions:** horizontal tickets, 150 px wide, with semicircle notches on both sides; name, ratio and time, author.
- **Actions:** « Jouer la partition » (ink, full width) and a pencil button that opens the editor.

> **Changed since the mockup (2026-12-03, owner's request).** There is no recipe sheet: tapping a recipe, on a coffee's recipes or in « Mes partitions », opens « Jouer la partition » straight away, at `/recipe/[id]`. The pencil moves into guided mode's header, next to the step count. Someone else's published recipe is rated only at the end of a brew. The extraction curve and the « Autres partitions » tickets are gone; a coffee's other recipes are on its recipes page. See PLAN.md, « Recipe opens in guided mode ».
>
> **2026-12-29:** recipes are no longer tied to a coffee. All of them are on « Les partitions », opened from the counter, and guided mode returns there. The editor loses its « POUR GUJI » chip and its MOUTURE stepper: a recipe gives no grind, which depends on the coffee and the grinder. DOSE and SORTIE sit side by side, TEMPS under both.

### L'étiquette (add a coffee)

After a scan, the coffee comes out of a printer as a label.

- **Modes:** CODE / PHOTO / MANUEL tabs, active one underlined in accent.
- **Viewfinder:** 350 × 372, ink-raised, radius 24, accent corner brackets and scan line.
- **Label:** a 330 × 236 paper label under a black slot bar, with a zigzag tear at the bottom. It shows « TROUVÉ DANS LE REGISTRE », the name (serif 60), origin · roaster, N° and weight, and the barcode.
- **Actions:** « Ranger dans ma caféothèque » (accent), then « Pas le bon café ? Prendre le paquet en photo ».
- **To build:** the label should slide down out of the slot when a match is found. The mockup only shows the end state.

### Le comptoir (profile and equipment)

The user's equipment stands on a shelf, captioned like museum pieces.

- **Header:** « LE COMPTOIR DE », first name (serif 84), « SSO · 12 CAFÉS · 7 PARTITIONS ».
- **Shelf:** a 2 px ink line. Each piece of equipment is a line drawing standing on it, one generic drawing per type (machine, grinder…), never a brand's product.
- **Captions:** « 01 — MACHINE » (mono 10) over the model name (serif 21).
- **Empty slot:** a dashed outline with a + button opens Le cartel.
- **Settings:** rows with dotted leaders: Mes partitions 7 →, Unités g, Langue FR, then Se déconnecter in danger-text.

> **Changed since the mockup (2026-12-29, owner's request).** « Mes partitions » becomes « Partitions » (everyone's and mine), and a « Petit matériel » row opens a page of yes / no pills: WDT, self-levelling tamper, puck screen, then the portafilter's basket.

## Screens: brew and create

### Jouer la partition (guided brew)

The user scrolls through the recipe; the cup shows how far along the recipe is, not a timer.

- **Thirds:** the top 281 px hold the 3D cup and the header (close, « GUJI · N° 01 », « 3/5 »). Below sits an ink slot at y 291, 14 px in from each side, 261 px tall, radius 28. The steps fill the rest.
- **Scrolling:** the list starts at the slot's top edge, each step exactly 261 px tall, with CSS scroll-snap (mandatory). A JS fallback snaps to the nearest step 140 ms after scrolling stops. Current step = round(scrollTop / 261).
- **Step content:** « 03 · 0:00 » (mono 12) with an optional « EXTRA » tag, the step (serif 38), a note (Inter 15) with a 2 px accent rule on its left. Centred vertically in its 261 px.
- **Two-tone text:** a line half over the slot is ink below the edge and paper above it, cut letter by letter. Build it as a light copy of the list inside the slot, clipped by its rounded shape and moved by −scrollTop on every scroll. The copy is aria-hidden and ignores pointer events. mix-blend-mode does not work over an iOS scroll container.
- **End:** after the last step, « Terminer la partition » returns to the recipe sheet.

> **Changed since the mockup (2026-12-03, owner's request).** The header reads close, « GUJI · N° 01 », then « 3/5 » and the pencil (opens the editor). ✕ and « Terminer la partition » return to the coffee's recipes; on someone else's published recipe, the 1-to-5 marks sit above « Terminer la partition ».

The cup's state per step, generalised: fill follows the step's place in the recipe, extras add an object.

| Step | Fill (%) | Crema (0–1) | Chocolate (0–1) | Steam (0–1) |
| --- | --- | --- | --- | --- |
| Moudre 18 g | 0 | 0 | 0 | 0 |
| Chocolat au fond (extra) | 0 | 0 | 1 | 0 |
| Lancer le shot | 14 | 0 | 1 | 0 |
| Ça coule | 55 | 0.45 | 0.4 | 0.4 |
| Stop à 36 g | 90 | 0.9 | 0 | 1 |

### Écrire ma partition (recipe editor)

Writing a recipe is composing on a staff.

- **Title:** a text input in serif 52 with a 1.5 px ink underline, placeholder « Sans titre… ».
- **Context chips:** « POUR GUJI » (ink fill) and the equipment (outline), prefilled from the user's counter.
- **Settings:** a 2 × 2 grid of steppers for MOUTURE, DOSE, SORTIE and TEMPS, each with 44 px − and + buttons. The ratio updates live under the steps (« RATIO 1:2,0 »).
- **La portée:** the step list with drag handles. Between steps, an insertion row offers + ÉTAPE (outline), + EXTRA (accent) and + note (dashed, serif italic).
- **Publish:** « Publier pour tout le monde » and « SIGNÉE \<PRÉNOM> », the name coming from the SSO profile. Recipes are shared with every user.

> **Changed since the mockup (2026-12-04, owner's request).** « Garder pour moi » (outline, full width) sits under « Publier pour tout le monde »: a recipe kept for me is only mine, tagged « PRIVÉE » in my list. My own recipe opens as written, headed « MA PARTITION »; once published it has one button, « Enregistrer ». Under the form, a quiet underlined « Supprimer la partition » asks first, inline (question, « Supprimer » outlined in the danger colour, « Annuler »). A coffee's recipes page ends with « Retirer de mon cadran », asked the same way. See PLAN.md, « What I own ».

### Le cartel (add equipment)

Gemini identifies a photographed appliance; the result is a museum label.

- **Viewfinder:** same frame as L'étiquette, the appliance outlined, status « TROUVÉ AVEC L'IA ».
- **Label:** a paper card with four small screw dots in its corners. « 03 — MOULIN », the model (serif 40), then Type, Usage and Graduation on dotted-leader rows. The values come from the Gemini API.
- **Actions:** « Poser sur mon comptoir » (accent), « Ce n'est pas ça ? Corriger à la main ».

## 3D cup

The cup is a procedural three.js scene in a 390 × 281 canvas, glossy and playful in the spirit of the (Not Boring) iOS apps. The mockup loads three r149 as a UMD script; the app should import the current `three` package from npm in TypeScript.

- **Renderer:** transparent background, device pixel ratio capped at 2, sRGB output with colour management on, ACES filmic tone mapping at exposure 1.0, soft shadow maps.
- **Camera:** perspective, 26° field of view, at (2.8, 3.3, 7.6) looking at (0.05, 0.42, 0): front-on, a little from the side and above, so the coffee inside is visible.
- **Lights:** a hemisphere light (#FFF4E6 over #8A7A68, 0.8), a white key light at (3, 6, 4) casting shadows (1.6), a warm rim light at (−4, 2, −3) (0.7), a small point light for a highlight (0.5). These intensities are in r149's legacy units; recalibrate them on current three.
- **Cup body:** a LatheGeometry with 96 segments. The outer profile is a quarter ellipse for a round, cappuccino-style bowl: x = 0.38 + 0.46 sin a, y = 0.82 (1 − cos a), plus a rounded lip. The inner wall is the same curve 0.05 inwards, in cream ceramic.
- **Handle and saucer:** the handle is a torus (radius 0.22, tube 0.065, arc 1.2π) at (0.86, 0.5). The saucer is a lathe 1.23 in radius over a shadow-only ground plane at 16% opacity.
- **Materials:** MeshPhysicalMaterial everywhere. Glaze #E8492A, roughness 0.28, clearcoat 1 at roughness 0.05; inner ceramic #F6F1E8; saucer #FBF8F2.
- **Liquid:** a cylinder rebuilt whenever its level moves, its radius read from the inner profile at that height. Its colour blends from coffee to crema by the step's crema value. The chocolate is a 0.2 box that shrinks to nothing as it melts.
- **Motion:** the level moves on a spring (velocity = (velocity + (target − level) × 0.06) × 0.84), which gives a small bounce. Crema and chocolate ease at about 5% per frame. The whole set sways ±0.18 rad around −0.55 and the cup bobs ±0.02.
- **Steam:** an SVG overlay of three white strokes rising over 2.4 s, staggered by 0.8 s, its opacity set by the step.

Two fixes for production: make the spring and easing depend on frame time rather than assume 60 fps, and stop the sway and bob under prefers-reduced-motion. A modelled .glb (Blender or Spline) can replace the procedural cup later with the same liquid logic.

## Motion, accessibility, implementation

Motion stays physical and short; every animation has a reduced-motion fallback.

| Element | Trigger | Motion |
| --- | --- | --- |
| Dial | Coffee selected | Rotate, 600 ms, cubic-bezier(.2,.8,.2,1) |
| Steps | Scroll stops | Snap to the nearest step (CSS, JS fallback at 140 ms) |
| Cup liquid | Step changes | Spring with a small overshoot |
| Cup | Always | Sway and bob; off under reduced motion |
| Steam | Last steps | Three strokes rising, 2.4 s loop |
| Label | Coffee found | Slides out of the printer slot (to design) |

**Accessibility**

- Real buttons and links everywhere; icon-only buttons carry an aria-label (« Café suivant », « Scanner un café »).
- The cup canvas is role=img with a label that describes the cup's state (« Tasse à moitié pleine »).
- Text is 4.5:1 or better: muted #6A6057 on paper, the muted-on-ink greys on ink. Accent is a background, never small text on paper.
- The light copy of the steps is aria-hidden so screen readers read each step once.

**Implementation notes**

- The canvas files are a reference, not production code: rebuild the screens in the app's TypeScript stack and keep the canvas for visual comparison.
- Fonts come from Google Fonts: Instrument Serif (italic), JetBrains Mono, Inter.
- Data behind the screens: a shared coffee base (barcode lookup in an online registry, else a photo of the bag), each user's equipment, and shared recipes with their author and extras. Equipment identification and photo reading go through the Gemini API.
- The dial needs each grinder's real scale; the app must not assume a single user or a single grinder.
