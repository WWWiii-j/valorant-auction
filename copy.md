# Website Copy Inventory — Valorant Auction League

> **Notes:**
> - Dynamic placeholders (e.g. counts, prices, team/player names from the database) are marked in brackets like `{count}` or `{teamName}` with `*(dynamic)*`.
> - Character counts reflect the exact string length of the template text shown in the **Current Text** column.
> - Database records (individual player, team, and leader names) are excluded.

---

## Global / Browser Tab & Shared Chrome

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| GLB-001 | `index.html:12` | Browser tab title | Valorant Auction League | 23 |
| GLB-002 | `index.html:9` | Meta description | Valorant Auction League — live collegiate player auction with real-time bidding, team budgets and squad tracking. | 112 |
| GLB-003 | `src/components/Brand.tsx:7` | Brand logo aria-label | Valorant Auction League home | 28 |
| GLB-004 | `src/components/Brand.tsx:17` | Navbar/Footer brand title | VALORANT | 8 |
| GLB-005 | `src/components/Brand.tsx:18` | Navbar/Footer brand subtitle | Auction League | 14 |
| GLB-006 | `src/components/Navbar.tsx:10` | Nav link | Home | 4 |
| GLB-007 | `src/components/Navbar.tsx:11` | Nav link | Live Auction | 12 |
| GLB-008 | `src/components/Navbar.tsx:12` | Nav link | Teams | 5 |
| GLB-009 | `src/components/Navbar.tsx:13` | Nav link | Players | 7 |
| GLB-010 | `src/components/Navbar.tsx:14` | Nav link | Results | 7 |
| GLB-011 | `src/components/Navbar.tsx:58` | Nav button (Admin signed in) | Admin Console | 13 |
| GLB-012 | `src/components/Navbar.tsx:58` | Nav button (Leader signed in) | Leader Desk | 11 |
| GLB-013 | `src/components/Navbar.tsx:60` | Nav icon button tooltip/aria-label | Sign out | 8 |
| GLB-014 | `src/components/Navbar.tsx:63` | Nav button (signed out) | Sign In | 7 |
| GLB-015 | `src/components/Navbar.tsx:66` | Mobile menu button aria-label | Toggle menu | 11 |
| GLB-016 | `src/components/TacticalCursor.tsx:10` | Cursor selector option | Pixel Tactical | 14 |
| GLB-017 | `src/components/TacticalCursor.tsx:11` | Cursor selector option | Crosshair | 9 |
| GLB-018 | `src/components/TacticalCursor.tsx:12` | Cursor selector option | Angular Blade | 13 |
| GLB-019 | `src/components/TacticalCursor.tsx:13` | Cursor selector option | System Cursor | 13 |
| GLB-020 | `src/components/TacticalCursor.tsx:333` | Cursor selector tooltip *(dynamic)* | Cursor: {activeLabel} | 21 |
| GLB-021 | `src/components/TacticalCursor.tsx:334` | Cursor selector aria-label *(dynamic)* | Switch cursor style (current: {activeLabel}) | 44 |
| GLB-022 | `src/components/TacticalCursor.tsx:344` | Cursor selector dropdown heading | Cursor Pack | 11 |
| GLB-023 | `src/components/Footer.tsx:9` | Footer tagline | The national collegiate VALORANT draft. Live bidding, transparent budgets and complete auction control in one place. | 116 |
| GLB-024 | `src/components/Footer.tsx:12` | Footer link | Live Auction | 12 |
| GLB-025 | `src/components/Footer.tsx:13` | Footer link | Teams | 5 |
| GLB-026 | `src/components/Footer.tsx:14` | Footer link | Players | 7 |
| GLB-027 | `src/components/Footer.tsx:15` | Footer link | Results | 7 |
| GLB-028 | `src/components/Footer.tsx:16` | Footer link | Leader Login | 12 |
| GLB-029 | `src/components/Footer.tsx:20` | Footer copyright | © 2026 Valorant Auction League · Built for the collegiate scene | 64 |
| GLB-030 | `src/components/common.tsx:21` | Modal backdrop aria-label | Close dialog | 12 |
| GLB-031 | `src/components/common.tsx:27` | Modal close button aria-label | Close | 5 |
| GLB-032 | `src/components/common.tsx:41` | Confirm dialog cancel button | Cancel | 6 |
| GLB-033 | `src/components/common.tsx:42` | Confirm dialog default button | Confirm | 7 |
| GLB-034 | `src/components/common.tsx:42` | Confirm dialog busy button | Working… | 8 |
| GLB-035 | `src/components/common.tsx:103` | Default loading label | Loading… | 8 |
| GLB-036 | `src/contexts/ToastContext.tsx:42` | Toast dismiss aria-label | Dismiss notification | 20 |
| GLB-037 | `src/App.tsx:18` | 404 eyebrow | 404 | 3 |
| GLB-038 | `src/App.tsx:19` | 404 heading | Room not found | 14 |
| GLB-039 | `src/App.tsx:20` | 404 description | That page does not exist. Jump back to the main lobby or live auction room. | 75 |
| GLB-040 | `src/App.tsx:22` | 404 primary button | Back to home | 12 |
| GLB-041 | `src/App.tsx:23` | 404 secondary button | Live auction | 12 |

---

