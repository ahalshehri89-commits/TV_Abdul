# TV_Abdul: Architecture And Engineering Notes

How the app is built, the Samsung TV rules it depends on, and what has and has not been verified on the TV.

---

## 1. Project Overview & Identity
* **Application Name:** `TV_Abdul`
* **Application ID:** `Abdul00101.TVAbdul`
* **Package ID:** `Abdul00101`
* **Target Hardware:** Samsung Q60CA 65" (`QA65Q60CAUXSA`, 2023 QLED; the TV reports Tizen 9.0 with a Chromium 120 web engine as of November 2026)
* **Resolution:** 1920x1080 (1080p Full HD UI canvas with hardware upscaling)
* **GitHub Repository:** [https://github.com/ahalshehri89-commits/TV_Abdul](https://github.com/ahalshehri89-commits/TV_Abdul)

---

## 2. Samsung Smart TV Critical Engineering Rules

### A. AVPlay Hardware Video Acceleration (`webapis.avplay`)
1. **Underlying Video Plane:** AVPlay outputs video onto a native hardware graphics plane positioned *behind* the WebKit web layout.
2. **Transparency Requirement:** During video playback, `html`, `body`, `#root`, and `.tv-player-view` **must** have:
   ```css
   background: transparent !important;
   background-color: transparent !important;
   ```
   Any opaque background element will cause **audio-only playback with a black screen**.
3. **Display Rectangle & Aspect Ratio:**
   * **Do NOT use:** `PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO` on Tizen 7.0 (it can collapse the display rectangle to 0x0 or 1x1 pixels).
   * **Always use:**
     ```javascript
     webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
     webapis.avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX');
     ```
4. **Permissions:** Both `config.xml` and `public/config.xml` must declare:
   ```xml
   <tizen:privilege name="http://developer.samsung.com/privilege/avplay"/>
   <tizen:privilege name="http://developer.samsung.com/privilege/network.public"/>
   <tizen:privilege name="http://tizen.org/privilege/internet"/>
   <tizen:privilege name="http://tizen.org/privilege/tv.inputdevice"/>
   <tizen:privilege name="http://tizen.org/privilege/tv.window"/>
   ```
5. **DOM Object Surface:** The native player surface `<object id="av-player" type="application/avplayer">` must be mounted in the DOM with `isAVPlay` evaluated synchronously from `Boolean(window.webapis && window.webapis.avplay)`.

---

## 3. Remote Control Navigation Architecture (`spatialNav.js`)
* **TV Layout Zones:**
  * `header`: Country filter button, Favorites, Search, Settings.
  * `categories`: Category pills (All Channels, Arabic, Favorites, News, Sports, etc.).
  * `grid`: 5-column channel grid.
  * `modal`: Country modal (3-column grid) & Search/Settings modals.
* **Deterministic D-Pad Movement:**
  * `RIGHT`: `idx + 1` (strictly next channel card).
  * `LEFT`: `idx - 1` (strictly previous channel card).
  * `DOWN`: `idx + 5` (next row down). Approaching bottom emits `onLoadMore` to append 60 cards.
  * `UP`: `idx - 5` (row above). Transitions to Category pills **only** if on the top row (`idx < 5`).
* **In-Player Remote Controls:**
  * `◄` / `►` (Left/Right): Switches between multi-stream sources (e.g. `Source 1 of 4` to `Source 2 of 4`).
  * `▲` / `▼` (Up/Down / ChUp/ChDown): Changes to next/previous channel.
  * `OK` / `Enter`: If OSD is open, toggles Favorite.
  * `Info` / `Color Keys` (Red/Yellow): Toggles Favorite at any time.
  * `Back`: Returns to channel guide.

---

## 4. Catalog & Streaming Architecture
* **Total Channels:** 4,314 verified global channels across 153 countries in `src/data/seedChannels.json`.
* **Arabic Focus:** 274 Arabic channels across Saudi Arabia (48), UAE (32), Lebanon (30), Egypt (14), Qatar, Kuwait, etc.
* **Infinite Batching:** Initial render is 60 cards. Increments by 60 on scroll, keeping DOM node count under ~600 elements for constant 60fps on TV hardware.
* **Cloud Sync (`channelSyncService.js`):**
  * Auto-syncs in the background 5 seconds after TV boot from IPTV-org CDN.
  * Persists updates to IndexedDB (`TV_Abdul_Cache`).
  * Manual sync trigger available in Settings modal.

---

## 5. Build, Package & Deployment Workflow

```bash
# 1. Run unit tests
npm test

# 2. Compile Vite production bundle
npm run build

# 3. Package signed Tizen WGT with profile TV_Abdul
./tools/data/tools/ide/bin/tizen.sh package -t wgt -s TV_Abdul -- "$PWD/dist"

# 4. Connect TV over local Wi-Fi / Ethernet
./tools/data/tools/sdb connect <TV_IP>:26101

# 5. Install WGT to Samsung TV
./tools/data/tools/ide/bin/tizen.sh install -s <TV_IP>:26101 -n TV_Abdul.wgt -- "$PWD/dist"

# 6. Launch on TV
./tools/data/tools/sdb -s <TV_IP>:26101 shell 0 execute Abdul00101.TVAbdul
```

---

## 6. What Is Verified In v2.1 (12 November 2026)

Everything below was either measured on the TV or is covered by unit tests; items that are
not yet proven on the TV say so.

### Works, checked on the TV
* **Live TV:** 4,300+ channels, AVPlay playback, favourites, country filter, background sync.
* **In-app YouTube playback:** videos and playlists play inside the app at up to 1080p, through
  the hosted page `hosted/yt.html` (served by GitHub Pages from the `gh-pages` branch).
  YouTube rejects embeds from the packaged app's own `file://` origin with error 153, which is
  why the hosted page exists. Playlists must be embedded through `embed/videoseries`; an empty
  player never becomes ready on the TV.
* **Hand-off to the YouTube app:** automatic when a title cannot be embedded (errors 101/150,
  page unreachable, no start in 12 s) and manual with the Red key. The TV accepts the deep-link
  launch (`PAYLOAD` = `{"values":"v=<id>"}`); whether YouTube lands on the video still has to be
  confirmed by eye.
* **Direct-file playback:** Internet Archive films play through AVPlay with a known duration.
* **Data downloads:** catalog (about 6,100 titles from owner channels and Internet Archive),
  programme guide (94 channels) and football fixtures all load on the TV.

### Added on 8 December 2026 (unit-tested and checked in a desktop browser, not yet on the TV)
* **Arabic interface:** `src/i18n.js` holds every label in English and Arabic (`t('key')`), and a
  test keeps the two in step. Arabic sets `dir="rtl"`; `spatialNav` swaps Left/Right inside
  right-to-left areas. The Sports screen is marked `dir="ltr"` and keeps its own bilingual labels.
  `?lang=ar` in the address forces a language for one page load (layout checks).
* **YouTube open-in setting:** Movies & Series titles open in the TV's YouTube app by default
  (`settings.youtubeOpenIn = 'app'`), because owner channels carry long adverts in the embedded
  player. Details (Info key on any card) offer the other choice. Whether the YouTube app lands
  on the chosen video is still unconfirmed on the TV; if it lands on its home screen, switch the
  setting to TV_Abdul.
* **Continue watching:** `storageService.recordVodOpened` keeps the last 40 titles opened, with
  resume position (films) or episode (series).
* **Episode picker:** in the embedded player, Down opens the series' episodes (the hosted page
  sends their ids once and accepts `playAt`).
