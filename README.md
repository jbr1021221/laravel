# threwbew.com

Static countdown site for [threwbew.com](https://threwbew.com), built with plain HTML, CSS and JavaScript. There is no build step.

## Structure

```
index.html      Countdown page
end.html        Post-countdown page
site-privacy.html  Privacy page for this site, with the visit opt-out
my-device.html  Marks a browser as the owner's (not linked anywhere)
privacy.html    Privacy page for a different app, Reel Link Viewer
CNAME           Custom domain for GitHub Pages
assets/css/     styles.css, and ramadan.css (loaded by script.js during Ramadan)
assets/js/      site-config.js (dates and Worker URL), i18n.js (English and Bangla text),
                site-common.js (visits and form), script.js (homepage), firebase-config.js
worker/         Cloudflare Worker that sends form messages to Telegram
firestore.rules Database rules; publish them in the Firebase console
docs/           Setup and maintenance guides
laravel-admin/  Laravel files for a separate app; not used by this site
```

Keep the HTML pages and `CNAME` in the root so their URLs keep working.

## Run locally

From the project root:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

Opening `index.html` or `end.html` locally records a real visit. To avoid that, first open `site-privacy.html` on the same address and tick **Don't record my visits**. The Worker refuses messages from localhost.

## Configuration

- **Countdown date:** `targetDate` in `assets/js/site-config.js`. Keep the `+06:00`.
- **Message form:** set up `worker/` using its README, then put its URL in `messageEndpoint`.

- **Admin account:** put your Firebase user UID in `firestore.rules` before publishing the rules.

Everything in this repository is public. Keep the Telegram token only in the Worker's secrets.
