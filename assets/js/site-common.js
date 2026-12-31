// Visit records and the message form, shared by the site's pages.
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

    // =====================================================
    // VISITS: one Firestore record per page view
    // =====================================================

    const OWNER_KEY = 'owner_id';   // set only by my-device.html
    const VISIT_KEY = 'visit';      // sessionStorage: this tab's visit ID and location lookup
    const MAX_SECONDS = 1800;
    const ID_PATTERN = /^[a-f0-9]{32}$/;

    function randomId() {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    }

    function readVisit() {
        try {
            const visit = JSON.parse(sessionStorage.getItem(VISIT_KEY));
            if (ID_PATTERN.test(visit?.id)) return visit;
        } catch { /* start a new visit */ }
        return { id: randomId() };
    }
    function saveVisit(visit) {
        try { sessionStorage.setItem(VISIT_KEY, JSON.stringify(visit)); } catch { /* storage blocked */ }
    }

    // firestore.rules rejects angle brackets and long values.
    function clean(value, max = 100) {
        return String(value ?? '').replace(/[<>]/g, '').slice(0, max) || 'Unknown';
    }

    function match(ua, pattern) {
        return ua.match(pattern)?.[1]?.replace(/_/g, '.') || 'Unknown';
    }

    async function getDevice() {
        const ua = navigator.userAgent;
        // iPadOS calls itself a Mac, but Macs have no touch screen.
        const iPad = /ipad/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);

        let type = 'Desktop';
        if (iPad || /(tablet|playbook|silk)|(android(?!.*mobi))/i.test(ua)) type = 'Tablet';
        else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Opera M(obi|ini)/i.test(ua)) type = 'Mobile';

        let browser = 'Unknown', browserVersion = 'Unknown';
        for (const [name, pattern] of [
            ['Firefox', /(?:firefox|fxios)\/([0-9.]+)/i],
            ['Edge', /edg[a-z]*\/([0-9.]+)/i],
            ['Opera', /(?:opera|opr)\/([0-9.]+)/i],
            ['Chrome', /(?:chrome|crios)\/([0-9.]+)/i],
            ['Safari', /version\/([0-9.]+).*safari/i]
        ]) {
            if (pattern.test(ua)) { browser = name; browserVersion = match(ua, pattern); break; }
        }

        let os = 'Unknown', osVersion = 'Unknown', name = 'Unknown';
        if (/windows/i.test(ua)) {
            os = 'Windows'; name = 'Windows PC';
            osVersion = { '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' }[match(ua, /windows nt ([0-9.]+)/i)] || 'Unknown';
        } else if (iPad) {
            os = 'iOS'; name = 'iPad'; osVersion = match(ua, / os ([0-9_]+) like/i);
        } else if (/iphone|ipod/i.test(ua)) {
            os = 'iOS'; name = 'iPhone'; osVersion = match(ua, / os ([0-9_]+) like/i);
        } else if (/mac os/i.test(ua)) {
            os = 'macOS'; name = 'Mac'; osVersion = match(ua, /mac os x ([0-9_]+)/i);
        } else if (/android/i.test(ua)) {
            os = 'Android'; name = type === 'Tablet' ? 'Android tablet' : 'Android phone';
            osVersion = match(ua, /android[\s/]([0-9.]+)/i);
        } else if (/linux/i.test(ua)) {
            os = 'Linux'; name = 'Linux PC';
        }

        let model = 'Unknown';
        try {
            const hints = await navigator.userAgentData?.getHighEntropyValues(['platformVersion', 'model']);
            const major = parseInt(hints?.platformVersion, 10);
            if (os === 'Android' && major > 0) osVersion = String(major);
            if (hints?.model) name = model = hints.model;
        } catch { /* optional detail */ }

        const device = {
            name, type, browser, browserVersion, os, osVersion, model,
            platform: navigator.platform,
            language: navigator.language,
            screenResolution: `${screen.width}x${screen.height}`,
            viewport: `${innerWidth}x${innerHeight}`
        };
        for (const key of Object.keys(device)) device[key] = clean(device[key]);
        return device;
    }

    // An outside service sees the visitor's IP address and tells us the address and rough
    // location. Coordinates in the reply are ignored.
    async function lookUpPlace() {
        const services = [
            ['https://ipapi.co/json/', d => !d.error && d.ip &&
                { ip: d.ip, country: d.country_name, city: d.city, region: d.region, timezone: d.timezone, isp: d.org }],
            ['https://ipwho.is/', d => d.success && d.ip &&
                { ip: d.ip, country: d.country, city: d.city, region: d.region, timezone: d.timezone?.id, isp: d.connection?.isp }]
        ];
        for (const [url, pick] of services) {
            try {
                const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
                const found = response.ok && pick(await response.json());
                if (found) return found;
            } catch { /* try the next service */ }
        }
        return null;
    }

    // Only the website name, never the full address.
    function getReferrer() {
        try {
            const host = new URL(document.referrer).hostname.replace(/^www\./, '');
            if (/^[a-z0-9._-]{1,253}$/.test(host)) return host;
        } catch { /* no referrer */ }
        return 'Direct';
    }

    // "/index.html" and "/" are one page, and so are "/end.html" and "/end".
    function getPage() {
        return location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').slice(0, 200);
    }

    function toValue(value) {
        if (typeof value === 'number') return { integerValue: String(value) };
        if (typeof value === 'string') return { stringValue: value };
        return { mapValue: { fields: toFields(value) } };
    }
    function toFields(object) {
        return Object.fromEntries(Object.entries(object).map(([key, value]) => [key, toValue(value)]));
    }

    // Plain requests instead of the Firebase SDK, because "keepalive" lets the last save
    // finish while the page is closing.
    async function commit(recordId, data, isNew) {
        const { projectId, apiKey } = firebaseConfig;
        const root = `projects/${projectId}/databases/(default)/documents`;
        const response = await fetch(`https://firestore.googleapis.com/v1/${root}:commit?key=${apiKey}`, {
            method: 'POST',
            keepalive: true,
            // JSON sent as plain text: "application/json" needs a permission request first,
            // which browsers drop when the visitor is already leaving.
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                writes: [{
                    update: { name: `${root}/visitors/${recordId}`, fields: toFields(data) },
                    ...(!isNew && { updateMask: { fieldPaths: Object.keys(data) } }),
                    currentDocument: { exists: !isNew },
                    updateTransforms: [{ fieldPath: 'lastSeen', setToServerValue: 'REQUEST_TIME' }]
                }]
            })
        });
        if (!response.ok) throw new Error('status ' + response.status);
    }

    const isOptedOut = () => read(OPT_OUT_KEY) === '1';

    async function recordPageView() {
        const recordId = randomId();
        const startedAt = new Date().toISOString();
        const referrer = getReferrer();
        const visit = readVisit();
        saveVisit(visit);

        // --- Time on page: only while it is visible
        let seconds = 0;
        let visibleSince = performance.now();
        let nextSave = 10;
        let timer = null;

        function count() {
            if (visibleSince === null) return;
            const now = performance.now();
            // The cap ignores time when the computer was asleep with the page open.
            seconds = Math.min(seconds + (now - visibleSince) / 1000, nextSave + 5, MAX_SECONDS);
            visibleSince = now;
        }
        function schedule() {
            clearTimeout(timer);
            if (visibleSince === null || seconds >= MAX_SECONDS) return;
            timer = setTimeout(() => { count(); save(); schedule(); }, Math.max(0, nextSave - seconds) * 1000);
        }

        // --- Saving
        let state = 'waiting'; // waiting -> creating -> ready, or failed
        let saved = 0;
        let device = null;

        async function create(place) {
            if (state !== 'waiting' || isOptedOut()) return;
            state = 'creating';
            count();
            saved = Math.floor(seconds);
            const ownerId = read(OWNER_KEY);
            try {
                await commit(recordId, {
                    visitId: visit.id,
                    page: getPage(),
                    timestamp: startedAt,
                    activeSeconds: saved,
                    ip: clean(place?.ip, 45),
                    location: {
                        country: clean(place?.country),
                        city: clean(place?.city),
                        region: clean(place?.region),
                        timezone: clean(place?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
                    },
                    isp: clean(place?.isp, 200),
                    device,
                    referrer,
                    ...(ID_PATTERN.test(ownerId) && { ownerId })
                }, true);
                state = 'ready';
                if (visibleSince === null) save(); // hidden while the record was being created
            } catch (error) {
                state = 'failed';
                console.warn('Visit not recorded:', error.message);
            }
        }

        function save() {
            while (nextSave <= seconds) nextSave = nextSave < 30 ? 30 : nextSave < 60 ? 60 : nextSave + 60;
            const whole = Math.floor(seconds);
            if (state !== 'ready' || whole <= saved || isOptedOut()) return;
            saved = whole;
            commit(recordId, { activeSeconds: whole }, false)
                .catch(error => console.warn('Stay time not saved:', error.message));
        }

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                visibleSince = performance.now();
                schedule();
            } else {
                count();
                visibleSince = null;
                clearTimeout(timer);
                save();
            }
        });
        // Leaving before the lookup has answered: save the visit without a location.
        addEventListener('pagehide', () => { if (device) create(visit.place); });

        schedule();
        device = await getDevice();
        if (!visit.place) {
            visit.place = await lookUpPlace();
            if (visit.place && !isOptedOut()) saveVisit(visit);
        }
        create(visit.place);
    }

    window.SiteVisits = {
        isOptedOut,
        setOptedOut(value) {
            if (value) {
                try { sessionStorage.removeItem(VISIT_KEY); } catch { /* storage blocked */ }
            }
            return write(OPT_OUT_KEY, value ? '1' : '0');
        },
        // Waits until the page is really seen, so tabs opened in the background do not count yet.
        start() {
            if (isOptedOut()) return;
            if (document.visibilityState === 'visible') { recordPageView(); return; }
            document.addEventListener('visibilitychange', () => { if (!isOptedOut()) recordPageView(); }, { once: true });
        },
        getOwnerId() {
            const id = read(OWNER_KEY);
            return ID_PATTERN.test(id) ? id : null;
        },
        createOwnerId() {
            const id = randomId();
            return write(OWNER_KEY, id) ? id : null;
        },
        removeOwnerId() {
            try { localStorage.removeItem(OWNER_KEY); } catch { /* storage blocked */ }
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
