// English and Bangla text. Elements with data-i18n="key" are filled from here.
(function () {
    const STRINGS = {
        en: {
            pageTitle: 'Countdown Timer', skip: 'Skip to countdown', language: 'Language',
            sale: 'This site is for sale!', contactMe: 'Contact me:', heading: 'I am Coming....',
            until: 'Counting down to {date}', since: 'Counting up since {date}', countdown: 'Countdown',
            months: 'Months', days: 'Days', hours: 'Hours', minutes: 'Minutes', seconds: 'Seconds',
            dua: '"O Allah, we ask You for Paradise and we seek refuge in You from the Fire"',
            journey: 'Journey Progress', start: 'Start', goal: 'Goal', journeyDone: 'Journey Complete',
            secondsLeft: 'seconds left', secondsPassed: 'seconds since',
            youtube: 'YouTube Growth', currentSubs: 'Current Subscribers', goalSubs: 'Subscriber Goal',
            remainingSubs: 'Subscribers to Go', live: 'LIVE', loading: 'Loading...',
            savedCount: 'Live count unavailable. Showing the last saved number.',
            subscribe: 'Subscribe Now', newTab: '(opens in a new tab)',
            formTitle: 'You can still leave a word.', message: 'Your message', messageHint: 'Say something.',
            contact: 'Where to find you (optional)', contactHint: 'Email, phone or username',
            send: 'Send', sending: 'Sending...', sent: 'Sent. Quiet again.', empty: 'Write a message first.',
            limit: "That's enough for now.", failed: 'Not sent. Please try again later.',
            unavailable: 'The message form is not available yet. Please send an email instead.',
            totalLeft: 'Total Time Remaining', totalSince: 'Total Time Since',
            totalHours: 'Hours', totalMinutes: 'Minutes', totalSeconds: 'Seconds',
            notice: 'This site records visits: your IP address, approximate location, internet provider, device model, the pages you open, how long you stay and the website you came from.',
            noticeLink: 'Privacy and how to opt out'
        },
        bn: {
            pageTitle: 'কাউন্টডাউন টাইমার', skip: 'কাউন্টডাউনে যান', language: 'ভাষা',
            sale: 'এই সাইটটি বিক্রি হবে!', contactMe: 'যোগাযোগ:', heading: 'আমি আসছি....',
            until: '{date} পর্যন্ত বাকি', since: '{date} থেকে পেরিয়েছে', countdown: 'কাউন্টডাউন',
            months: 'মাস', days: 'দিন', hours: 'ঘণ্টা', minutes: 'মিনিট', seconds: 'সেকেন্ড',
            dua: '"হে আল্লাহ, আমরা আপনার কাছে জান্নাত চাই এবং জাহান্নামের আগুন থেকে আপনার আশ্রয় চাই"',
            journey: 'যাত্রার অগ্রগতি', start: 'শুরু', goal: 'লক্ষ্য', journeyDone: 'যাত্রা সম্পন্ন',
            secondsLeft: 'সেকেন্ড বাকি', secondsPassed: 'সেকেন্ড পেরিয়েছে',
            youtube: 'ইউটিউবের অগ্রগতি', currentSubs: 'বর্তমান সাবস্ক্রাইবার', goalSubs: 'সাবস্ক্রাইবার লক্ষ্য',
            remainingSubs: 'আর যত সাবস্ক্রাইবার দরকার', live: 'লাইভ', loading: 'লোড হচ্ছে...',
            savedCount: 'লাইভ সংখ্যা পাওয়া যায়নি। সর্বশেষ সংরক্ষিত সংখ্যা দেখানো হচ্ছে।',
            subscribe: 'সাবস্ক্রাইব করুন', newTab: '(নতুন ট্যাবে খুলবে)',
            formTitle: 'এখনও কিছু লিখে যেতে পারেন।', message: 'আপনার বার্তা', messageHint: 'কিছু বলুন।',
            contact: 'আপনাকে কোথায় পাব (ঐচ্ছিক)', contactHint: 'ইমেইল, ফোন বা ইউজারনেম',
            send: 'পাঠান', sending: 'পাঠানো হচ্ছে...', sent: 'পাঠানো হয়েছে। আবার নীরবতা।', empty: 'আগে একটি বার্তা লিখুন।',
            limit: 'আপাতত এটুকুই থাক।', failed: 'পাঠানো যায়নি। পরে আবার চেষ্টা করুন।',
            unavailable: 'বার্তার ফর্মটি এখনও চালু হয়নি। অনুগ্রহ করে ইমেইল করুন।',
            totalLeft: 'মোট বাকি সময়', totalSince: 'মোট পেরিয়ে যাওয়া সময়',
            totalHours: 'ঘণ্টা', totalMinutes: 'মিনিট', totalSeconds: 'সেকেন্ড',
            notice: 'এই সাইট ভিজিটের তথ্য রাখে: আপনার আইপি ঠিকানা, আনুমানিক অবস্থান, ইন্টারনেট সেবাদাতা, ডিভাইসের মডেল, কোন কোন পেজ খুলেছেন, কতক্ষণ ছিলেন এবং কোন ওয়েবসাইট থেকে এসেছেন।',
            noticeLink: 'গোপনীয়তা ও তথ্য না রাখার উপায়'
        }
    };
    const LOCALES = { en: 'en-US', bn: 'bn-BD' };
    const KEY = 'site_language';
    const listeners = [];
    let lang = 'en';
    try { if (localStorage.getItem(KEY) === 'bn') lang = 'bn'; } catch { /* storage blocked */ }

    const t = (key, values = {}) =>
        STRINGS[lang][key].replace(/\{(\w+)\}/g, (_, name) => values[name]);

    function apply() {
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-label]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
        document.querySelectorAll('[data-set-lang]').forEach(el => {
            el.setAttribute('aria-pressed', String(el.dataset.setLang === lang));
        });
        listeners.forEach(fn => fn());
    }

    window.I18N = {
        t,
        get lang() { return lang; },
        number: (value, options) => value.toLocaleString(LOCALES[lang], options),
        date: (date, options) => date.toLocaleDateString(LOCALES[lang], { timeZone: window.SITE_CONFIG.timeZone, ...options }),
        onChange: fn => listeners.push(fn)
    };

    document.querySelectorAll('[data-set-lang]').forEach(el => el.addEventListener('click', () => {
        lang = el.dataset.setLang;
        try { localStorage.setItem(KEY, lang); } catch { /* storage blocked */ }
        apply();
    }));
    apply();
})();
