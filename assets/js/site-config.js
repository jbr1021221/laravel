// Public settings for index.html and end.html. Never put secrets in this file.
window.SITE_CONFIG = Object.freeze({
    // Midnight in Dhaka. Keep the +06:00 so every visitor counts to the same moment.
    targetDate: '2026-05-01T00:00:00+06:00',
    journeyStart: '2026-01-26T00:00:00+06:00',
    timeZone: 'Asia/Dhaka',

    // URL of the Cloudflare Worker in worker/. The message form is off while this is empty.
    messageEndpoint: ''
});