## Home (`src/pages/LandingPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| HOM-001 | `src/pages/LandingPage.tsx:32` | Hero badge *(dynamic)* | {season} {subtitle} / {venue} | 27 |
| HOM-002 | `src/pages/LandingPage.tsx:39` | Hero event name *(dynamic)* | {auction.name} | 14 |
| HOM-003 | `src/pages/LandingPage.tsx:44` | Hero main heading | Every player. Every credit. Live on the block. | 44 |
| HOM-004 | `src/pages/LandingPage.tsx:53` | Hero description *(dynamic fallback)* | Sixty collegiate VALORANT players. Eight university-backed teams. One live auction table. | 89 |
| HOM-005 | `src/pages/LandingPage.tsx:59` | Hero primary CTA button | Open auction room | 17 |
| HOM-006 | `src/pages/LandingPage.tsx:61` | Hero secondary CTA button | Meet the teams | 14 |
| HOM-007 | `src/pages/LandingPage.tsx:68` | Hero stat 1 label | Players in pool | 15 |
| HOM-008 | `src/pages/LandingPage.tsx:69` | Hero stat 2 label | Franchises | 10 |
| HOM-009 | `src/pages/LandingPage.tsx:70` | Hero stat 3 label | Signings made | 13 |
| HOM-010 | `src/pages/LandingPage.tsx:90` | Stat strip 1 label | Total team budgets | 18 |
| HOM-011 | `src/pages/LandingPage.tsx:90` | Stat strip 1 sublabel *(dynamic)* | {activeTeamsCount} franchises | 29 |
| HOM-012 | `src/pages/LandingPage.tsx:91` | Stat strip 2 label | Spent at the table | 18 |
| HOM-013 | `src/pages/LandingPage.tsx:91` | Stat strip 2 sublabel *(dynamic)* | {soldCount} players signed | 26 |
| HOM-014 | `src/pages/LandingPage.tsx:92` | Stat strip 3 label | Players still to come | 21 |
| HOM-015 | `src/pages/LandingPage.tsx:92` | Stat strip 3 sublabel | In the queue | 12 |
| HOM-016 | `src/pages/LandingPage.tsx:93` | Stat strip 4 label | Auction integrity | 17 |
| HOM-017 | `src/pages/LandingPage.tsx:93` | Stat strip 4 sublabel | Every credit on the ledger | 26 |
| HOM-018 | `src/pages/LandingPage.tsx:109` | How it works eyebrow | Inside the auction room | 23 |
| HOM-019 | `src/pages/LandingPage.tsx:110` | How it works heading | One table. Eight teams. No hidden numbers. | 42 |
| HOM-020 | `src/pages/LandingPage.tsx:114` | Step 01 title | The lot opens | 13 |
| HOM-021 | `src/pages/LandingPage.tsx:114` | Step 01 description | A player goes on the block at their base price. The first bid starts the battle. Every later bid must beat the current price by the next increment. | 145 |
| HOM-022 | `src/pages/LandingPage.tsx:115` | Step 02 title | Leaders bid live | 16 |
| HOM-023 | `src/pages/LandingPage.tsx:115` | Step 02 description | Team leaders bid from their own desk. Each bid extends the clock, so every lot is decided by the last team standing, not by a fast click. | 140 |
| HOM-024 | `src/pages/LandingPage.tsx:116` | Step 03 title | The squad takes shape | 21 |
| HOM-025 | `src/pages/LandingPage.tsx:116` | Step 03 description | When the clock hits zero, the leading bid wins. The fee leaves the team budget and the player joins the squad instantly. | 122 |
| HOM-026 | `src/pages/LandingPage.tsx:134` | War chest section eyebrow | Franchises | 10 |
| HOM-027 | `src/pages/LandingPage.tsx:135` | War chest section heading | The war chest | 13 |
| HOM-028 | `src/pages/LandingPage.tsx:137` | War chest link | All teams | 9 |
| HOM-029 | `src/pages/LandingPage.tsx:150` | War chest card remaining suffix | left | 4 |
| HOM-030 | `src/pages/LandingPage.tsx:155` | War chest card footer *(dynamic)* | {squadCount} signed · {spent} spent | 35 |
| HOM-031 | `src/pages/LandingPage.tsx:165` | Top signings eyebrow | Biggest moves | 13 |
| HOM-032 | `src/pages/LandingPage.tsx:166` | Top signings heading | Top signings | 12 |
| HOM-033 | `src/pages/LandingPage.tsx:168` | Top signings link | Results | 7 |
| HOM-034 | `src/pages/LandingPage.tsx:181` | Top signings fallback team | Free agent | 10 |
| HOM-035 | `src/pages/LandingPage.tsx:191` | Top signings empty state | The first signing will show up here. | 35 |
| HOM-036 | `src/pages/LandingPage.tsx:203` | Bottom CTA eyebrow | Ready for the gavel? | 20 |
| HOM-037 | `src/pages/LandingPage.tsx:204` | Bottom CTA heading | Follow every bid as it happens. | 31 |
| HOM-038 | `src/pages/LandingPage.tsx:205` | Bottom CTA description | The room is open to everyone. Team leaders sign in to bid. The auction desk runs the event. | 89 |
| HOM-039 | `src/pages/LandingPage.tsx:208` | Bottom CTA primary button | Enter the room | 14 |
| HOM-040 | `src/pages/LandingPage.tsx:209` | Bottom CTA secondary button | Leader login | 12 |

---

