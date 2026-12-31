// Shared settings are in site-config.js, translations in i18n.js,
// visit counting and form sending in site-common.js.
const { t, number, date: formatDate } = window.I18N;

const TARGET_DATE = Date.parse(window.SITE_CONFIG.targetDate);
const JOURNEY_START = Date.parse(window.SITE_CONFIG.journeyStart);

const YOUTUBE_API_KEY = 'AIzaSyDMEhpuiMn1zj9QAn2DgcTKzZDf_0xKPpo';
const YOUTUBE_CHANNEL_ID = 'UC_4-9w-BOmQlw3KvPtqmdEA';
const YOUTUBE_GOAL_SUBS = 50000;
const YOUTUBE_FALLBACK_SUBS = 36900;

function setText(id, value) {
    const element = document.getElementById(id);
    if (element && element.textContent !== value) element.textContent = value;
}

function setFill(id, fraction) {
    const element = document.getElementById(id);
    if (element) element.style.transform = `scaleX(${Math.max(0, Math.min(1, fraction))})`;
}

// =====================================================
// COUNTDOWN
// =====================================================

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const DHAKA_OFFSET = 6 * HOUR; // Bangladesh has no daylight saving time

// Adds calendar months, using the last day when the month is too short (31 Jan + 1 = 28 Feb).
function addMonths(time, count) {
    const d = new Date(time);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + count + 1, 0)).getUTCDate();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + count, Math.min(d.getUTCDate(), lastDay)) + time % DAY;
}

// Whole calendar months between two moments in Dhaka, then the days and time left over.
function splitTime(from, to) {
    const start = from + DHAKA_OFFSET, end = to + DHAKA_OFFSET;
    const a = new Date(start), b = new Date(end);
    let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
    if (addMonths(start, months) > end) months--;
    const rest = end - addMonths(start, months);
    return {
        months,
        days: Math.floor(rest / DAY),
        hours: Math.floor(rest % DAY / HOUR),
        minutes: Math.floor(rest % HOUR / MINUTE),
        seconds: Math.floor(rest % MINUTE / SECOND)
    };
}

const BAND_MAX = { months: 12, days: 31, hours: 24, minutes: 60, seconds: 60 };

function updateCountdown() {
    // Whole seconds, so the bands and the totals always change together.
    const now = Math.floor(Date.now() / SECOND) * SECOND;
    const passed = now >= TARGET_DATE;
    const parts = passed ? splitTime(TARGET_DATE, now) : splitTime(now, TARGET_DATE);

    for (const [unit, max] of Object.entries(BAND_MAX)) {
        setText(unit, number(parts[unit], { minimumIntegerDigits: 2 }));
        setFill(unit + 'Fill', parts[unit] / max);
    }

    const long = { year: 'numeric', month: 'long', day: 'numeric' };
    const short = { year: 'numeric', month: 'short', day: 'numeric' };
    setText('currentDate', formatDate(new Date(now), long));
    setText('countStatus', t(passed ? 'since' : 'until', { date: formatDate(new Date(TARGET_DATE), long) }));
    setText('startDate', formatDate(new Date(JOURNEY_START), short));
    setText('goalDate', formatDate(new Date(TARGET_DATE), short));

    const total = Math.abs(TARGET_DATE - now) / SECOND;
    setText('totalTitle', t(passed ? 'totalSince' : 'totalLeft'));
    setText('totalHours', number(Math.floor(total / 3600)));
    setText('totalMinutes', number(Math.floor(total / 60)));
    setText('totalSeconds', number(total));

    const progress = passed ? 1 : Math.max(0, (now - JOURNEY_START) / (TARGET_DATE - JOURNEY_START));
    // Round down, so it never says 100% early.
    setText('progressPercent', number(Math.floor(progress * 100) / 100, { style: 'percent' }));
    setFill('progressFill', progress);
    setText('carSeconds', number(total));
    setText('carLabel', t(passed ? 'secondsPassed' : 'secondsLeft'));
    document.getElementById('progressCar')?.style.setProperty('--progress', progress);
}

// =====================================================
// YOUTUBE SUBSCRIBERS
// =====================================================

let subscribers = null; // { count, live } after the first request

function renderYouTube() {
    setText('goalSubs', number(YOUTUBE_GOAL_SUBS));
    setText('ytGoalLabel', number(YOUTUBE_GOAL_SUBS));
    if (!subscribers) {
        setText('currentSubs', t('loading'));
        return;
    }
    const progress = Math.min(1, subscribers.count / YOUTUBE_GOAL_SUBS);
    setText('currentSubs', number(subscribers.count));
    setText('remainingSubs', number(Math.max(0, YOUTUBE_GOAL_SUBS - subscribers.count)));
    setText('ytProgressPercent', number(progress, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }));
    setFill('ytProgressFill', progress);
    document.getElementById('liveIndicator')?.classList.toggle('active', subscribers.live);
    const note = document.getElementById('ytFallback');
    if (note) note.hidden = subscribers.live;
}

