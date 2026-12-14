# Colombia places catalog

The section at `/explorations/colombia/`. One folder per place under
`content/explorations/colombia/<slug>/`, holding `index.md` and its photos. The list page, the
map and each place page are generated from that front matter.

## Add a place

```bash
bun tools/places/places.ts add --name "Name" --city Envigado --department Antioquia \
  --category eat --address "Calle 38 Sur #34-54" --photo ~/a.jpg --photo ~/b.jpg
```

This writes a draft. If no `--lat`/`--lng` is given it looks the place up on OpenStreetMap and
prints what it matched; check the pin. Then write the text and set `draft: false`.

```bash
bun tools/places/places.ts check   # every entry against the rules below
bun tools/places/places.ts list
bun test tools/places
```

## Front matter

| Key | Required | Notes |
|---|---|---|
| `title`, `description` | yes | |
| `category` | yes | a key from `data/places.yaml` |
| `city`, `department` | yes | department must be in `data/places.yaml` |
| `geo.lat`, `geo.lng` | for the map | must fall inside Colombia |
| `cover` | yes | file name of a photo in the folder |
| `neighborhood`, `address`, `price`, `website`, `instagram` | no | shown in the facts box |
| `order` | no | list: what I order |
| `good_to_know` | no | list: payment, hours, parking |
| `sources` | when the text cites research | list of `title` + `url`, shown at the foot of the page |

## How a page is put together

1. **My take** — opening paragraph, in my words: why it is on the list.
2. **The place** — what is there, from my photos and visits.
3. **Background** — history and context from research. Every claim that is not mine gets an
   entry in `sources`. If nothing reliable turns up, say so; do not pad.
4. Photos, then sources.

Do not use `map: true` or `entry_type`. The coffee section picks pages up site-wide by those
keys. `check` fails an entry that has them.

To add a kind of place, add a line to `categories` in `data/places.yaml`.