## Live Auction (`src/pages/LiveAuctionPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| LIV-001 | `src/pages/LiveAuctionPage.tsx:164` | Loading state | Entering auction room… | 22 |
| LIV-002 | `src/pages/LiveAuctionPage.tsx:168` | Empty state (no auction) | Auction room unavailable | 24 |
| LIV-003 | `src/pages/LiveAuctionPage.tsx:185` | Top bar sold badge *(dynamic)* | {soldCount}/{totalCount} Sold | 29 |
| LIV-004 | `src/pages/LiveAuctionPage.tsx:194` | Sound button tooltip (muted) | Enable timer sound cues | 23 |
| LIV-005 | `src/pages/LiveAuctionPage.tsx:194` | Sound button tooltip (on) | Mute timer cues | 15 |
| LIV-006 | `src/pages/LiveAuctionPage.tsx:197` | Sound button label (on) | Sound On | 8 |
| LIV-007 | `src/pages/LiveAuctionPage.tsx:197` | Sound button label (muted) | Muted | 5 |
| LIV-008 | `src/pages/LiveAuctionPage.tsx:201` | Admin quick link | Admin Desk | 10 |
| LIV-009 | `src/pages/LiveAuctionPage.tsx:241` | Sold/unsold stamp | SOLD / UNSOLD | 13 |
| LIV-010 | `src/pages/LiveAuctionPage.tsx:259` | Lot status badge (bidding) | On the Block | 12 |
| LIV-011 | `src/pages/LiveAuctionPage.tsx:259` | Lot status badge (paused) | Bidding Paused | 14 |
| LIV-012 | `src/pages/LiveAuctionPage.tsx:259` | Lot status badge (other) *(dynamic)* | Lot {lot.status} | 16 |
| LIV-013 | `src/pages/LiveAuctionPage.tsx:262` | Lot number *(dynamic)* | Lot #{lotNumber} | 16 |
| LIV-014 | `src/pages/LiveAuctionPage.tsx:266` | Base price label *(dynamic)* | Base price {amount} | 19 |
| LIV-015 | `src/pages/LiveAuctionPage.tsx:296` | Player bid count badge *(dynamic)* | {count} bids | 12 |
| LIV-016 | `src/pages/LiveAuctionPage.tsx:301` | Player stats labels | ACS / K/D / HS% / WIN% | 22 |
| LIV-017 | `src/pages/LiveAuctionPage.tsx:325` | Bid readout label (bidding) | Current highest bid | 19 |
| LIV-018 | `src/pages/LiveAuctionPage.tsx:325` | Bid readout label (sold) | Final winning bid | 17 |
| LIV-019 | `src/pages/LiveAuctionPage.tsx:332` | Bid readout empty state | No bids yet | 11 |
| LIV-020 | `src/pages/LiveAuctionPage.tsx:343` | Leading leader fallback | Winning franchise | 17 |
| LIV-021 | `src/pages/LiveAuctionPage.tsx:349` | Opening bid hint *(dynamic)* | Opening bid starts at {amount} | 30 |
| LIV-022 | `src/pages/LiveAuctionPage.tsx:366` | Timer label (bidding) | Time remaining | 14 |
| LIV-023 | `src/pages/LiveAuctionPage.tsx:366` | Timer label (paused) | Frozen at | 9 |
| LIV-024 | `src/pages/LiveAuctionPage.tsx:366` | Timer label (settled) | Next lot in | 11 |
| LIV-025 | `src/pages/LiveAuctionPage.tsx:366` | Timer label (fallback) | Clock | 5 |
| LIV-026 | `src/pages/LiveAuctionPage.tsx:391` | Timer subtext (bidding) *(dynamic)* | Each bid adds +{seconds}s | 25 |
| LIV-027 | `src/pages/LiveAuctionPage.tsx:393` | Timer subtext (paused) | Waiting for admin to resume | 27 |
| LIV-028 | `src/pages/LiveAuctionPage.tsx:395` | Timer subtext (settled, no auto-advance) | Auto-advance is off | 19 |
| LIV-029 | `src/pages/LiveAuctionPage.tsx:396` | Timer subtext (next min) *(dynamic)* | Next min {amount} | 17 |
| LIV-030 | `src/pages/LiveAuctionPage.tsx:423` | Leader desk heading *(dynamic)* | {teamName} Desk | 15 |
| LIV-031 | `src/pages/LiveAuctionPage.tsx:425` | Leader desk summary *(dynamic)* | Budget {remaining} · Squad {count}/{max} | 40 |
| LIV-032 | `src/pages/LiveAuctionPage.tsx:433` | Leading badge | You are leading | 15 |
| LIV-033 | `src/pages/LiveAuctionPage.tsx:118` | Leader block reason | No active lot. | 14 |
| LIV-034 | `src/pages/LiveAuctionPage.tsx:120` | Leader block reason | Leader bidding is currently disabled by admin. | 46 |
| LIV-035 | `src/pages/LiveAuctionPage.tsx:121` | Leader block reason | Bidding is paused. | 18 |
| LIV-036 | `src/pages/LiveAuctionPage.tsx:122` | Leader block reason | Bidding is closed for this lot. | 32 |
| LIV-037 | `src/pages/LiveAuctionPage.tsx:123` | Leader block reason | No team assigned to your account. | 33 |
| LIV-038 | `src/pages/LiveAuctionPage.tsx:124` | Leader block reason | Your team holds the leading bid. | 32 |
| LIV-039 | `src/pages/LiveAuctionPage.tsx:127` | Leader block reason *(dynamic)* | Not enough budget (need {amount}). | 34 |
| LIV-040 | `src/pages/LiveAuctionPage.tsx:451` | Primary bid button *(dynamic)* | Bid {amount} | 12 |
| LIV-041 | `src/pages/LiveAuctionPage.tsx:474` | Custom bid input placeholder *(dynamic)* | Custom bid (min {minBid}) | 25 |
| LIV-042 | `src/pages/LiveAuctionPage.tsx:480` | Custom bid submit button | Place bid | 9 |
| LIV-043 | `src/pages/LiveAuctionPage.tsx:136` | Toast (bid success) *(dynamic)* | Bid placed: {amount} | 20 |
| LIV-044 | `src/pages/LiveAuctionPage.tsx:138` | Toast (bid error fallback) | Bid failed. | 11 |
| LIV-045 | `src/pages/LiveAuctionPage.tsx:148` | Toast (invalid custom bid) | Enter a valid bid amount. | 25 |
| LIV-046 | `src/pages/LiveAuctionPage.tsx:491` | Admin controls label | Admin controls | 14 |
| LIV-047 | `src/pages/LiveAuctionPage.tsx:500` | Admin inline button | Pause | 5 |
| LIV-048 | `src/pages/LiveAuctionPage.tsx:507` | Admin inline button | 5s | 2 |
| LIV-049 | `src/pages/LiveAuctionPage.tsx:514` | Admin inline button | Sold | 4 |
| LIV-050 | `src/pages/LiveAuctionPage.tsx:521` | Admin inline button | Unsold | 6 |
| LIV-051 | `src/pages/LiveAuctionPage.tsx:532` | Admin inline button | Resume | 6 |
| LIV-052 | `src/pages/LiveAuctionPage.tsx:541` | Admin inline button | Next lot | 8 |
| LIV-053 | `src/pages/LiveAuctionPage.tsx:545` | Admin inline link | Full console → | 14 |
| LIV-054 | `src/pages/LiveAuctionPage.tsx:554` | Spectator banner text | Watching as a spectator. Team leaders can sign in to place live bids. | 69 |
| LIV-055 | `src/pages/LiveAuctionPage.tsx:557` | Spectator login button | Leader login | 12 |
| LIV-056 | `src/pages/LiveAuctionPage.tsx:568` | Empty stage heading (completed) | Auction Complete | 16 |
| LIV-057 | `src/pages/LiveAuctionPage.tsx:570` | Empty stage heading (cancelled) | Auction Cancelled | 17 |
| LIV-058 | `src/pages/LiveAuctionPage.tsx:572` | Empty stage heading (live) | Waiting for next lot | 20 |
| LIV-059 | `src/pages/LiveAuctionPage.tsx:573` | Empty stage heading (scheduled/draft) | Auction hasn’t started yet | 26 |
| LIV-060 | `src/pages/LiveAuctionPage.tsx:577` | Empty stage subtitle (completed) | Every lot has been closed. Explore final squads, top signings and export the CSV. | 80 |
| LIV-061 | `src/pages/LiveAuctionPage.tsx:579` | Empty stage subtitle (live) | The auction desk will open the next player shortly. | 51 |
| LIV-062 | `src/pages/LiveAuctionPage.tsx:580` | Empty stage subtitle (scheduled/draft) | An admin can start the live auction from the Admin Console. | 59 |
| LIV-063 | `src/pages/LiveAuctionPage.tsx:584` | Empty stage button (completed) | View results | 12 |
| LIV-064 | `src/pages/LiveAuctionPage.tsx:586` | Empty stage button (other) | Browse players | 14 |
| LIV-065 | `src/pages/LiveAuctionPage.tsx:589` | Empty stage admin button | Open Admin Console | 18 |
| LIV-066 | `src/pages/LiveAuctionPage.tsx:599` | Team budgets section heading | Team budgets | 12 |
| LIV-067 | `src/pages/LiveAuctionPage.tsx:601` | Team budgets link | Full squads → | 13 |
| LIV-068 | `src/pages/LiveAuctionPage.tsx:624` | Team card player count *(dynamic)* | {count}/{max} players | 21 |
| LIV-069 | `src/pages/LiveAuctionPage.tsx:626` | Leading team dot tooltip | Leading | 7 |
| LIV-070 | `src/pages/LiveAuctionPage.tsx:641` | Bid ladder heading | Bid ladder | 10 |
| LIV-071 | `src/pages/LiveAuctionPage.tsx:642` | Bid ladder count *(dynamic)* | {count} total | 13 |
| LIV-072 | `src/pages/LiveAuctionPage.tsx:646` | Bid ladder empty state | No bids on this lot yet. | 25 |
| LIV-073 | `src/pages/LiveAuctionPage.tsx:666` | Bid ladder fallback team name | Unknown | 7 |
| LIV-074 | `src/pages/LiveAuctionPage.tsx:684` | Up next heading | Up next | 7 |
| LIV-075 | `src/pages/LiveAuctionPage.tsx:685` | Up next link | Full pool → | 11 |
| LIV-076 | `src/pages/LiveAuctionPage.tsx:689` | Up next empty state | Queue is empty. | 15 |
| LIV-077 | `src/pages/LiveAuctionPage.tsx:709` | Live feed heading | Live feed | 9 |

---

## Teams (`src/pages/TeamsPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| TEM-001 | `src/pages/TeamsPage.tsx:32` | Loading state | Loading teams… | 14 |
| TEM-002 | `src/pages/TeamsPage.tsx:36` | Empty state title | No auction found | 16 |
| TEM-003 | `src/pages/TeamsPage.tsx:36` | Empty state description | Check back once the auction desk initializes the season. | 56 |
| TEM-004 | `src/pages/TeamsPage.tsx:48` | Page eyebrow | Franchises | 10 |
| TEM-005 | `src/pages/TeamsPage.tsx:49` | Page title | Teams & War Chests | 18 |
| TEM-006 | `src/pages/TeamsPage.tsx:50` | Page subtitle | Track every franchise budget, drafted squad, role coverage and remaining roster spots. | 84 |
| TEM-007 | `src/pages/TeamsPage.tsx:53` | Header button | Live Room | 9 |
| TEM-008 | `src/pages/TeamsPage.tsx:61` | Summary card 1 label | Active teams | 12 |
| TEM-009 | `src/pages/TeamsPage.tsx:61` | Summary card 1 sublabel *(dynamic)* | {totalTeams} total | 18 |
| TEM-010 | `src/pages/TeamsPage.tsx:62` | Summary card 2 label | Combined purse | 14 |
| TEM-011 | `src/pages/TeamsPage.tsx:62` | Summary card 2 sublabel | Season cap | 10 |
| TEM-012 | `src/pages/TeamsPage.tsx:63` | Summary card 3 label | Total spent | 11 |
| TEM-013 | `src/pages/TeamsPage.tsx:63` | Summary card 3 sublabel *(dynamic)* | {totalSigned} signings | 22 |
| TEM-014 | `src/pages/TeamsPage.tsx:64` | Summary card 4 label | Remaining purse | 15 |
| TEM-015 | `src/pages/TeamsPage.tsx:64` | Summary card 4 sublabel | Still available | 15 |
| TEM-016 | `src/pages/TeamsPage.tsx:108` | Team card squad count *(dynamic)* | {shortName} · Squad {count}/{max} (min {min}) | 45 |
| TEM-017 | `src/pages/TeamsPage.tsx:115` | Team card captain label *(dynamic)* | Captain (Player): {leaderNames} | 31 |
| TEM-018 | `src/pages/TeamsPage.tsx:123` | Team card remaining label | Left | 4 |
| TEM-019 | `src/pages/TeamsPage.tsx:130` | Team card spent label *(dynamic)* | Spent {amount} | 14 |
| TEM-020 | `src/pages/TeamsPage.tsx:131` | Team card percent used *(dynamic)* | {pct}% used | 10 |
| TEM-021 | `src/pages/TeamsPage.tsx:171` | Team card requirements met | Roster requirements met | 23 |
| TEM-022 | `src/pages/TeamsPage.tsx:174` | Team card action link | View squad → | 12 |
| TEM-023 | `src/pages/TeamsPage.tsx:186` | Modal subtitle *(dynamic)* | {remaining} remaining of {total} · {count}/{max} players | 53 |
| TEM-024 | `src/pages/TeamsPage.tsx:196` | Modal team code *(dynamic)* | Code: {shortName} | 17 |
| TEM-025 | `src/pages/TeamsPage.tsx:200` | Modal status badge | Ready for tournament | 20 |
| TEM-026 | `src/pages/TeamsPage.tsx:212` | Modal spent label | Spent | 5 |
| TEM-027 | `src/pages/TeamsPage.tsx:219` | Modal empty state title | No signings yet | 15 |
| TEM-028 | `src/pages/TeamsPage.tsx:220` | Modal empty state description *(dynamic)* | Players won by {teamName} during the live auction will appear here immediately. | 79 |
| TEM-029 | `src/pages/TeamsPage.tsx:235` | Modal leader fallback subtitle | Team Captain | 12 |
| TEM-030 | `src/pages/TeamsPage.tsx:238` | Modal leader badge | Leader · Player | 15 |
| TEM-031 | `src/pages/TeamsPage.tsx:257` | Modal player base price *(dynamic)* | Base {amount} | 13 |