async function updateYouTubeProgress() {
    let next = { count: YOUTUBE_FALLBACK_SUBS, live: false };
    try {
        const response = await fetch(
            `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${YOUTUBE_CHANNEL_ID}&key=${YOUTUBE_API_KEY}`
        );
        if (!response.ok) throw new Error('status ' + response.status);
        const count = parseInt((await response.json()).items?.[0]?.statistics?.subscriberCount, 10);
        if (!Number.isFinite(count)) throw new Error('no subscriber count');
        next = { count, live: true };
    } catch (error) {
        console.warn('YouTube count unavailable, using the saved number:', error.message);
        // A count fetched earlier in this visit is newer than the saved number.
        if (subscribers) next.count = subscribers.count;
    }
    subscribers = next;
    renderYouTube();
}

// =====================================================
// FIREBASE: VISITS AND EVENTS
// =====================================================

let customEvents = [];

async function initializeFirebaseAndEvents() {
    try {
        const [{ initializeApp }, firestore] = await Promise.all([
            import('https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js')
        ]);
        const db = firestore.getFirestore(initializeApp(firebaseConfig));
        window.SiteVisits.record(db, firestore);
        subscribeToEvents(db, firestore);
    } catch (error) {
        console.warn('Firebase did not load:', error.message);
    }
}

function subscribeToEvents(db, { collection, onSnapshot, orderBy, query }) {
    onSnapshot(query(collection(db, 'events'), orderBy('date')), snapshot => {
        customEvents = snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id }));
        renderEventsList();
    }, error => console.warn('Events not loaded:', error.code));
}

// The homepage has no #eventsList at the moment; this fills one if it is added.
function renderEventsList() {
    const list = document.getElementById('eventsList');
    if (!list) return;

    list.replaceChildren(...customEvents.map(event => {
        const row = document.createElement('div');
        row.className = event.active ? 'event-card' : 'event-card event-inactive';
        for (const [tag, value] of [
            ['h3', event.name],
            ['p', event.type],
            ['p', formatDate(new Date(event.date))]
        ]) {
            const element = document.createElement(tag);
            element.textContent = value ?? '';
            row.append(element);
        }
        return row;
    }));
}

// =====================================================
// RAMADAN THEME
// =====================================================

const HIJRI_MONTHS = {
    en: ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah',
        'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhul Qadah', 'Dhul Hijjah'],
    bn: ['মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি',
        'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ']
};
let hijri = null; // { day, month, year }

function renderHijriDate() {
    const element = document.getElementById('hijriDate');
    if (!element || !hijri) return;
    const month = document.createElement(hijri.month === 9 ? 'strong' : 'span');
    month.textContent = HIJRI_MONTHS[window.I18N.lang][hijri.month - 1];
    element.replaceChildren(number(hijri.day) + ' ', month, ' ' + number(hijri.year, { useGrouping: false }));
}

/**
 * Checks if the current date is in the month of Ramadan (9th month of Hijri calendar)
 * using the Aladhan API. If yes, applies the Ramadan theme.
 */
