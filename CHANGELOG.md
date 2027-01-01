# Changelog

Follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

- 2027-01-01 (`ui`): **Three videos take turns behind the login**: the guayacán, the app
  on a desk registering a payment and Medellín at dusk. Each plays its 8-second loop twice
  and dissolves into the next in 2 seconds. Only one plays at a time, and each downloads
  halfway through the turn before its own, so a quick visit still downloads one. Phones,
  reduced motion and data saving keep the photo.
- 2027-01-01 (`fix`): **The dashboard keeps its right margin on narrow phones.** The chart
  and the tables below the figures ran up to the edge of the screen. The walkthrough now
  checks it at three phone widths.
- 2026-12-30 (`feat`): **English on its own for browsers in English.** Everyone else
  starts in Spanish. The button and `?lang=` links still win, and are remembered.
- 2026-12-30 (`feat`): **Spanish and English.** A round button at the top right of the
  login and of every page changes the whole app, history and lease document included, and
  the browser remembers it. A link ending in `?lang=en` opens in English. It takes the
  place of the video's pause button, which is gone, along with the closing line of the
  login.
- 2026-12-30 (`security`): **Reviewed against the OWASP Top 10 of 2025**, with a script
  that attacks a running copy (`npm run attack`). Four things it found are fixed:
  scripts injected into a page are now blocked by a one-time nonce, a whole IPv6 network
  counts as one visitor, resetting the demo shares the limit of opening it, and an odd
  filter name in the address no longer breaks the contracts page. Malformed requests get
  an answer instead of an error page, and the unused image optimizer is closed. Copies
  opened before a change in the tables close on their own instead of failing.
- 2026-12-30 (`test`): **The walkthrough leaves out the login video.** Over the internet
  its download kept the network busy and the first page never counted as loaded.
- 2026-12-30 (`ui`): **A new login.** A guayacán in bloom over Medellín, on video,
  dissolves into the white panel, with the headline in translucent letters over it.
  Phones, reduced motion and data saving get the photo and never download the video,
  and a button pauses it. The drawn hillside is gone.
- 2026-12-30 (`fix`): **Plain http moves to https**, so no visit travels unencrypted. The
  content policy also lets Cloudflare's visit counter load instead of leaving errors
  in the console.
- 2026-12-30 (`ui`): **The logo.** The "y" of Guayacán is the trunk and the crown
  blooms above it. The browser tab carries the same letter on its own.
- 2026-12-30 (`feat`): **Ready to publish.** `scripts/deploy.sh` and
  `ecosystem.config.cjs` (staged build, swap, health check, rollback), and
  the author's name and LinkedIn on the "Cómo está hecho" page.
- 2026-12-29 (`feat`): **First version.** Façade login with "Vista previa", one private
  database per visitor, contracts with move-in, renewal, notice and move-out, EPM bill
  reader and split per unit, meter readings, collections, tenants, properties, roles,
  activity log, and a page in Spanish and English on how it is built.