---

## Players (`src/pages/PlayersPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| PLY-001 | `src/pages/PlayersPage.tsx:52` | Loading state | Loading player pool… | 20 |
| PLY-002 | `src/pages/PlayersPage.tsx:59` | Page eyebrow | Draft Pool | 10 |
| PLY-003 | `src/pages/PlayersPage.tsx:60` | Page title | Collegiate Players | 18 |
| PLY-004 | `src/pages/PlayersPage.tsx:61` | Page subtitle | Browse all registered prospects, check live lot status, base prices and final signings. | 85 |
| PLY-005 | `src/pages/PlayersPage.tsx:67` | Filter pill *(dynamic)* | All ({count}) | 13 |
| PLY-006 | `src/pages/PlayersPage.tsx:68` | Filter pill *(dynamic)* | In Queue ({count}) | 18 |
| PLY-007 | `src/pages/PlayersPage.tsx:69` | Filter pill *(dynamic)* | On Block ({count}) | 18 |
| PLY-008 | `src/pages/PlayersPage.tsx:70` | Filter pill *(dynamic)* | Sold ({count}) | 14 |
| PLY-009 | `src/pages/PlayersPage.tsx:71` | Filter pill *(dynamic)* | Unsold ({count}) | 16 |
| PLY-010 | `src/pages/PlayersPage.tsx:93` | Search input placeholder | Search IGN, name, college or rank… | 34 |
| PLY-011 | `src/pages/PlayersPage.tsx:99` | Role filter default option | All roles | 9 |
| PLY-012 | `src/pages/PlayersPage.tsx:105` | Sort dropdown option | Sort: Queue order | 17 |
| PLY-013 | `src/pages/PlayersPage.tsx:106` | Sort dropdown option | Sort: Highest base | 18 |
| PLY-014 | `src/pages/PlayersPage.tsx:107` | Sort dropdown option | Sort: Highest sold | 18 |
| PLY-015 | `src/pages/PlayersPage.tsx:108` | Sort dropdown option | Sort: IGN A–Z | 13 |
| PLY-016 | `src/pages/PlayersPage.tsx:115` | Empty state title | No matching players | 19 |
| PLY-017 | `src/pages/PlayersPage.tsx:116` | Empty state description | Try clearing your search or switching role and status filters. | 62 |
| PLY-018 | `src/pages/PlayersPage.tsx:149` | Player card stat badge *(dynamic)* | {acs} ACS | 9 |
| PLY-019 | `src/pages/PlayersPage.tsx:152` | Player card stat badge *(dynamic)* | {kd} KD | 7 |
| PLY-020 | `src/pages/PlayersPage.tsx:160` | Player card price label (sold) | Sold for | 8 |
| PLY-021 | `src/pages/PlayersPage.tsx:160` | Player card price label (other) | Base price | 10 |
| PLY-022 | `src/pages/PlayersPage.tsx:173` | Player card status text (active) | Live now | 8 |
| PLY-023 | `src/pages/PlayersPage.tsx:173` | Player card status text (unsold) | Unsold | 6 |
| PLY-024 | `src/pages/PlayersPage.tsx:173` | Player card status text (other) | Available | 9 |
| PLY-025 | `src/pages/PlayersPage.tsx:196` | Modal secondary role *(dynamic)* | Secondary: {role} | 17 |
| PLY-026 | `src/pages/PlayersPage.tsx:200` | Modal bio fallback | No scouting bio provided yet. | 29 |
| PLY-027 | `src/pages/PlayersPage.tsx:207` | Modal base price label | Base price | 10 |
| PLY-028 | `src/pages/PlayersPage.tsx:211` | Modal queue position label | Queue position | 14 |
| PLY-029 | `src/pages/PlayersPage.tsx:219` | Modal Valorant section heading | Valorant Profile | 16 |
| PLY-030 | `src/pages/PlayersPage.tsx:221` | Modal peak rank badge *(dynamic)* | Peak: {peakRank} | 16 |
| PLY-031 | `src/pages/PlayersPage.tsx:230` | Modal stats labels | ACS / K/D / HS% / Win% / ADR / KAST% | 36 |
| PLY-032 | `src/pages/PlayersPage.tsx:251` | Modal external link | View Tracker.gg Profile | 23 |
| PLY-033 | `src/pages/PlayersPage.tsx:263` | Modal sold banner label | Signed by | 9 |
| PLY-034 | `src/pages/PlayersPage.tsx:268` | Modal sold banner fee label | Fee | 3 |

---

