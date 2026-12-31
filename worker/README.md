# Message Worker

Receives the message form from threwbew.com and sends it to Telegram. The bot token and chat ID are Worker secrets and never reach the browser.

## Set up

Needs a Cloudflare account and Wrangler 4.36 or later.

1. In Telegram, ask BotFather to revoke the old token and issue a new one.
2. From this folder, run:

   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   ```

   Paste each value when asked. Do not write it in a file.
3. Copy the `https://…workers.dev` address that `deploy` printed into `messageEndpoint` in `assets/js/site-config.js`.
4. Publish the site and send yourself a test message.

## Limits

- Accepts requests only with the origin `https://threwbew.com`. This stops other websites, but a script can fake that header.
- Message: 1,000 characters. Contact: 100 characters.
- About 3 requests a minute per IP address in each Cloudflare location.