async function checkRamadanStatus() {
    try {
        // Get current date/time in Bangladesh Time (Asia/Dhaka)
        const bdDate = new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka" });
        const today = new Date(bdDate);

        // Function to format date as DD-MM-YYYY for API
        const formatDateForAPI = (dateObj) => {
            const dd = String(dateObj.getDate()).padStart(2, '0');
            const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
            const yyyy = dateObj.getFullYear();
            return `${dd}-${mm}-${yyyy}`;
        };

        let queryDate = today;
        let dateString = formatDateForAPI(today);

        console.log(`Checking Ramadan status for Bangladesh (Dhaka): ${dateString}`);

        // 1. Initial Call: Get Today's Data
        let response = await fetch(`https://api.aladhan.com/v1/timingsByCity/${dateString}?city=Dhaka&country=Bangladesh&method=1`);

        if (response.ok) {
            let data = await response.json();

            // Check Maghrib Time
            const maghribTimeStr = data.data.timings.Maghrib; // "18:05" (24h format)
            const [maghribHour, maghribMinute] = maghribTimeStr.split(':').map(Number);

            const currentHour = today.getHours();
            const currentMinute = today.getMinutes();

            // Determine if it is after Maghrib
            const isAfterMaghrib = (currentHour > maghribHour) ||
                (currentHour === maghribHour && currentMinute >= maghribMinute);

            // Fetch Tomorrow if after Maghrib (Islamic Day Transition)
            if (isAfterMaghrib) {
                console.log(`🌙 After Maghrib (${maghribTimeStr}). Switching to next Islamic day.`);
                const tomorrow = new Date(today);
                tomorrow.setDate(today.getDate() + 1);
                const tomorrowString = formatDateForAPI(tomorrow);

                response = await fetch(`https://api.aladhan.com/v1/timingsByCity/${tomorrowString}?city=Dhaka&country=Bangladesh&method=1`);
                if (response.ok) {
                    data = await response.json();
                }
            }

            // Extract API Hijri Data
            let hijriData = data.data.date.hijri;
            let hDay = parseInt(hijriData.day);
            let hMonth = hijriData.month.number;
            let hYear = hijriData.year;

            // MANUAL ADJUSTMENT FOR BANGLADESH SIGHTING
            // User: Feb 18 is 29 Shaban. API: Feb 18 is 1 Ramadan. 
            // Difference: API is 1 or 2 days AHEAD.
            // Rule: Subtract 1 day from API result to match sighting.
            // If API says 1 Ramadan -> Real is 30 Shaban (or 29).
            // If API says 2 Ramadan -> Real is 1 Ramadan.

            // To make it simpler, we decrement the Hijri day by 1.
            // If day becomes 0, we flip to previous month (simple logic for now or specific overrides).

            // Specific Override for Start of Ramadan 2026 to ensure accuracy:
            // API: 1 Ramadan. Real: 30 Shaban.
            // API: 2 Ramadan. Real: 1 Ramadan.

            if (hMonth === 9) { // If API says Ramadan
                if (hDay === 1) {
                    // API 1 Ram -> Real: 30 Shaban
                    hDay = 30;
                    hMonth = 8;
                } else {
                    // API X Ram -> Real: (X-1) Ram
                    hDay = hDay - 1;
                }
            } else if (hMonth === 10 && hDay === 1) {
                // API 1 Shawwal -> Real: 30 Ramadan
                hDay = 30;
                hMonth = 9;
            }

            hijri = { day: hDay, month: hMonth, year: parseInt(hYear) };
            if (hMonth === 9) {
                enableRamadanTheme();
            } else {
                disableRamadanTheme();
            }
            renderHijriDate();

        } else {
            console.warn('Failed to fetch Hijri date for Bangladesh:', response.status);
        }
    } catch (error) {
        console.error('Error checking Ramadan status:', error);
    }
}

function enableRamadanTheme() {
    if (document.getElementById('ramadan-theme-link')) return;
    const link = document.createElement('link');
    link.id = 'ramadan-theme-link';
    link.rel = 'stylesheet';
    link.href = 'assets/css/ramadan.css';
    document.head.appendChild(link);
    document.body.classList.add('ramadan-mode');

    const dua = document.getElementById('ramadanDua');
    if (dua) dua.style.display = 'block';
}

function disableRamadanTheme() {
    document.getElementById('ramadan-theme-link')?.remove();
    document.body.classList.remove('ramadan-mode');

    const dua = document.getElementById('ramadanDua');
    if (dua) dua.style.display = 'none';
}

// =====================================================
// MESSAGE FORM
// =====================================================

let formStatus = null; // translation key of the last result
let sending = false;

function renderForm() {
    setText('ch2-submit', t(sending ? 'sending' : 'send'));
    setText('ch2-status', formStatus ? t(formStatus) : '');
}

function setupForm() {
    const form = document.getElementById('ch2-contact-form');
    if (!form) return;
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (sending) return;
        const message = document.getElementById('ch2-message');
        const contact = document.getElementById('ch2-contact');
        if (!message.value.trim()) {
            formStatus = 'empty';
            message.focus();
        } else {
            sending = true;
            formStatus = null;
            renderForm();
            formStatus = await window.sendSiteMessage(message.value, contact.value);
            sending = false;
            if (formStatus === 'sent') form.reset();
        }
        renderForm();
    });
}

// =====================================================
// START
// =====================================================

function renderAll() {
    updateCountdown();
    renderYouTube();
    renderHijriDate();
    renderEventsList();
    renderForm();
}

window.I18N.onChange(renderAll);
renderAll();
setInterval(updateCountdown, 1000);

updateYouTubeProgress();
setInterval(updateYouTubeProgress, 5 * 60 * 1000);

setupForm();
checkRamadanStatus();
initializeFirebaseAndEvents();
