# The 10 Invitation Themes

All themes render the same `DisplayWedding` model through a versioned **template registry** (with a neutral fallback for unknown keys). A theme changes only the visuals. It must not change the schema, add guest features or touch other themes. Switching themes keeps all content and media.

Every theme must use **original artwork** (licensed fonts, self-hosted), pass contrast checks (adjust the accent if needed), respect reduced motion, work with the keyboard, and pass minimal and full fixtures at 360 and 1440 px. Every theme reuses the shared audio, date, access, RSVP and wish behavior. Ritual language is always optional.

| # | Phase | Name | Key | Palette (bg / text / accent) | Signature design | Extra test |
|---|---|---|---|---|---|---|
| 1 | P27 | **Royal Rajasthan** (first, the reference theme) | `royal-v1` | deep maroon / warm ivory / brass | Original arch opening, monogram, framed hero, ceremony cards, restrained ornamental separators | Minimal and full at 360/768/1440 |
| 2 | P45 | **Ivory Minimal** | `ivory-v1` | #FAF7F0 / #252820 / #786542 | Editorial cover, lots of white space, fine-line monogram, date reveal, single-column letter, numbered schedule, full-width photo essay | No photos, long family message |
| 3 | P46 | **Rose Garden** | `rose-v1` | #FFF7F8 / #62233D / #A13F64 | Botanical border from original leaf shapes, petal opening, curved story path (desktop), stacked flower markers (mobile), rounded gallery | 8 milestones, mixed image ratios |
| 4 | P47 | **Punjabi Celebration** | `phulkari-v1` | #FFF5DD / #532049 / #A93231 | Original geometric embroidery border, woven reveal, bold initials, ribbon headers, patterned separators, paired portraits | 5 ceremonies, Punjabi names, no song |
| 5 | P48 | **Midnight Cinema** | `cinema-v1` | #141422 / #FFF6DE / #E6BB74 | Widescreen still, title-card reveal, story chapters, event "tickets", filmstrip gallery (no autoplay) | Landscape crops, no cover |
| 6 | P49 | **Nikah Elegance** | `emerald-v1` | #073E36 / #FFF9E8 / #E8C982 | Geometric arch, restrained gold linework, configurable welcome, centred letter, bordered ceremony panels | 2 events, no religious text, long venue |
| 7 | P50 | **Anand Karaj** | `saffron-v1` | #FFFAED / #243951 / #99431A | Calm saffron border, sunrise motif, morning schedule, dignified family lines, wide travel section | Early ceremony, multilingual names, separate reception venue |
| 8 | P51 | **Chapel Linen** | `linen-v1` | #F5F9FB / #21384B / #486547 | Folded-stationery opening, small olive branch, letterpress style, ceremony and reception columns, linen photo mats | 1 ceremony, custom names, no gallery |
| 9 | P52 | **Modern Noir** | `noir-v1` | #101011 / #F4F1EA / #CEB587 | Oversized asymmetric type, thin metallic divider, high-contrast timeline, split venue layout | Extra-long names, 200% zoom, low-light portrait |
| 10 | P53 | **Marigold Courtyard** | `marigold-v1` | #FFF3DA / #702322 / #A43B16 | Marigold garland, courtyard silhouette (SVG), festive calendar grid, blessing slot, window-style photo panels | 6 ceremonies over 3 days, host-only family text |

## Catalog (P28)
`/templates` and `/templates/[key]` show demos with fixture data only, a thumbnail, style notes, accessibility notes and *Use this design*. The selected key survives sign-in. An unknown key shows a helpful error.

## Card export (P55)
Each theme provides tokens for a 1080×1350 PNG card (names, primary date, optional location, link, QR) and a print-to-PDF stylesheet, rendered locally. PIN invitations default to a neutral card without the venue.