* **Number keys:** typing a channel number tunes it after 1.5 seconds, in the guide and the player.
* **Failing channels:** three failures at least 30 minutes apart, with no success in between,
  hide a live channel (`freetv:channel_health`); Favourites and Recently Watched still show it.
* **Network folders:** `scripts/media-server/serve-folder.js` shares one folder read-only (no
  dependencies; range requests for seeking; refuses paths outside the folder, including through
  symbolic links). My Files lists saved servers next to USB drives (`freetv:network_folders`).
  Anyone on the home network can read the shared folder while the server runs.

### Built and unit-tested, not yet proven on the TV
* **My Files (USB):** folder browser, video playback with seek/resume, `.srt` subtitles
  (UTF-8, UTF-16, Windows-1256), embedded subtitle/audio track switching, picture viewer.
  The TV accepted the `filesystem.read` and `externalstorage` privileges and lists its
  storages, but no USB drive was connected during development.
* **M3U playlist loader:** Settings -> My Playlists. A playlist is only saved after it downloads
  and contains channels; its channels appear under the "My Playlists" category.
* **Quad view:** unchanged from v2.0 and never tested on the TV. It decodes in software.

* **Private sports-channels playlist:** Sports screen -> "My sports channels". One M3U
  address, entered on the TV (stored in localStorage key `freetv:sports_playlists`) or set at
  build time as `VITE_SPORTS_PLAYLIST_URL` in `.env.local`; the TV entry wins. Only live
  channels are kept (provider `/movie/` and `/series/` entries are dropped), the channels stay
  on the Sports screen (they are not merged into Live TV), and Channel Up/Down zaps within the
  list. The address is never logged or shown in full (`describePlaylistUrl`). Not yet tested
  on the TV: whether a given provider's server answers the TV's request.
