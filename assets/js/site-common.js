// Visit counting and the message form, shared by index.html and end.html.
(function () {
    const OPT_OUT_KEY = 'skip_visit_count';
    const MESSAGE_KEY = 'msg_data';
    const MESSAGES_PER_DAY = 3;

    // Storage can be blocked by the browser; the page must still work.
    function read(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }
    function write(key, value) {
        try { localStorage.setItem(key, value); return true; } catch { return false; }
    }

    // firestore.rules rejects angle brackets and long values.
    function clean(value, max) {
        const text = String(value ?? '').replace(/[<>]/g, '').slice(0, max);
        return text || 'Unknown';
    }

    function match(ua, pattern) {
        return ua.match(pattern)?.[1]?.replace(/_/g, '.') || 'Unknown';
    }

    function getDevice(ua) {
        let type = 'Desktop';
        if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) type = 'Tablet';
        else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Opera M(obi|ini)/i.test(ua)) type = 'Mobile';

        let browser = 'Unknown', browserVersion = 'Unknown';
        for (const [name, pattern] of [
            ['Firefox', /firefox\/([0-9.]+)/i],
            ['Edge', /edg[a-z]*\/([0-9.]+)/i],
            ['Opera', /(?:opera|opr)\/([0-9.]+)/i],
            ['Chrome', /chrome\/([0-9.]+)/i],
            ['Safari', /version\/([0-9.]+).*safari/i]
        ]) {
            if (pattern.test(ua)) { browser = name; browserVersion = match(ua, pattern); break; }
        }

        let os = 'Unknown', osVersion = 'Unknown';
        if (/windows/i.test(ua)) {
            os = 'Windows';
            osVersion = { '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' }[match(ua, /windows nt ([0-9.]+)/i)] || 'Unknown';
        } else if (/iphone|ipad/i.test(ua)) {
            os = 'iOS'; osVersion = match(ua, /os ([0-9_]+)/i);
        } else if (/mac os/i.test(ua)) {
            os = 'macOS'; osVersion = match(ua, /mac os x ([0-9_]+)/i);
        } else if (/android/i.test(ua)) {
            os = 'Android'; osVersion = match(ua, /android[\s/]([0-9.]+)/i);
        } else if (/linux/i.test(ua)) {
            os = 'Linux';
        }
        return { type, browser, browserVersion, os, osVersion, model: 'Unknown' };
    }

    // The lookup services see the visitor's IP address. We keep only these fields from the reply.
    async function getLocation() {
        const services = [
            ['https://ipapi.co/json/', d => !d.error && d.country_name &&
                { country: d.country_name, city: d.city, region: d.region, timezone: d.timezone, isp: d.org }],
            ['https://ipwho.is/', d => d.success &&
                { country: d.country, city: d.city, region: d.region, timezone: d.timezone?.id, isp: d.connection?.isp }]
        ];
        for (const [url, pick] of services) {
            try {
                const response = await fetch(url);
                const found = response.ok && pick(await response.json());
                if (found) return found;
            } catch { /* try the next service */ }
        }
        return {};
    }

    async function collectVisit() {
        const ua = navigator.userAgent;
        const device = getDevice(ua);
        const place = await getLocation();

        try {
            const hints = await navigator.userAgentData?.getHighEntropyValues(['platformVersion', 'model']);
            const major = parseInt(hints?.platformVersion, 10);
            if (device.os === 'Android' && major > 0) device.osVersion = String(major);
            if (hints?.model) device.model = hints.model;
        } catch { /* optional detail */ }

        device.platform = navigator.platform;
        device.language = navigator.language;
        device.screenResolution = `${screen.width}x${screen.height}`;
        device.viewport = `${innerWidth}x${innerHeight}`;
        for (const key of Object.keys(device)) device[key] = clean(device[key], 100);

        return {
            timestamp: new Date().toISOString(),
            location: {
                country: clean(place.country, 100),
                city: clean(place.city, 100),
                region: clean(place.region, 100),
                timezone: clean(place.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, 100)
            },
            isp: clean(place.isp, 200),
            device,
            userAgent: clean(ua, 500),
            referrer: clean(document.referrer || 'Direct', 500),
            pageUrl: clean(location.href, 500)
        };
    }

    window.SiteVisits = {
        isOptedOut: () => read(OPT_OUT_KEY) === '1',
        setOptedOut: value => write(OPT_OUT_KEY, value ? '1' : '0'),
        async record(db, { addDoc, collection }) {
            if (this.isOptedOut()) return;
            try {
                await addDoc(collection(db, 'visitors'), await collectVisit());
            } catch (error) {
                console.warn('Visit not recorded:', error.code || error.message);
            }
        }
    };

    // Resolves to 'sent', 'limit', 'unavailable' or 'failed'.
    window.sendSiteMessage = async function (message, contact) {
        const endpoint = window.SITE_CONFIG.messageEndpoint;
        if (!endpoint) return 'unavailable';

        const today = new Date().toDateString();
        let stored;
        try { stored = JSON.parse(read(MESSAGE_KEY)); } catch { /* start again */ }
        if (stored?.date !== today) stored = { count: 0, date: today };
        if (stored.count >= MESSAGES_PER_DAY) return 'limit';

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: message.trim(), contact: contact.trim() })
            });
            if (response.status === 429) return 'limit';
            if (!response.ok) return 'failed';
        } catch {
            return 'failed';
        }
        stored.count++;
        write(MESSAGE_KEY, JSON.stringify(stored));
        return 'sent';
    };
})();