## Results (`src/pages/ResultsPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| RES-001 | `src/pages/ResultsPage.tsx:58` | Loading state | Loading results… | 16 |
| RES-002 | `src/pages/ResultsPage.tsx:62` | Empty state (no auction) | No results yet | 14 |
| RES-003 | `src/pages/ResultsPage.tsx:69` | Page eyebrow *(dynamic)* | Season {season} Summary | 23 |
| RES-004 | `src/pages/ResultsPage.tsx:70` | Page title | Auction Results | 15 |
| RES-005 | `src/pages/ResultsPage.tsx:71` | Page subtitle | Final signings, team rosters, unsold pool and recent lot history. | 65 |
| RES-006 | `src/pages/ResultsPage.tsx:76` | Header action button | Export CSV | 10 |
| RES-007 | `src/pages/ResultsPage.tsx:84` | Highlight card 1 label | Total spent | 11 |
| RES-008 | `src/pages/ResultsPage.tsx:84` | Highlight card 1 sublabel *(dynamic)* | {soldCount} players sold | 24 |
| RES-009 | `src/pages/ResultsPage.tsx:85` | Highlight card 2 label | Average fee | 11 |
| RES-010 | `src/pages/ResultsPage.tsx:85` | Highlight card 2 sublabel | Across sold lots | 16 |
| RES-011 | `src/pages/ResultsPage.tsx:87` | Highlight card 3 label | Top signing | 11 |
| RES-012 | `src/pages/ResultsPage.tsx:89` | Highlight card 3 empty sublabel | No sales yet | 12 |
| RES-013 | `src/pages/ResultsPage.tsx:91` | Highlight card 4 label | Unsold pool | 11 |
| RES-014 | `src/pages/ResultsPage.tsx:91` | Highlight card 4 sublabel | Eligible for re-auction | 23 |
| RES-015 | `src/pages/ResultsPage.tsx:104` | Tab 1 *(dynamic)* | Top Signings ({count}) | 22 |
| RES-016 | `src/pages/ResultsPage.tsx:105` | Tab 2 *(dynamic)* | Final Squads ({count}) | 22 |
| RES-017 | `src/pages/ResultsPage.tsx:106` | Tab 3 *(dynamic)* | Unsold ({count}) | 16 |
| RES-018 | `src/pages/ResultsPage.tsx:107` | Tab 4 *(dynamic)* | Recent Lots ({count}) | 21 |
| RES-019 | `src/pages/ResultsPage.tsx:127` | Signings empty state title | No signings yet | 15 |
| RES-020 | `src/pages/ResultsPage.tsx:127` | Signings empty state description | Sold players will rank here automatically. | 42 |
| RES-021 | `src/pages/ResultsPage.tsx:157` | Signings row base price *(dynamic)* | Base {amount} | 13 |
| RES-022 | `src/pages/ResultsPage.tsx:180` | Squad card summary *(dynamic)* | {count} players · {spent} spent | 31 |
| RES-023 | `src/pages/ResultsPage.tsx:186` | Squad card remaining label | left | 4 |
| RES-024 | `src/pages/ResultsPage.tsx:196` | Squad card leader role | · Leader (Player) | 17 |
| RES-025 | `src/pages/ResultsPage.tsx:199` | Squad card leader badge | Captain | 7 |
| RES-026 | `src/pages/ResultsPage.tsx:203` | Squad card empty state | No players drafted yet. | 23 |
| RES-027 | `src/pages/ResultsPage.tsx:218` | Squad card complete status | Complete roster | 15 |
| RES-028 | `src/pages/ResultsPage.tsx:235` | Toast (roster copied) *(dynamic)* | Copied {shortName} roster | 25 |
| RES-029 | `src/pages/ResultsPage.tsx:240` | Squad card copy button | Copy / Copied | 13 |
| RES-030 | `src/pages/ResultsPage.tsx:250` | Unsold empty state title | No unsold players | 17 |
| RES-031 | `src/pages/ResultsPage.tsx:250` | Unsold empty state description | Every closed lot has found a team so far. | 41 |
| RES-032 | `src/pages/ResultsPage.tsx:261` | Unsold card base price *(dynamic)* | Base {amount} | 13 |
| RES-033 | `src/pages/ResultsPage.tsx:271` | Lots empty state title | No lots recorded yet | 20 |
| RES-034 | `src/pages/ResultsPage.tsx:287` | Lots row fallback player | Unknown player | 14 |
| RES-035 | `src/pages/ResultsPage.tsx:289` | Lots row bid count *(dynamic)* | {count} bid / {count} bids | 26 |

---

## Sign In (`src/pages/LoginPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| LOG-001 | `src/pages/LoginPage.tsx:33` | Validation error | Enter both email and password. | 30 |
| LOG-002 | `src/pages/LoginPage.tsx:41` | Toast (sign in success) *(dynamic)* | Signed in as {name} | 19 |
| LOG-003 | `src/pages/LoginPage.tsx:45` | Error fallback | Sign-in failed. | 15 |
| LOG-004 | `src/pages/LoginPage.tsx:57` | Signed-in view eyebrow | Signed in | 9 |
| LOG-005 | `src/pages/LoginPage.tsx:61` | Signed-in view subtitle (Admin) | Full auction desk access is active. | 34 |
| LOG-006 | `src/pages/LoginPage.tsx:62` | Signed-in view subtitle (Leader) *(dynamic)* | Team leader for {teamName}. | 27 |
| LOG-007 | `src/pages/LoginPage.tsx:67` | Signed-in primary button (Admin) | Open Admin Console | 18 |
| LOG-008 | `src/pages/LoginPage.tsx:67` | Signed-in primary button (Leader) | Go to Live Auction | 18 |
| LOG-009 | `src/pages/LoginPage.tsx:74` | Toast (sign out) | Signed out. | 11 |
| LOG-010 | `src/pages/LoginPage.tsx:77` | Signed-in secondary button | Sign out | 8 |
| LOG-011 | `src/pages/LoginPage.tsx:89` | Login card heading | Sign in to bid | 14 |
| LOG-012 | `src/pages/LoginPage.tsx:91` | Login card description | Team leaders sign in to place live bids from their franchise desk. Admins sign in to run the auction table. | 107 |
| LOG-013 | `src/pages/LoginPage.tsx:96` | Email field label | Email address | 13 |
| LOG-014 | `src/pages/LoginPage.tsx:103` | Email field placeholder | leader1@demo.local | 18 |
| LOG-015 | `src/pages/LoginPage.tsx:111` | Password field label | Password | 8 |
| LOG-016 | `src/pages/LoginPage.tsx:118` | Password field placeholder | Enter password | 14 |
| LOG-017 | `src/pages/LoginPage.tsx:127` | Submit button (idle) | Sign in | 7 |
| LOG-018 | `src/pages/LoginPage.tsx:127` | Submit button (busy) | Signing in… | 11 |
| LOG-019 | `src/pages/LoginPage.tsx:132` | Spectator prompt | Just watching? | 14 |
| LOG-020 | `src/pages/LoginPage.tsx:134` | Spectator link | Enter the live room as a spectator | 34 |
| LOG-021 | `src/pages/LoginPage.tsx:143` | Demo panel badge | Local demo accounts | 19 |
| LOG-022 | `src/pages/LoginPage.tsx:145` | Demo panel heading | One-click demo sign-in | 22 |
| LOG-023 | `src/pages/LoginPage.tsx:147` | Demo panel description | All state lives in your browser storage and syncs live across open tabs. Pick an account to test bidding or admin controls. | 127 |
| LOG-024 | `src/pages/LoginPage.tsx:153` | Demo leaders list heading | Team Leaders | 12 |
| LOG-025 | `src/pages/LoginPage.tsx:154` | Demo leaders note | Password required | 17 |
| LOG-026 | `src/pages/LoginPage.tsx:193` | Leader modal title *(dynamic)* | Sign in — {teamName} | 20 |
| LOG-027 | `src/pages/LoginPage.tsx:194` | Leader modal subtitle *(dynamic)* | Enter password for {email} | 26 |
| LOG-028 | `src/pages/LoginPage.tsx:202` | Leader modal validation error | Enter your leader password. | 27 |
| LOG-029 | `src/pages/LoginPage.tsx:210` | Leader modal toast *(dynamic)* | Signed in as {name} | 19 |
| LOG-030 | `src/pages/LoginPage.tsx:215` | Leader modal error fallback | Sign-in failed. | 15 |
| LOG-031 | `src/pages/LoginPage.tsx:223` | Leader modal password label | Password | 8 |
| LOG-032 | `src/pages/LoginPage.tsx:230` | Leader modal password placeholder | Enter password | 14 |
| LOG-033 | `src/pages/LoginPage.tsx:238` | Leader modal cancel button | Cancel | 6 |
| LOG-034 | `src/pages/LoginPage.tsx:241` | Leader modal submit button | Sign in / Signing in… | 21 |

---

## Admin (`src/pages/AdminPage.tsx` & `src/components/admin/*`)