* **Sports channels list (`sportsChannelService.js`):** the Sports screen's channel grid is
  built by merging three sources, deduplicated by normalised name with the private playlist
  winning any clash: (1) the user's private playlist (tagged `paid`, "your playlist"),
  (2) the public sports feed synced on-device from iptv-org (`channelSyncService`, category
  `sports`, ~500 free channels), and (3) a curated seed of known-good free channels
  (`src/data/sportsChannels.json`). Each channel carries a sport group: the playlist's
  `group-title` when present, otherwise a group derived from the name (Football, Tennis,
  Motorsport, Combat, Golf, Basketball, Ice Hockey, …). The list is loaded at boot and on the
  Sports screen, cached, and refreshed with the on-screen Refresh button. A settings line shows
  the count per source.
* **Match-to-channel linking (`match.watch`):** each fixture is best-effort linked to the
  channel that carries its league (or a team) via `sportsService.resolveWatchChannel`, using
  per-league name hints. A linked match shows a "Watch on [channel]" button that tunes to it;
  unmatched matches stay information-only.

### Data pipeline
* `.github/workflows/data.yml` runs daily (from the default branch only) and publishes
  `data/catalog.json` and `data/epg.json` to the `gh-pages` branch.
* `scripts/catalog/` builds the catalog: Internet Archive (no key) and the approved YouTube
  owner channels in `scripts/catalog/channels.json` (needs the `YOUTUBE_API_KEY` repository
  secret; without it only the Internet Archive part is built).
* `scripts/epg/` builds the guide from public XMLTV feeds (`scripts/epg/feeds.json`). Channels
  are matched to the app's list by exact normalised name; unmatched channels get no guide.
* Sports fixtures come straight from TheSportsDB on the TV. The shared test key works with
  tight limits; set `VITE_SPORTS_API_KEY` in `.env.local` for your own key.

### Known gaps
* Owner-channel titles carry long YouTube adverts in the in-app player (55 seconds and more
  were measured). The player labels them and offers the Red key to open the YouTube app.
* The classic Adel Imam plays are not on any approved owner channel, so they are not listed.
* The network-folder source for My Files is not built.
* Match-to-channel linking is best-effort: a fixture only shows a "Watch" button when a
  channel name/group matches the league's hints. The public sports feed (iptv-org) is free and
  public; paid channels appear only when the user adds their own private playlist.

### Development aids (`scripts/dev/`)
* `deploy-tv.sh <TV_IP> [debug]` builds, signs, installs and launches the app.
* `tv-log-server.js <file>` collects console output from a debug build (one-way; it never
  sends anything to the TV). `sdb shell 0 debug` does not work on this TV.
