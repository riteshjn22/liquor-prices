# Liquor Trends

SEO-first liquor price directory for India. One page per **brand** from your own brand list,
with an approximate India price range plus **state-wise price tables**:
- **Delhi** prices come from the Delhi excise department list. Fetching is **manual** (no schedule): run a sync when you want fresh prices.
- **Other states** are prices you add in Excel.

You choose which brands appear: every brand can be switched on or off in the admin.

```
/                                   home: search, categories, popular brands, latest price changes
/prices                             category directory
/prices/whisky                      A–Z list of enabled whisky brands with price ranges
/prices/rum/old-monk                brand page: range, price table per state, FAQ, similar brands
/dry-days                           dry days in India: today / tomorrow / next 30 days, every state, drinking ages
/dry-days/maharashtra               one state: "is today a dry day?", full 2026 and 2027 lists, FAQs
/law                                liquor laws page (content written in the admin)
/blog, /blog/<slug>                 blog (posts written in the admin)
/blog/category/<slug>               posts in one blog category
/admin                              password-protected: brands, page content, FAQs, blog, Excel
/sitemap.xml  /robots.txt
```

Categories (whisky, beer, wine, vodka, rum, brandy) are defined in `src/lib/categories.ts`.
Delhi's beer types (light, strong, draught) are grouped under "beer", and cognac under "brandy".

**Stack:** Next.js 16 (App Router, Cache Components) · MongoDB Atlas · Vercel (hosting) · ImageKit (brand images, optional).

---

## Run it locally

Needs Node.js 20+.

```bash
npm install
cp .env.example .env.local          # Windows PowerShell: Copy-Item .env.example .env.local
```

Open `.env.local` and set `CRON_SECRET`, `REVALIDATE_SECRET` and `ADMIN_PASSWORD` to long random strings:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Then, in **three terminals**:

```bash
npm run db      # 1. local MongoDB (first run downloads ~800 MB once; keep it running)
npm run sync    # 2. pull the Delhi excise list (~20 s)
npm run dev     # 3. http://localhost:3000
```

4. Open http://localhost:3000/admin, log in (`admin` / your `ADMIN_PASSWORD`) and upload your brand
   list Excel (e.g. `Liquor_Brands_Price_Range_India.xlsx`). That creates the brands and links Delhi products to them.

`npm run db` is only for development. You can skip it and point `MONGODB_URI` at your Atlas cluster instead.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server (needs the database) |
| `npm run sync` | Fetch the Delhi excise list and re-link products to brands. `-- --force` rewrites even if unchanged |
| `npm run images:link` | Link images uploaded to ImageKit to their brands |
| `npm run dry-days:seed` | Load the starter 2026–2027 dry-day calendar (keeps existing entries). `-- "<mongodb uri>"` for another database, `-- --json <file>` to write a JSON file |
| `npm run typecheck` / `npm run lint` | Checks |

---

## Admin

Set `ADMIN_PASSWORD` (8+ characters; `ADMIN_USER` defaults to `admin`). Open **`/admin`**; the browser asks for the login.

### Brand on/off

A table of every brand with an **on/off switch**, search, category and status filters, and bulk
**Enable / Disable** for the selected (or all filtered) brands. Only enabled brands appear on the site, in
search and in the sitemap; a disabled brand's page returns 404. Changes are live immediately.

**Popular brands:** click the ★ in the table (or select brands and press *Mark popular*, or set **Popular** to `yes` in the Excel) to choose
the home page's *Popular Brands* (up to 12, A–Z). If none are marked, the home page picks them automatically: brands with the
most variants on the current Delhi list.

New brands start enabled. Delhi products are only ever shown inside a brand page, so a product that
doesn't belong to one of your brands never appears on the site.

### Dry Days

The **Dry Days** tab manages the dry-day calendar shown at `/dry-days`, on every state page and in the home page's
*Upcoming Dry Days*. Pages are static; the visitor's browser works out "today" in India time, so the answer is right
every day without a redeploy.