### Admin Shell (`src/pages/AdminPage.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| ADM-001 | `src/pages/AdminPage.tsx:41` | Load error fallback | Could not load admin console. | 29 |
| ADM-002 | `src/pages/AdminPage.tsx:56` | Auth check loading | Checking access… | 16 |
| ADM-003 | `src/pages/AdminPage.tsx:65` | Access gate heading | Admin Access Required | 21 |
| ADM-004 | `src/pages/AdminPage.tsx:67` | Access gate description | Sign in with the Auction Admin account to manage live lots, players, teams, leaders, budgets and settings. | 107 |
| ADM-005 | `src/pages/AdminPage.tsx:71` | Access gate primary button | Admin Sign In | 13 |
| ADM-006 | `src/pages/AdminPage.tsx:73` | Access gate secondary button | Back to Live Room | 17 |
| ADM-007 | `src/pages/AdminPage.tsx:79` | Loading state | Loading admin console… | 22 |
| ADM-008 | `src/pages/AdminPage.tsx:84` | Error card title | Admin Console Error | 19 |
| ADM-009 | `src/pages/AdminPage.tsx:85` | Error card fallback | Could not load auction data. | 28 |
| ADM-010 | `src/pages/AdminPage.tsx:86` | Error card retry button | Retry | 5 |
| ADM-011 | `src/pages/AdminPage.tsx:95` | Page eyebrow | Auction Desk | 12 |
| ADM-012 | `src/pages/AdminPage.tsx:96` | Page title | Admin Console | 13 |
| ADM-013 | `src/pages/AdminPage.tsx:97` | Page subtitle | Full operational control over the live draft, player pool, franchises, leader accounts, ledger and rules. | 103 |
| ADM-014 | `src/pages/AdminPage.tsx:102` | Header button | Open Live Room | 14 |
| ADM-015 | `src/pages/AdminPage.tsx:105` | Header button | Lock / Sign Out | 15 |
| ADM-016 | `src/pages/AdminPage.tsx:18` | Admin tab 1 | Live Control | 12 |
| ADM-017 | `src/pages/AdminPage.tsx:19` | Admin tab 2 | Players & Pool | 14 |
| ADM-018 | `src/pages/AdminPage.tsx:20` | Admin tab 3 | Teams & Budgets | 15 |
| ADM-019 | `src/pages/AdminPage.tsx:21` | Admin tab 4 | Leaders | 7 |
| ADM-020 | `src/pages/AdminPage.tsx:22` | Admin tab 5 | Bids & Ledger | 13 |
| ADM-021 | `src/pages/AdminPage.tsx:23` | Admin tab 6 | Settings | 8 |

### Live Control Tab (`src/components/admin/LiveControlTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| ALC-001 | `src/components/admin/LiveControlTab.tsx:84` | Pool summary *(dynamic)* | {sold} sold · {pending} pending · {unsold} unsold | 47 |
| ALC-002 | `src/components/admin/LiveControlTab.tsx:102` | Lifecycle button (completed) | Restart Live | 12 |
| ALC-003 | `src/components/admin/LiveControlTab.tsx:112` | Lifecycle button (draft/scheduled) | Start Live | 10 |
| ALC-004 | `src/components/admin/LiveControlTab.tsx:123` | Lifecycle button (live) | Next Lot | 8 |
| ALC-005 | `src/components/admin/LiveControlTab.tsx:131` | Lifecycle button (live) | End Auction | 11 |
| ALC-006 | `src/components/admin/LiveControlTab.tsx:139` | Lifecycle button (live) | Cancel | 6 |
| ALC-007 | `src/components/admin/LiveControlTab.tsx:148` | Lifecycle button | Reset Demo | 10 |
| ALC-008 | `src/components/admin/LiveControlTab.tsx:157` | Panel heading | Active Lot Control | 18 |
| ALC-009 | `src/components/admin/LiveControlTab.tsx:167` | Lot badge *(dynamic)* | Lot #{lotNumber} | 16 |
| ALC-010 | `src/components/admin/LiveControlTab.tsx:173` | Base price label *(dynamic)* | Base price: {amount} | 20 |
| ALC-011 | `src/components/admin/LiveControlTab.tsx:177` | Clock label | Clock | 5 |
| ALC-012 | `src/components/admin/LiveControlTab.tsx:188` | Current bid label | Current bid | 11 |
| ALC-013 | `src/components/admin/LiveControlTab.tsx:190` | Current bid empty | No bids | 7 |
| ALC-014 | `src/components/admin/LiveControlTab.tsx:202` | Waiting bid text | Waiting for opening bid | 23 |
| ALC-015 | `src/components/admin/LiveControlTab.tsx:212` | Lot control button | Pause | 5 |
| ALC-016 | `src/components/admin/LiveControlTab.tsx:215` | Lot control button | +5s | 3 |
| ALC-017 | `src/components/admin/LiveControlTab.tsx:218` | Lot control button | +15s | 4 |
| ALC-018 | `src/components/admin/LiveControlTab.tsx:225` | Lot control button | Sell (Gavel) | 12 |
| ALC-019 | `src/components/admin/LiveControlTab.tsx:233` | Lot control button | Mark Unsold | 11 |
| ALC-020 | `src/components/admin/LiveControlTab.tsx:239` | Lot control button | Resume Clock | 12 |
| ALC-021 | `src/components/admin/LiveControlTab.tsx:249` | Proxy bid heading *(dynamic)* | Place bid on behalf of a team (min {minBid}) | 42 |
| ALC-022 | `src/components/admin/LiveControlTab.tsx:255` | Proxy team option *(dynamic)* | {shortName} — {remaining} left | 30 |
| ALC-023 | `src/components/admin/LiveControlTab.tsx:262` | Proxy amount placeholder *(dynamic)* | Amount ({minBid}) | 17 |
| ALC-024 | `src/components/admin/LiveControlTab.tsx:269` | Proxy reason placeholder | Reason (optional) | 17 |
| ALC-025 | `src/components/admin/LiveControlTab.tsx:275` | Proxy submit button | Place Desk Bid | 14 |
| ALC-026 | `src/components/admin/LiveControlTab.tsx:284` | Lot bids heading *(dynamic)* | Lot bids ({count}) | 18 |
| ALC-027 | `src/components/admin/LiveControlTab.tsx:290` | Void reason placeholder | Void reason… | 12 |
| ALC-028 | `src/components/admin/LiveControlTab.tsx:298` | Lot bids empty state | No bids yet on this lot. | 25 |
| ALC-029 | `src/components/admin/LiveControlTab.tsx:332` | Void bid button | Void | 4 |
| ALC-030 | `src/components/admin/LiveControlTab.tsx:346` | No active lot heading | No lot currently open | 21 |
| ALC-031 | `src/components/admin/LiveControlTab.tsx:347` | No active lot description | Start the auction or pick a pending player on the right to open them immediately. | 81 |
| ALC-032 | `src/components/admin/LiveControlTab.tsx:356` | Queue panel heading | Open Specific Player | 20 |
| ALC-033 | `src/components/admin/LiveControlTab.tsx:358` | Queue count *(dynamic)* | {count} queued | 14 |
| ALC-034 | `src/components/admin/LiveControlTab.tsx:364` | Queue search placeholder | Filter pending players… | 23 |
| ALC-035 | `src/components/admin/LiveControlTab.tsx:387` | Queue item button | Open | 4 |
| ALC-036 | `src/components/admin/LiveControlTab.tsx:392` | Queue empty state | No pending players match. | 25 |
| ALC-037 | `src/components/admin/LiveControlTab.tsx:401` | Confirm dialog title | End auction? | 12 |
| ALC-038 | `src/components/admin/LiveControlTab.tsx:410` | Confirm dialog body | Any open lot will be cancelled and marked unsold. The auction status will become completed. | 89 |
| ALC-039 | `src/components/admin/LiveControlTab.tsx:416` | Confirm dialog title | Cancel auction? | 15 |
| ALC-040 | `src/components/admin/LiveControlTab.tsx:425` | Confirm dialog body | Any open lot will return to pending status and bidding will halt. | 67 |
| ALC-041 | `src/components/admin/LiveControlTab.tsx:431` | Confirm dialog title | Reset all auction results? | 26 |
| ALC-042 | `src/components/admin/LiveControlTab.tsx:440` | Confirm dialog body | All lots, bids and transactions will be cleared, every player returns to pending, and every team gets its full starting budget back. | 137 |
| ALC-043 | `src/components/admin/LiveControlTab.tsx:61` | Toasts (success/error) | Auction reset and restarted live! / Auction started live! / Advanced to next lot / Lot paused / Added 5s / Added 15s / Sold with the gavel! / Marked unsold / Lot resumed / Leading bid voided / Auction ended / Auction cancelled / Auction reset to starting state / Select a team. / Action failed. | — |

