# Bouwnummer 55 · Model review

This review covers the main dwelling, attached berging, garden, neighbour context, furnishings and viewer. Dimensions below describe the model unless a source is given. Use the original drawings and site measurements for construction or ordering.

## Findings that need confirmation

1. **Drawing identity.** The files named `Tekening woonwensen 55.1.pdf`, `55.2.pdf` and `55.3.pdf` all show Bouwnummer 56 in their title blocks. Their footers warn against taking dimensions from the sketches. The model keeps the project’s mapping to 55 for labelled options and uses the dimensioned VK-06 base plan. Confirm the revision and house number before relying on mirrored service points, especially in the attic.
2. **Attic partition.** VK-06 gives 1.78 m from the left 1.50 m headroom line to the landing partition and 2.53 m beyond it. At the modelled stair edge X = 2.94 m, the two spans are 1.800 m and 2.505 m. The 125 mm partition, stair exit and door clearances were retained. Resolve the +20 / −25 mm differences together against a dimensioned stair detail.
3. **Roof and solar layout.** The standard roof window is estimated at 820 × 1180 mm. The owner’s solar plan uses 780 × 1180 mm. Catalogue B40 describes a separate 1140 × 1180 mm unit with an external shade. Its selection is unconfirmed. Keep the existing opening until the size and position are known, then recheck the ten panels, roof vents and reveals. Section AA lacks written elevations for the assumed storey build-up, eaves and ridge.
4. **Services and finishes.** Confirm WTW, heating, laundry penetrations, socket offsets, bathroom fittings and ventilation openings on site. A drawing symbol identifies a location or zone without necessarily dimensioning its centre. Some legacy `verified_drawing` entries still describe that distinction only in their source text. The lighting plan includes two spot rails absent from the model. The rendered pendant is illustrative. The façade uses running bond without a separate horizontal stack-bond plinth detail (§25). Its course height is unresolved.

## Comparison by area

| Area and references | Result |
| --- | --- |
| Site plan, VK-06 and owner solar plan | Type D, with 56 alongside. Model axes follow the street and party wall. The 4.18 m context margin, blur, neutral neighbour materials and omitted neighbour berging are presentation choices. B11b on 56 follows project instructions. |
| Ground floor, VK-06, 55.1 and Koperskeuzes | Width 5.17 m. Base depth 3.44 + 0.12 + 2.42 + 0.07 + 0.92 + 0.07 + 2.62 = 9.66 m. B11a adds 2.40 m for 12.06 m inside. B13 has two leaves and two sidelights. The 3.40 m frame is a model input. The berging widens from 3.19 to 3.44 m behind the house and includes the B23 floor hatch. |
| Doors, stairs and technical description §§14, 20, 25 | B72 removes the hall door and frame at delivery. The glazed door is an owner addition. B77b describes hardware. The lower stair is closed per B61.1. The upper stair is open between its first and last risers. The model allows for air gaps beneath doors. Gap sizes are estimates. Raised interior thresholds are confined to the toilet and bathroom. |
| Kitchen order 47359/1 and supplier plan 47359_1_1_Bovenaanzicht | The 2610 mm run is 105 + 2400 + 105 mm. The model uses a 2408 mm opening with 4 mm clearance per end. The 1600 mm service annotation on 55.1 is unrelated to the cabinet width. Nominal island 2520 × 1080 mm, worktop at 970 mm, 1000 mm to left wall, 960 mm to rear wall and 936 mm to tall units. Use B13 for the façade opening. |
| First floor, VK-06, option sheet VK-24, 55.2 and Badkamer plan | B33 gives a 1500 × 2320 mm closet beside the 2270 mm landing. The difference comes from the 70 and 120 mm partitions. Bathroom 2.01 × 3.76 m, office 3.09 × 3.76 m. The model leaves about 64 cm between shower glass and vanity. The shaft, lining and fixture projections reduce usable space. |
| Attic, VK-06 and 55.3 | The 1.50 m contours are 3.64 m apart at the ends. The 1 m knee wall is further out, with a stair interruption. Floor polygons extend under some partitions and use stair cutouts. Mesh surface areas are unsuitable as official living area or flooring order quantities. |
| Technical description §§11–12, 14, 24–25 | Grey PVC downpipes, natural zinc gutters and anthracite artificial stone door sills are distinguished. The kitchen, skirting, decorative floor finishes and furnishings represent the owner’s intended fit-out. Rendered colours, eaves supports and roof detailing remain visual approximations. |