- **Dry Days section On / Off** (top of the tab): **Off** makes `/dry-days` and every state page show "Coming soon"
  (`noindex`), hides the home page's *Upcoming Dry Days* and drops the pages from the sitemap. The calendar is kept;
  switch **On** to bring everything back at once. On by default.
- **Load starter calendar** adds 262 entries for 2026 and 2027 (`src/lib/dry-days-seed.ts`): Republic Day,
  Independence Day and Gandhi Jayanti for every state that sells liquor (**Confirmed**), plus the usual festival dry days
  for Delhi, Tamil Nadu, Maharashtra, Telangana and Kerala (**Expected**). It never overwrites an existing entry.
  Bihar, Gujarat, Mizoram, Nagaland and Lakshadweep are shown as prohibition states with no calendar.
- **Year tabs** (2026, 2027, any other year you add), state / status filters and search.
- **+ Add dry day**: pick one or many states at once (e.g. an election or a new national closure). One entry per state
  and date; adding a second entry on the same date is refused, so edit the existing one instead.
- Each entry: date, occasion, type, what's closed (shops and bars / shops only / everything incl. hotels and clubs),
  timing, areas, status, note, source link, and **On site** (hide without deleting). Select rows for bulk show / hide / delete.
- **Status:** *Expected* shows a "check locally" badge on the site; switch to *Confirmed* once you have seen the
  state's excise order (add its link as the source).
- **Excel**: *⬇ Excel* downloads the year shown; edit the yellow columns, add rows (ID empty), type `yes` in Delete to
  remove one, then upload in *Upload dry days Excel*, preview and apply.
- Election dry days are not in the starter calendar: add them when polling dates are announced
  (usually the 48 hours before polling ends, plus counting day).
- The drinking age and prohibition notes for each state are in `src/lib/dry-days.ts`. FAQs for `/dry-days` and each
  state can be written in the FAQs tab (standard FAQs show until you do); the About section is in the Pages tab.

### Content, FAQs and blog

The admin has tabs: **Brands · Dry Days · Pages · FAQs · Blog · Excel**. All text is written in a full HTML editor (Jodit):
headings 1-6, fonts and colours, alignment, lists, tables, links, images, YouTube/Vimeo video, special characters,
and a source view for writing or pasting raw HTML. Any normal HTML is kept (div/span/section with `class`, `id` and
inline styles, figures, pre/code, details/summary, video/audio, YouTube / Vimeo / Google Maps embeds).

Everything is **sanitized** before it is saved (and again when shown), so pasted code can't run in visitors' browsers:
`<script>`, `<style>`, `onclick`-style handlers, `javascript:` links, CSS `url()`, forms, `<object>`/`<embed>` and
iframes from other sites are removed. Images and media must use https addresses (ImageKit links work).