### Players & Pool Tab (`src/components/admin/PlayersTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| APL-001 | `src/components/admin/PlayersTab.tsx:212` | Search placeholder | Search players… | 15 |
| APL-002 | `src/components/admin/PlayersTab.tsx:215` | Status filter options | All ({count}) / Pending / Active / Sold / Unsold / Withdrawn | 59 |
| APL-003 | `src/components/admin/PlayersTab.tsx:224` | Toolbar button | Randomize | 9 |
| APL-004 | `src/components/admin/PlayersTab.tsx:227` | Toolbar button | Import CSV | 10 |
| APL-005 | `src/components/admin/PlayersTab.tsx:230` | Toolbar button | Clear All | 9 |
| APL-006 | `src/components/admin/PlayersTab.tsx:233` | Toolbar button | Add Player | 10 |
| APL-007 | `src/components/admin/PlayersTab.tsx:242` | Table headers | # / Player / Role / Rank / Valo Stats / Base / Status / Team / Fee / Actions | 77 |
| APL-008 | `src/components/admin/PlayersTab.tsx:257` | Table empty state | No players match the current filter. | 36 |
| APL-009 | `src/components/admin/PlayersTab.tsx:321` | Row button tooltips | Move earlier in queue / Move later in queue / Withdraw from queue / Return to pending queue / Manually assign to team / Edit player / Delete player | 145 |
| APL-010 | `src/components/admin/PlayersTab.tsx:417` | Modal title | Add Player / Edit Player | 24 |
| APL-011 | `src/components/admin/PlayersTab.tsx:425` | Photo section label | Player Photo | 12 |
| APL-012 | `src/components/admin/PlayersTab.tsx:429` | Photo URL placeholder | Paste photo URL (https://…) | 27 |
| APL-013 | `src/components/admin/PlayersTab.tsx:434` | Photo upload button | Upload Image | 12 |
| APL-014 | `src/components/admin/PlayersTab.tsx:439` | Photo clear button | Clear | 5 |
| APL-015 | `src/components/admin/PlayersTab.tsx:447` | Form labels | IGN / Riot ID * / Full Name * / College / Current Rank / Peak Rank / Main Agents (comma-separated) / Primary Role / Secondary Role / Base Price ({currency}) / Tracker.gg URL | 173 |
| APL-016 | `src/components/admin/PlayersTab.tsx:474` | Form placeholders | e.g. Radiant / Jett, Raze, Omen / https://tracker.gg/valorant/profile/… | 70 |
| APL-017 | `src/components/admin/PlayersTab.tsx:504` | Rank price helper *(dynamic)* | Use rank price ({amount}) | 25 |
| APL-018 | `src/components/admin/PlayersTab.tsx:529` | Stats section heading | Valorant Stats | 14 |
| APL-019 | `src/components/admin/PlayersTab.tsx:532` | Stats field labels | ACS / K/D / HS % / Win % / ADR / KAST % / Matches / Lot Order | 59 |
| APL-020 | `src/components/admin/PlayersTab.tsx:568` | Contact & bio labels | Contact Email / Contact Phone / Bio / Scouting notes | 52 |
| APL-021 | `src/components/admin/PlayersTab.tsx:581` | Modal footer buttons | Cancel / Save Player / Saving… | 30 |
| APL-022 | `src/components/admin/PlayersTab.tsx:590` | CSV modal title | Import Valorant Players from CSV | 32 |
| APL-023 | `src/components/admin/PlayersTab.tsx:591` | CSV modal subtitle | Upload a .csv file or paste rows. Supports full_name, ign, college, role, secondary_role, rank, peak_rank, main_agents, acs, kd, hs_pct, win_pct, adr, kast_pct, matches, base_price, photo_url, tracker_url, bio, contact_email, contact_phone. | 237 |
| APL-024 | `src/components/admin/PlayersTab.tsx:601` | CSV modal buttons | Upload .csv file / Download Template CSV / Import {count} Player(s) | 68 |
| APL-025 | `src/components/admin/PlayersTab.tsx:672` | Assign modal title *(dynamic)* | Assign {ign} | 12 |
| APL-026 | `src/components/admin/PlayersTab.tsx:673` | Assign modal subtitle | Assign directly to a team outside the live timer. Budget will be deducted and logged. | 85 |
| APL-027 | `src/components/admin/PlayersTab.tsx:693` | Assign modal labels & placeholder | Team / Sale Price / Reason * / e.g. Direct replacement signing / Assign Player | 78 |
| APL-028 | `src/components/admin/PlayersTab.tsx:715` | Delete confirm title *(dynamic)* | Delete {ign}? | 13 |
| APL-029 | `src/components/admin/PlayersTab.tsx:724` | Delete confirm body | Players with existing lot history cannot be deleted. | 52 |
| APL-030 | `src/components/admin/PlayersTab.tsx:731` | Clear all confirm title | Clear all players? | 18 |
| APL-031 | `src/components/admin/PlayersTab.tsx:741` | Clear all confirm body *(dynamic)* | This will permanently remove all {count} player(s) from the pool and reset any active lots, bids, and team budgets. | 118 |

### Teams & Budgets Tab (`src/components/admin/TeamsTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| ATM-001 | `src/components/admin/TeamsTab.tsx:143` | Header summary *(dynamic)* | {count} franchises · manage budgets, colors, squad caps and roster overrides. | 78 |
| ATM-002 | `src/components/admin/TeamsTab.tsx:146` | Primary button | Add Team | 8 |
| ATM-003 | `src/components/admin/TeamsTab.tsx:164` | Team card subtitle *(dynamic)* | {shortName} · Order #{sortOrder} · {squadCount} players signed | 62 |
| ATM-004 | `src/components/admin/TeamsTab.tsx:179` | Team card buttons | Upload PNG / Adjust Budget / Edit / Delete | 41 |
| ATM-005 | `src/components/admin/TeamsTab.tsx:215` | Modal title | Create Team / Edit Team | 23 |
| ATM-006 | `src/components/admin/TeamsTab.tsx:219` | Modal form labels | Team Name * / Short Code * / Primary Color / Text Color / Budget Cap ({currency}) / Sort Order / Min Squad Override / Max Squad Override / Team Logo (PNG / URL) / Active franchise (allowed to bid) | 197 |
| ATM-007 | `src/components/admin/TeamsTab.tsx:244` | Modal placeholders | Default / Paste logo URL (https://…) | 37 |
| ATM-008 | `src/components/admin/TeamsTab.tsx:296` | Modal submit button | Save Team / Saving… | 19 |
| ATM-009 | `src/components/admin/TeamsTab.tsx:304` | Budget modal title *(dynamic)* | Adjust {teamName} Budget | 24 |
| ATM-010 | `src/components/admin/TeamsTab.tsx:305` | Budget modal subtitle *(dynamic)* | Current remaining: {remaining}. Use negative numbers to deduct. | 63 |
| ATM-011 | `src/components/admin/TeamsTab.tsx:325` | Budget modal fields & placeholder | Delta (+ to credit, − to debit) / Reason * / e.g. Sponsor bonus / penalty / Apply Adjustment | 91 |
| ATM-012 | `src/components/admin/TeamsTab.tsx:339` | Delete confirm title *(dynamic)* | Delete {teamName}? | 18 |
| ATM-013 | `src/components/admin/TeamsTab.tsx:348` | Delete confirm body | Teams with auction history cannot be deleted — edit and deactivate them instead. | 81 |

### Leaders Tab (`src/components/admin/LeadersTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| ALD-001 | `src/components/admin/LeadersTab.tsx:144` | Header summary *(dynamic)* | {count} team leader accounts · assign franchises, update email/password, add photos, or suspend access. | 101 |
| ALD-002 | `src/components/admin/LeadersTab.tsx:147` | Toolbar buttons | Import CSV / Clear All / Add Leader | 35 |
| ALD-003 | `src/components/admin/LeadersTab.tsx:163` | Table headers | Leader / Email / Team / College / Status / Actions | 50 |
| ALD-004 | `src/components/admin/LeadersTab.tsx:174` | Table empty state | No leader accounts yet. | 24 |
| ALD-005 | `src/components/admin/LeadersTab.tsx:199` | Unassigned team label | Unassigned | 10 |
| ALD-006 | `src/components/admin/LeadersTab.tsx:210` | Row button tooltips | Edit leader / Delete leader | 27 |
| ALD-007 | `src/components/admin/LeadersTab.tsx:229` | Modal title | Add Leader / Edit Leader | 24 |
| ALD-008 | `src/components/admin/LeadersTab.tsx:234` | Modal labels | Leader Photo / Display Name * / Email * / Phone / College / Assigned Team / Status / Temporary Password * (min 6 chars) / New Password (optional, min 6 chars) | 158 |
| ALD-009 | `src/components/admin/LeadersTab.tsx:237` | Modal placeholders | Paste photo URL (https://…) / Leave blank to keep existing password / Enter password | 83 |
| ALD-010 | `src/components/admin/LeadersTab.tsx:290` | Status dropdown options | Active / Invited / Suspended | 26 |
| ALD-011 | `src/components/admin/LeadersTab.tsx:308` | Modal submit button | Save Leader / Saving… | 21 |
| ALD-012 | `src/components/admin/LeadersTab.tsx:316` | CSV modal title | Import Leaders from CSV | 23 |
| ALD-013 | `src/components/admin/LeadersTab.tsx:317` | CSV modal subtitle | Upload a .csv file or paste rows. Supports display_name, email, phone, college, team (name or short code), status, password, photo_url. | 136 |
| ALD-014 | `src/components/admin/LeadersTab.tsx:384` | Delete confirm title *(dynamic)* | Delete {displayName}? | 21 |
| ALD-015 | `src/components/admin/LeadersTab.tsx:393` | Delete confirm body | Leaders with bid history cannot be deleted — suspend them instead. | 67 |
| ALD-016 | `src/components/admin/LeadersTab.tsx:399` | Clear all confirm title | Clear all leaders? | 18 |
| ALD-017 | `src/components/admin/LeadersTab.tsx:409` | Clear all confirm body *(dynamic)* | This will permanently remove all {count} leader account(s) and revoke their login access. | 91 |

### Bids & Ledger Tab (`src/components/admin/LedgerTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| ALG-001 | `src/components/admin/LedgerTab.tsx:40` | Subtabs *(dynamic)* | Bids ({count}) / Ledger ({count}) / Audit Log ({count}) | 52 |
| ALG-002 | `src/components/admin/LedgerTab.tsx:64` | Bids table headers | Time / Lot / Player / Team / Placed by / Amount / Status / Action | 66 |
| ALG-003 | `src/components/admin/LedgerTab.tsx:104` | Bids row action button | Void | 4 |
| ALG-004 | `src/components/admin/LedgerTab.tsx:122` | Ledger table headers | Time / Team / Type / Description / Delta / After / Action | 58 |
| ALG-005 | `src/components/admin/LedgerTab.tsx:154` | Ledger row action / badge | Reverse / Reversed | 18 |
| ALG-006 | `src/components/admin/LedgerTab.tsx:171` | Audit log actor prefix *(dynamic)* | by {actorName} | 14 |
| ALG-007 | `src/components/admin/LedgerTab.tsx:182` | Void modal title | Void leading bid | 16 |
| ALG-008 | `src/components/admin/LedgerTab.tsx:200` | Void modal body *(dynamic)* | Voiding this {amount} bid will revert the lot to the previous highest valid bid. | 80 |
| ALG-009 | `src/components/admin/LedgerTab.tsx:202` | Void modal placeholder | Reason for voiding… | 19 |
| ALG-010 | `src/components/admin/LedgerTab.tsx:210` | Reverse modal title | Reverse ledger entry | 20 |
| ALG-011 | `src/components/admin/LedgerTab.tsx:228` | Reverse modal body *(dynamic)* | Reversing {description} will refund/restore the team budget and return any sold player to the unsold pool. | 106 |
| ALG-012 | `src/components/admin/LedgerTab.tsx:230` | Reverse modal placeholder | Required reason… | 16 |

### Settings Tab (`src/components/admin/SettingsTab.tsx`)

| ID | File & Line | Where It Appears | Current Text | Character Count |
| --- | --- | --- | --- | ---: |
| AST-001 | `src/components/admin/SettingsTab.tsx:106` | Section 1 heading | Event Identity | 14 |
| AST-002 | `src/components/admin/SettingsTab.tsx:109` | Section 1 labels | Auction Name / Subtitle / Venue / Season / Description | 53 |
| AST-003 | `src/components/admin/SettingsTab.tsx:133` | Section 2 heading | Budgets & Countdown Rules | 25 |
| AST-004 | `src/components/admin/SettingsTab.tsx:136` | Section 2 labels | Currency Symbol / Default Team Budget / Min Squad Size / Max Squad Size / Lot Timer (s) / Bid Extension (s) / Late Window (s) / Late Extension (s) / Sold Display (s) / Unsold Display (s) | 184 |
| AST-005 | `src/components/admin/SettingsTab.tsx:180` | Section 2 checkboxes | Allow team leaders to place live bids / Auto-advance to next lot after sold/unsold banner | 87 |
| AST-006 | `src/components/admin/SettingsTab.tsx:192` | Section 3 heading & button | Bid Increment Tiers / Add Tier | 30 |
| AST-007 | `src/components/admin/SettingsTab.tsx:204` | Section 3 labels | From Amount / Increment | 23 |
| AST-008 | `src/components/admin/SettingsTab.tsx:225` | Section 4 heading | Squad Role Limits | 17 |
| AST-009 | `src/components/admin/SettingsTab.tsx:287` | Section 4 labels | Min / Max (blank = ∞) | 21 |
| AST-010 | `src/components/admin/SettingsTab.tsx:303` | Section 5 heading | Valorant Rank Base Prices | 25 |
| AST-011 | `src/components/admin/SettingsTab.tsx:305` | Section 5 subtitle *(dynamic)* | Default base price ({currency}) assigned when adding or importing players by rank. | 83 |
| AST-012 | `src/components/admin/SettingsTab.tsx:314` | Section 5 buttons | Reset Defaults / Apply to Pending Pool | 38 |
| AST-013 | `src/components/admin/SettingsTab.tsx:370` | Submit button | Save Settings / Saving… | 23 |
| AST-014 | `src/components/admin/SettingsTab.tsx:378` | Section 6 heading | Admin Security | 14 |
| AST-015 | `src/components/admin/SettingsTab.tsx:381` | Section 6 description | Change the Admin Console password (minimum 8 characters). Changing it invalidates other active admin sessions. | 109 |
| AST-016 | `src/components/admin/SettingsTab.tsx:385` | Section 6 labels | Current Password / New Password / Confirm New Password | 52 |
| AST-017 | `src/components/admin/SettingsTab.tsx:403` | Section 6 button | Update Admin Password / Updating… | 33 |
| AST-018 | `src/components/admin/SettingsTab.tsx:31` | Settings toasts | Auction settings saved / Saved rank prices and updated {count} pool player(s) / New password must be at least 8 characters. / New passwords do not match. / Admin password updated | — |