## Corrections and regression checks

- Joined structural slabs to finishes and ceilings. Fixed landing area calculations and derived interior floor strips from actual opening centres and widths. The hall and office strips now span 980 mm. Jambs stop below headers.
- Kept moving leaves above paving, mats, thresholds and the bedroom rug. Lowered the B13 paving to the tile level. Paired the four living-room and bedroom sashes with their curtains so the sash retracts before fabric crosses it.
- Moved the kitchen-side middle dining chair 45 mm toward the island after finding its cushion intersected a table leg. Aligned freestanding furniture with the finish 5 mm above each storey datum. Corrected the closet light, garden light diameter and outdoor tabletop height.
- Removed an obsolete stair builder, duplicate threshold code, unused materials and inspector remnants. Enabled TypeScript unused-symbol checks. Shared the curtain weave texture and derived scroll segments from one stop list.

At review time the scene had 155 placements and 80 interactions. `npm run verify` checks unique IDs, registration, triggers, initial states, selected animation cycles, slab and threshold geometry, and other architectural constraints. It samples each of six chair cushions against table legs at 11 points in the slide. See [verifyClearances.ts](src/scripts/verifyClearances.ts) and [verifyDimensions.ts](src/scripts/verifyDimensions.ts).

## Clipping and asset bounds

The one-off audit compared default local mesh bounds for 81 prefabs, then screened placed assets for overlapping boxes and checked candidate contacts against triangles. It also sampled moving parts. A box can span empty space, particularly around the curved bedroom chair and lamp. The sampled geometry there cleared. The sideboard meets the outlet face at X = 5.558 m. Its outlet has no space for an inserted plug. The lamp plug contacts its socket. Sofa and bed feet extend into rug pile. These contacts were retained.

Fourteen default prefabs showed a rounded difference over 1 mm in size, centre or base. These are grouped below so accessory projections remain visible when planning clearances.

| Prefabs | Difference from nominal dimensions |
| --- | --- |
| Standard door, meter cupboard, outdoor heat pump | Hardware adds 78 and 31 mm of depth respectively to the first two. The 250 mm outdoor housing spans 346 mm including grille and conduit. |
| Island, garden coffee table, lounge sofa | Tap above worktop adds 347 mm, planting above table adds 152 mm and upholstery exceeds nominal height by 13 mm. Island fittings add about 4 mm to the length. |
| Wall-hung toilet, downpipe section | The bowl starts 100 mm above its datum. The pipe section shares a 150 × 140 mm envelope with the collector and occupies 90 × 105 mm alone. |
| Planter group, attic heat pump, solar inverter and roof feedthrough | Approximate visible sizes in W × D × H order are 929 × 820 × 1087, 1142 × 662 × 1820, 620 × 172 × 680 and 227 × 280 × 332 mm. Confirm equipment and connection envelopes before fitting. |
| Shower set and corner shelf | Default shower geometry starts 12 mm above its origin and is 55 mm shorter than the envelope. Shelf edges project about 9 and 6 mm beyond nominal width and depth. Check placement overrides and actual products. |

The audit does not cover every pair of simultaneous animations, contact inside a single prefab, hidden surfaces or pixel-level rendering. For visual acceptance, inspect the hall and office floor transitions, B13 door swing, curtain timing, dining seats and roof valleys in daylight and at night. Browser inspection is reserved for the user.
