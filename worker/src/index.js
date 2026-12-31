// Receives the site's message form and forwards it to Telegram.
// Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID. Setup: see README.md in this folder.
const ALLOWED_ORIGIN = 'https://threwbew.com';
const MAX_BODY_BYTES = 8192;
const MAX_MESSAGE = 1000;
const MAX_CONTACT = 100;

function reply(status, body) {
    return new Response(body ? JSON.stringify(body) : null, {
        status,
        headers: {
            'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Cache-Control': 'no-store',
            'Vary': 'Origin',
            ...(body && { 'Content-Type': 'application/json' })
        }
    });
}

const fail = (status, error) => reply(status, { ok: false, error });

// Stops reading as soon as the limit is passed, whatever Content-Length claims.
async function readBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body ?? []) {
        size += chunk.byteLength;
        if (size > MAX_BODY_BYTES) return null;
        chunks.push(chunk);
    }
    return new Blob(chunks).text();
}

export default {
    async fetch(request, env) {
        if (request.headers.get('Origin') !== ALLOWED_ORIGIN) return fail(403, 'origin');
        if (request.method === 'OPTIONS') return reply(204);
        if (request.method !== 'POST') return fail(405, 'method');
        if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.MESSAGE_LIMIT) {
            console.error('Worker is missing a secret or the rate limit binding');
            return fail(500, 'setup');
        }

        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.MESSAGE_LIMIT.limit({ key: ip });
        if (!success) return fail(429, 'rate');

        if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) return fail(415, 'type');
        const raw = await readBody(request);
        if (raw === null) return fail(413, 'size');

        let data;
        try { data = JSON.parse(raw); } catch { return fail(400, 'json'); }
        if (typeof data?.message !== 'string' || typeof (data.contact ?? '') !== 'string') return fail(400, 'fields');
        const message = data.message.trim();
        const contact = (data.contact ?? '').trim();
        if (!message || message.length > MAX_MESSAGE || contact.length > MAX_CONTACT) return fail(400, 'length');

        try {
            // No parse_mode: Telegram shows the text exactly as typed.
            const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: env.TELEGRAM_CHAT_ID,
                    text: `new message\n\ncontact: ${contact || 'not provided'}\nmessage: ${message}`,
                    link_preview_options: { is_disabled: true }
                }),
                signal: AbortSignal.timeout(10000)
            });
            if (response.ok) return reply(200, { ok: true });
            console.error('Telegram returned status', response.status);
        } catch (error) {
            // Log the type only: the URL contains the token.
            console.error('Telegram request failed:', error.name);
        }
        return fail(502, 'telegram');
    }
};