| Where | What |
|---|---|
| Brands → **✎ Edit image & content** | **Bottle image**: upload, replace or remove (saved straight away; JPG/PNG/WebP/GIF/AVIF up to 4 MB). Content block shown above “Price State-wise” on the brand page (also the Excel *Description* column). Filter **Without an image** lists the brands still missing one |
| Brands → **Category images** | One image per category (Whisky, Beer…), shown on the category tiles (home, `/prices`) and at the top of the category page. Without one the emoji is shown |
| Images in the editor | Every content editor has an **Upload** tab in its image dialog; you can also drag or paste an image into the text. Images are stored in ImageKit under `/uploads/content/` and inserted at up to 1200 px wide. The blog post form also has an **Upload** button for the cover image |
| **Pages → Site name** | The site name and tagline shown in the header, footer, page titles ("Old Monk Price in India \| Liquor Trends"), share images and Google structured data. The first word shows in white, the rest in gold. Saving refreshes every page; an empty box goes back to the default |
| **Pages → Search engines** | One switch for the whole site: **Index** (visible to Google) or **Noindex** (hidden: every page gets `noindex, nofollow`, the sitemap is emptied and robots.txt drops the sitemap link; crawling stays allowed so Google can read the noindex). Use Noindex while testing on the vercel.app address |
| **Pages** | Home page **Explore Information** cards (Dry Days, Laws & Rules, Price Information, Awareness): title, short text and link, which can be a page here (`/blog/category/dry-days`) or an https:// address. `/prices` About section (hidden until written), each category's About section (default text until written), the `/law` page (heading + content; “coming soon” and `noindex` until written). Also in the Excel *Page content* sheet |
| **FAQs** | Pick any page (home, prices, categories, brands, law, blog, blog posts) and add / reorder / delete questions. Pages without FAQs show none; there are no automatic FAQs |
| **Blog** | Create, edit, publish/unpublish and delete posts at `/blog/<slug>`, with excerpt, cover image (ImageKit path or https URL), SEO title/description, publish date and **category**. Drafts are hidden (404). **Categories** (name, URL, description, label colour, order) are managed at the top of the tab; renaming a category moves its posts, deleting one leaves its posts uncategorised. The home page *Latest Updates* shows the 3 newest posts with their category label |

**Price ranges** on brand pages and category lists run from the lowest to the highest price in the brand's
state-wise table (official prices and prices added in Excel). Your Excel “Price range in India” is shown only
for brands with no table prices yet.
### Excel

**Download Excel** gives one file with these sheets. Edit the **yellow** columns only:

| Sheet | What you can do |
|---|---|
| **Brands** | Add a brand (new row with Category + Brand name, Key left blank), rename, **Enabled** yes/no, **Popular** yes/no, **Price range in India** (e.g. `₹700 – ₹950`), Price note, **Description** (content above the price table: plain text or HTML), SEO title / description, Image path, **Match words** (extra names to find the brand in the Delhi list, e.g. `mc dowells`) |
| **Prices by state** | One row per brand + variant + size, **one column per state**. Delhi is pre-filled with the official price (grey, can't be changed here); where Delhi is blank you can type your own. **Add a state:** add a column and name it after the state (e.g. `Haryana`), then type prices. Clear a cell to remove that price. Brands without official prices get starter rows (180/375/750 ml; beer 330/500/650 ml); add rows for other variants/sizes with the Brand key, Variant and Size |
| **Delhi products** | See which official Delhi product is linked to which brand. **Assign to brand** fixes a match (a brand key, or `none` to leave it out); **Variant name** changes the name shown |
| **Page content** | The About sections and the law page: plain text (blank line = new paragraph) or HTML |
| **FAQs** | One row per question: **Page key** (a brand key like `rum/old-monk`, or `home`, `prices`, `category:beer`, `law`, `blog`, `post:<slug>`), Question, Answer, **Delete** (`yes` removes it). Shown in row order. Every page in the sheet gets exactly the FAQs listed for it; pages not in the sheet keep theirs. Up to 50 per page. Use this sheet to copy FAQs from your computer to the live site |
| Read me | Instructions |

**Upload** the file, check the **preview** of every change, then press **Apply**.
- Tick **“Full brand list”** to make the file your master list: brands in the file are switched on (unless marked `no`),
  and every other brand is switched off.
- Any error (bad price, unknown key, missing size…) blocks the whole upload, with its sheet and row number. Nothing is half-saved.
  A column that isn't a state name is ignored with a warning; use full names like `Uttar Pradesh`.
- Older exports with a one-row-per-price **State prices** sheet are still accepted.
- Rows you delete from the file are left unchanged on the site.
- The upload also accepts a **plain brand list**: sheets named after categories (`Whiskies`, `Beers`, `Wines`, `Vodkas`, `Rums`, `Brandies`)
  with a `Brand` column and a price column. Missing brands are created; existing ones get their price range refreshed.
  Duplicate rows are merged with a warning.
- Brand page URLs never change after a brand is created (renaming keeps the URL; category can't be changed).
- A price sync never overwrites your brands, state prices, assignments or variant names.

---

## Deploy (all free tiers)

### 1. MongoDB Atlas

1. Create a free **M0** cluster. Pick **AWS Mumbai (ap-south-1)** so it is close to Vercel's Mumbai region.
2. *Database Access*: add a database user with a strong password.
3. *Network Access*: add `0.0.0.0/0` (Vercel's IPs are not fixed).
4. *Connect → Drivers*: copy the connection string, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
5. **Copy your local data to Atlas before the first deploy** (the build prerenders brand pages from it).
   With the local database running (`npm run db`):
   `npm run db:copy -- "mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/"`
   This copies everything: brands, prices, Delhi products, FAQs, page content, blog posts and categories, settings, dry days.
   It refuses to write into a database that already has data; add `--replace` to overwrite it on purpose.
6. **Dry days on a site that is already live** (Atlas already has data): don't use `--replace`. Either open
   `/admin` on the live site → **Dry Days** → **Load starter calendar**, or from your computer run
   `npm run dry-days:seed -- "mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/"`.
   Both only add missing entries. A ready-made file is also in `data/dry-days-2026-2027.json`
   (`mongoimport --uri "<atlas uri>/liquor" --collection dry_days --jsonArray --file data/dry-days-2026-2027.json`).

### 2. Push to GitHub

```bash
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

`.env.local` and `.data/` are git-ignored, so secrets and the local database stay on your machine.

### 3. Vercel

1. *Add New → Project*, import the GitHub repo (framework is auto-detected).
2. *Settings → Environment Variables*, add for **Production** (and Preview if you use it):

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | Atlas connection string |
   | `MONGODB_DB` | `liquor` |
   | `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com` (no trailing slash) |
   | `NEXT_PUBLIC_SITE_NAME` | optional default name (`Liquor Trends` if unset); **Pages → Site name** in the admin overrides it |
   | `NEXT_PUBLIC_SITE_TAGLINE` | optional tagline under the name |
   | `CRON_SECRET` | long random string |
   | `REVALIDATE_SECRET` | another long random string |
   | `ADMIN_USER` | admin login name (default `admin`) |
   | `ADMIN_PASSWORD` | password for `/admin` (8+ characters; without it the admin is switched off) |
   | `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | optional, see ImageKit below |
   | `IMAGEKIT_PRIVATE_KEY` | optional, needed for image upload in the admin (see ImageKit below). Server only: never sent to the browser |
   | `GOOGLE_SITE_VERIFICATION` / `BING_SITE_VERIFICATION` | optional, search console ownership codes |

   Do **not** add `SITE_URL_FOR_REVALIDATE` to Vercel: it is only for scripts on your computer.

3. Deploy. `vercel.json` already:
   - runs functions in **Mumbai (`bom1`)**, close to the Delhi server and to Atlas;
   - has **no cron**: prices are never fetched automatically.
4. To fetch Delhi prices by hand on the live site:
   `curl -H "Authorization: Bearer <CRON_SECRET>" https://your-domain.com/api/cron/sync`
   To make it automatic again, add to `vercel.json`: `"crons": [{ "path": "/api/cron/sync", "schedule": "30 21 * * *" }]` (03:00 IST daily).
5. Add your domain, then submit `https://your-domain.com/sitemap.xml` in Google Search Console.

> Changing `NEXT_PUBLIC_*` variables needs a redeploy, because they are baked in at build time.
> Brands added in the admin after a deploy get their pages on the first visit (then cached), no redeploy needed.

### 4. ImageKit (brand, category and content images)

Pages show a built-in bottle illustration (brands) or an emoji (categories) until an image is added.

1. In ImageKit → **Developer options**, copy the **URL endpoint** into `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`
   and the **private key** into `IMAGEKIT_PRIVATE_KEY`, on Vercel and in `.env.local`. Redeploy after adding them.
2. Upload images from the admin (see the admin table above). They go to ImageKit under `/uploads/`:
   `/uploads/brands/<category>/`, `/uploads/categories/`, `/uploads/content/<year-month>/` and `/uploads/blog/`.
   The private key stays on the server; the browser only talks to `/api/admin/upload`, behind the admin login.

Bulk alternative: upload photos in ImageKit named after the brand page URL, `/brands/<category>/<brand-slug>.jpg`
(e.g. `/brands/rum/old-monk.jpg` for `/prices/rum/old-monk`), then run `npm run images:link` on your computer.
Set `SITE_URL_FOR_REVALIDATE=https://your-domain.com` too, so the live site refreshes right away. The script only
touches images under `/brands/`; it replaces an admin upload when the same brand has a `/brands/` photo.
You can also type an image path in the Brands sheet of the admin Excel.

### 5. Optional manual sync (GitHub Actions)

`.github/workflows/sync.yml` runs the same sync from GitHub, with no 60-second limit. It has **no schedule**:
it runs only when you press *Run workflow* in the repository's *Actions* tab.
Add repository secrets `MONGODB_URI`, `REVALIDATE_SECRET` and `SITE_URL_FOR_REVALIDATE`.

---

## How the data works

```
Your brand list (Excel)  ──>  brands         one per page: name, category, enabled, price range, content
Delhi excise API (manual) ─>  products       ~2,500 official products with every size and MRP
                                  │           linked to a brand by name (longest match wins, so
                                  │           "Old Monk Coffee" products go to that brand, not "Old Monk")
Your Excel (State prices)──>  state_prices   prices you add for any state
                                  ▼
Brand page = brand + its Delhi products (official table) + state prices (one table per state)
```

- `src/lib/sources/delhi.ts`: fetch with retries; skip rows with no MRP; strip label codes and e-mail addresses glued onto names.
- `src/lib/build-products.ts`: one product per name, with every size, current price and history.
- `src/lib/sync.ts`: skip if unchanged; upsert products; log price changes; re-link products to brands.
- `src/lib/brand-match.ts`: product → brand matching, variant names, price-range parsing.
- If the source returns fewer than 1,000 rows, the sync aborts and keeps the existing data.

**Collections:** `brands`, `products`, `state_prices`, `price_changes`, `sync_runs`, `imports`, `page_content`, `faqs`, `posts`.

### Rendering and SEO

- Every page is static. Data reads use `'use cache'` with the `prices` tag, refreshed after a price sync and after admin changes.
- `ensureStatic = "navigation"` means crawlers always get complete HTML.
- Unique title, description and canonical on every page; real 404s for unknown or disabled brands.
- Structured data: BreadcrumbList, FAQPage, ItemList (category pages), Product + AggregateOffer (brand pages, from listed prices only).

### Adding an automatic source for another state

1. Write `src/lib/sources/<state>.ts` that returns `PriceRow[]` (see `delhi.ts`).
2. Register it in `src/lib/sources/index.ts` and `STATES` in `src/lib/config.ts`.

Its products are linked to your brands automatically and appear as another official state table.

---

## Notes

- **SEO**: structured data, meta tags, share images, sitemap, RSS and the rest are listed in [SEO.md](SEO.md).
  After deploying, add `GOOGLE_SITE_VERIFICATION` / `BING_SITE_VERIFICATION` (optional) and submit the sitemap.
- **Price ranges** come from your Excel and are shown as "approximate". Only the Delhi tables (and any future automatic sources)
  are labelled as official excise MRP; prices you add are labelled "added by our team".
- **Vercel Hobby** is for personal, non-commercial projects. If the site will earn money (ads, affiliate links), check Vercel's terms and plan for the Pro plan.
- The site credits the excise department on every official table and does not sell alcohol.
