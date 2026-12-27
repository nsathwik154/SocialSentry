
// ==========================================
// SOCIALSENTRY V1.6.1
// CENTRAL BACKGROUND PROCESSING ENGINE
// ==========================================

// Import website settings and privacy engine

// Bundled helpers: avoid dependency loading failures in the service worker.
// ==========================================
// SOCIALSENTRY - WEBSITE SETTINGS
// ==========================================

const DEFAULT_BLOCKED_WEBSITES = [
    "instagram.com",
    "facebook.com",
    "youtube.com",
    "youtu.be",
    "youtube-nocookie.com",
    "googlevideo.com",
    "snapchat.com",
    "x.com",
    "twitter.com",
    "reddit.com"
];

// Generate the default website list
function getDefaultWebsites() {

    return DEFAULT_BLOCKED_WEBSITES.map(domain => ({
        domain: domain,
        enabled: true
    }));
}

// Load saved website preferences
async function getWebsiteSettings() {

    const result = await chrome.storage.local.get(
        "blockedWebsites"
    );

    if (Array.isArray(result.blockedWebsites)) {
        return result.blockedWebsites;
    }

    const defaults = getDefaultWebsites();

    await chrome.storage.local.set({
        blockedWebsites: defaults
    });

    return defaults;
}

// Save website preferences
async function saveWebsiteSettings(websites) {

    await chrome.storage.local.set({
        blockedWebsites: websites
    });
}

// Validate and normalize website domains
function normalizeDomain(input) {

    try {

        let value = input.trim().toLowerCase();

        if (!value) return null;

        if (!/^https?:\/\//i.test(value)) {
            value = "https://" + value;
        }

        const url = new URL(value);

        const domain = url.hostname.replace(
            /^www\./, ""
        );

        const validDomain =
            /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

        if (!validDomain.test(domain)) {
            return null;
        }

        return domain;

    } catch (error) {

        return null;
    }
}

// Get enabled website domains
async function getEnabledWebsites() {

    const websites = await getWebsiteSettings();

    return websites
        .filter(site => site.enabled)
        .map(site => site.domain);
}

// Check whether a URL matches a restricted domain
function matchesWebsite(url, domains) {

    try {

        const hostname = new URL(url).hostname;

        return domains.some(domain =>
            hostname === domain ||
            hostname.endsWith("." + domain)
        );

    } catch (error) {

        return false;
    }
}

// ==========================================
// SOCIALSENTRY V1.6.1
// PRIVACY GUARDIAN ENGINE
// ==========================================

const PRIVACY_MAX_ALERTS = 100;

const PRIVACY_DEFAULT_SETTINGS = {

    enabled: true,

    detectInsecureHTTP: true,

    detectSuspiciousURLs: true,

    detectInsecureForms: true
};

// ==========================================
// KNOWN BRAND DOMAINS
// ==========================================

const PRIVACY_BRANDS = {

    google: [
        "google.com",
        "google.co.in"
    ],

    microsoft: [
        "microsoft.com",
        "live.com",
        "microsoftonline.com",
        "office.com"
    ],

    facebook: [
        "facebook.com",
        "fb.com"
    ],

    instagram: [
        "instagram.com"
    ],

    paypal: [
        "paypal.com"
    ],

    amazon: [
        "amazon.com",
        "amazon.in"
    ],

    apple: [
        "apple.com",
        "icloud.com"
    ],

    whatsapp: [
        "whatsapp.com"
    ],

    netflix: [
        "netflix.com"
    ],

    youtube: [
        "youtube.com",
        "youtu.be"
    ]
};

// ==========================================
// LOAD PRIVACY SETTINGS
// ==========================================

async function getPrivacySettings() {

    const result =
        await chrome.storage.local.get(
            "privacySettings"
        );

    return {

        ...PRIVACY_DEFAULT_SETTINGS,

        ...(result.privacySettings || {})
    };
}

// ==========================================
// SAVE PRIVACY SETTINGS
// ==========================================

async function savePrivacySettings(settings) {

    await chrome.storage.local.set({

        privacySettings: {

            ...PRIVACY_DEFAULT_SETTINGS,

            ...settings
        }
    });
}

// ==========================================
// DOMAIN MATCHING
// ==========================================

function privacyDomainMatches(
    hostname,
    domain
) {

    return (

        hostname === domain ||

        hostname.endsWith("." + domain)
    );
}

// ==========================================
// ANALYZE WEBSITE URL
// ==========================================

function analyzeWebsiteURL(
    rawURL,
    settings = PRIVACY_DEFAULT_SETTINGS
) {

    const risks = [];

    let score = 0;

    try {

        const url = new URL(rawURL);

        if (

            url.protocol !== "http:" &&

            url.protocol !== "https:"

        ) {

            return null;
        }

        const hostname =
            url.hostname.toLowerCase();

        // Detect insecure HTTP connection

        if (

            settings.detectInsecureHTTP &&

            url.protocol === "http:"

        ) {

            score += 25;

            risks.push({

                type: "insecure-http",

                title: "Unencrypted Connection",

                description:
                    "This website uses HTTP instead of HTTPS."
            });
        }

        if (settings.detectSuspiciousURLs) {

            // Detect IP-based website addresses

            const ipv4Pattern =
                /^\d{1,3}(\.\d{1,3}){3}$/;

            if (

                ipv4Pattern.test(hostname) ||

                hostname.startsWith("[")

            ) {

                score += 15;

                risks.push({

                    type: "ip-address",

                    title: "IP-Based Website",

                    description:
                        "This website uses an IP address instead of a normal domain name."
                });
            }

            // Detect credentials embedded in URL

            if (url.username || url.password) {

                score += 40;

                risks.push({

                    type: "embedded-credentials",

                    title: "Unusual URL Structure",

                    description:
                        "The website address contains embedded credentials."
                });
            }

            // Detect internationalized domain indicators

            if (

                hostname.split(".").some(

                    part => part.startsWith("xn--")
                )

            ) {

                score += 15;

                risks.push({

                    type: "punycode-domain",

                    title: "Internationalized Domain",

                    description:
                        "Check this domain carefully for misleading characters."
                });
            }

            // Detect unusually long hostnames

            if (hostname.length > 75) {

                score += 10;

                risks.push({

                    type: "long-domain",

                    title: "Unusually Long Domain",

                    description:
                        "The website hostname is unusually long."
                });
            }

            // Detect excessive subdomains

            if (hostname.split(".").length > 5) {

                score += 10;

                risks.push({

                    type: "multiple-subdomains",

                    title: "Complex Website Address",

                    description:
                        "The website contains several domain components."
                });
            }

            // Detect possible brand impersonation

            const suspiciousWords =
                /(?:login|verify|secure|account|password|update|support|signin)/i;

            for (

                const [brand, domains]

                of Object.entries(PRIVACY_BRANDS)

            ) {

                const legitimate = domains.some(

                    domain => privacyDomainMatches(
                        hostname,
                        domain
                    )
                );

                if (

                    hostname.includes(brand) &&

                    !legitimate &&

                    suspiciousWords.test(hostname)

                ) {

                    score += 45;

                    risks.push({

                        type: "brand-impersonation",

                        title: "Possible Brand Impersonation",

                        description:
                            `This domain resembles ${brand} but does not match the known domain list.`
                    });

                    break;
                }
            }
        }

        // Limit risk score to 100

        score = Math.min(score, 100);

        let level = "low";

        if (score >= 60) {

            level = "high";

        } else if (score >= 25) {

            level = "medium";
        }

        return {

            hostname: hostname,

            protocol: url.protocol,

            score: score,

            level: level,

            risks: risks,

            scannedAt: Date.now()
        };

    } catch (error) {

        console.error(

            "Privacy URL Analysis Error:",

            error
        );

        return null;
    }
}

// ==========================================
// PRIVACY STATISTICS
// ==========================================

function getPrivacyDefaultStatistics() {

    return {

        totalScans: 0,

        lowRisk: 0,

        mediumRisk: 0,

        highRisk: 0,

        insecureForms: 0
    };
}

// ==========================================
// STORE PRIVACY SCAN RESULTS
// ==========================================

let privacyStorageQueue = Promise.resolve();

function queuePrivacyStorage(task) {

    const operation =
        privacyStorageQueue.then(task);

    privacyStorageQueue = operation.catch(

        error => {

            console.error(

                "Privacy Storage Error:",

                error
            );
        }
    );

    return operation;
}

async function recordPrivacyScan(result) {

    if (!result) return;

    return queuePrivacyStorage(async () => {

        const stored =
            await chrome.storage.local.get([

                "privacyStatistics",

                "privacyAlerts"
            ]);

        const statistics = {

            ...getPrivacyDefaultStatistics(),

            ...(stored.privacyStatistics || {})
        };

        const alerts =
            Array.isArray(stored.privacyAlerts)

                ? stored.privacyAlerts

                : [];

        statistics.totalScans += 1;

        if (result.level === "high") {

            statistics.highRisk += 1;

        } else if (result.level === "medium") {

            statistics.mediumRisk += 1;

        } else {

            statistics.lowRisk += 1;
        }

        // Store alerts only for detected risks

        if (result.risks.length > 0) {

            alerts.unshift({

                hostname: result.hostname,

                level: result.level,

                score: result.score,

                risks: result.risks,

                timestamp: Date.now()
            });
        }

        // Retain only the latest 100 alerts

        const limitedAlerts =
            alerts.slice(0, PRIVACY_MAX_ALERTS);

        await chrome.storage.local.set({

            privacyStatistics: statistics,

            privacyAlerts: limitedAlerts
        });
    });
}

// ==========================================
// RECORD INSECURE FORM WARNING
// ==========================================

async function recordInsecureForm(hostname) {

    return queuePrivacyStorage(async () => {

        const stored =
            await chrome.storage.local.get([

                "privacyStatistics",

                "privacyAlerts"
            ]);

        const statistics = {

            ...getPrivacyDefaultStatistics(),

            ...(stored.privacyStatistics || {})
        };

        const alerts =
            Array.isArray(stored.privacyAlerts)

                ? stored.privacyAlerts

                : [];

        statistics.insecureForms += 1;

        alerts.unshift({

            hostname: hostname,

            level: "high",

            score: 75,

            risks: [

                {

                    type: "insecure-form",

                    title: "Insecure Sensitive Form",

                    description:
                        "A sensitive information field was detected on an insecure webpage."
                }
            ],

            timestamp: Date.now()
        });

        await chrome.storage.local.set({

            privacyStatistics: statistics,

            privacyAlerts:
                alerts.slice(0, PRIVACY_MAX_ALERTS)
        });
    });
}

// ==========================================
// CLEAR PRIVACY HISTORY
// ==========================================

async function clearPrivacyHistory() {

    return queuePrivacyStorage(async () => {

        await chrome.storage.local.set({

            privacyStatistics:
                getPrivacyDefaultStatistics(),

            privacyAlerts: []
        });
    });
}

// ==========================================
// END OF PRIVACY GUARDIAN ENGINE
// ==========================================

// ==========================================
// ENGINE CONFIGURATION
// ==========================================

const FOCUS_RULE_START = 10000;

const FOCUS_RULE_END = 14999;

const TRACKING_ALARM = "screenTimeTracker";

const TRACKING_INTERVAL = 0.5;

let focusQueue = Promise.resolve();

let trackingQueue = Promise.resolve();

let privacyScanQueue = Promise.resolve();

const recentPrivacyScans = new Map();

const recentFormReports = new Map();

const PRIVACY_SCAN_INTERVAL = 10000;

const FORM_REPORT_INTERVAL = 60000;

const MAX_RECENT_RECORDS = 500;

// ==========================================
// SECTION 1
// DYNAMIC WEBSITE BLOCKING ENGINE
// ==========================================

function isFocusRule(rule) {

    return (

        (rule.id >= 1 && rule.id <= 10) ||

        (
            rule.id >= FOCUS_RULE_START &&
            rule.id <= FOCUS_RULE_END
        )
    );
}

// ==========================================
// QUEUE FOCUS MODE UPDATES
// ==========================================

function queueFocusUpdate(task) {

    const operation = focusQueue.then(task);

    focusQueue = operation.catch(error => {

        console.error(
            "Focus Mode Error:",
            error
        );
    });

    return operation;
}

// ==========================================
// REDIRECT RESTRICTED WEBSITES
// ==========================================

async function redirectIfRestricted(
    tabId,
    domains
) {

    try {

        const tab =
            await chrome.tabs.get(tabId);

        const currentURL =
            tab.pendingUrl || tab.url;

        if (

            currentURL &&

            matchesWebsite(
                currentURL,
                domains
            )

        ) {

            await chrome.tabs.update(

                tabId,

                {

                    url: chrome.runtime.getURL(
                        "blocked.html"
                    )
                }
            );
        }

    } catch (error) {

        console.warn(
            "Restricted Tab Unavailable:",
            error.message
        );
    }
}

// ==========================================
// APPLY DYNAMIC FOCUS RULES
// ==========================================

async function applyFocusRules(enabled) {

    const domains = [

        ...new Set(
            await getEnabledWebsites()
        )
    ];

    if (domains.length > 5000) {

        throw new Error(
            "Website limit exceeded."
        );
    }

    const existingRules =
        await chrome.declarativeNetRequest
            .getDynamicRules();

    const removeRuleIds = existingRules

        .filter(isFocusRule)

        .map(rule => rule.id);

    const newRules = domains.map(

        (domain, index) => ({

            id: FOCUS_RULE_START + index,

            priority: 1,

            action: {

                type: "block"
            },

            condition: {

                requestDomains: [
                    domain
                ],

                resourceTypes: [

                    "main_frame",

                    "sub_frame",

                    "media"
                ]
            }
        })
    );

    await chrome.declarativeNetRequest
        .updateDynamicRules({

            removeRuleIds: removeRuleIds,

            addRules: enabled
                ? newRules
                : []
        });

    await chrome.storage.local.set({

        focusEnabled: enabled
    });

    // Redirect currently open restricted tabs

    if (enabled) {

        const tabs =
            await chrome.tabs.query({});

        await Promise.all(

            tabs

                .filter(tab => {

                    const url =
                        tab.pendingUrl || tab.url;

                    return (

                        url &&

                        matchesWebsite(
                            url,
                            domains
                        )
                    );
                })

                .map(tab =>

                    redirectIfRestricted(
                        tab.id,
                        domains
                    )
                )
        );
    }

    console.log(

        "SocialSentry Focus Mode:",

        enabled ? "Enabled" : "Disabled"
    );

    return {

        enabled: enabled,

        count: enabled
            ? domains.length
            : 0
    };
}

// ==========================================
// CHECK WEBSITE RESTRICTIONS
// ==========================================

async function checkWebsite(tabId, url) {

    if (!url || tabId < 0) return;

    try {

        const result =
            await chrome.storage.local.get(
                "focusEnabled"
            );

        if (!result.focusEnabled) return;

        const domains =
            await getEnabledWebsites();

        if (matchesWebsite(url, domains)) {

            await redirectIfRestricted(
                tabId,
                domains
            );
        }

    } catch (error) {

        console.error(

            "Website Check Error:",

            error
        );
    }
}

// ==========================================
// INITIALIZE FOCUS ENGINE
// ==========================================

async function initializeFocusEngine() {

    await getWebsiteSettings();

    const result =
        await chrome.storage.local.get(
            "focusEnabled"
        );

    return applyFocusRules(

        // First installation only: enable by default. A deliberate OFF is retained.
        result.focusEnabled !== false
    );
}

// ==========================================
// SECTION 2
// SCREEN TIME TRACKING ENGINE
// ==========================================

async function startTracking() {

    try {

        const alarm =
            await chrome.alarms.get(
                TRACKING_ALARM
            );

        if (!alarm) {

            await chrome.alarms.create(

                TRACKING_ALARM,

                {

                    periodInMinutes:
                        TRACKING_INTERVAL
                }
            );
        }

    } catch (error) {

        console.error(

            "Tracking Initialization Error:",

            error
        );
    }
}

// ==========================================
// GET CURRENT DATE
// ==========================================

function getTodayDate() {

    const date = new Date();

    const year = date.getFullYear();

    const month = String(

        date.getMonth() + 1

    ).padStart(2, "0");

    const day = String(

        date.getDate()

    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// ==========================================
// RECORD ACTIVE BROWSING TIME
// ==========================================

async function recordScreenTime() {

    try {

        const idleState =
            await chrome.idle.queryState(60);

        if (idleState !== "active") {

            return;
        }

        const currentWindow =
            await chrome.windows.getLastFocused();

        if (!currentWindow.focused) {

            return;
        }

        const tabs =
            await chrome.tabs.query({

                active: true,

                windowId: currentWindow.id
            });

        const tab = tabs[0];

        if (!tab || !tab.url) return;

        const url = new URL(tab.url);

        if (

            url.protocol !== "https:" &&

            url.protocol !== "http:"

        ) {

            return;
        }

        const domain = url.hostname.replace(

            /^www\./,

            ""
        );

        const today = getTodayDate();

        const result =
            await chrome.storage.local.get(
                "screenTimeData"
            );

        const data =
            result.screenTimeData || {};

        if (!data[today]) {

            data[today] = {};
        }

        if (!data[today][domain]) {

            data[today][domain] = 0;
        }

        // Add approximately 30 seconds

        data[today][domain] += 30;

        await chrome.storage.local.set({

            screenTimeData: data
        });

        console.log(

            "SocialSentry Tracking:",

            domain,

            data[today][domain],

            "seconds"
        );

    } catch (error) {

        console.error(

            "Screen Time Error:",

            error
        );
    }
}

// ==========================================
// TRACKING ALARM LISTENER
// ==========================================

chrome.alarms.onAlarm.addListener(alarm => {

    if (alarm.name !== TRACKING_ALARM) {

        return;
    }

    trackingQueue = trackingQueue

        .then(recordScreenTime)

        .catch(error => {

            console.error(
                "Tracking Queue Error:",
                error
            );
        });
});

// ==========================================
// SECTION 3
// PRIVACY GUARDIAN SECURITY ENGINE
// ==========================================

// ==========================================
// INITIALIZE PRIVACY SETTINGS
// ==========================================

async function initializePrivacyEngine() {

    const settings =
        await getPrivacySettings();

    await savePrivacySettings(settings);

    await queuePrivacyStorage(async () => {

        const stored =
            await chrome.storage.local.get([

                "privacyStatistics",

                "privacyAlerts"
            ]);

        const updates = {};

        if (!stored.privacyStatistics) {

            updates.privacyStatistics =
                getPrivacyDefaultStatistics();
        }

        if (!Array.isArray(stored.privacyAlerts)) {

            updates.privacyAlerts = [];
        }

        if (Object.keys(updates).length > 0) {

            await chrome.storage.local.set(
                updates
            );
        }
    });

    console.log(

        "Privacy Guardian initialized:",

        settings.enabled
            ? "Enabled"
            : "Disabled"
    );

    return settings;
}

// ==========================================
// VALIDATE WEBSITE URL
// ==========================================

function isSupportedWebsite(url) {

    try {

        const parsed = new URL(url);

        return (

            parsed.protocol === "http:" ||

            parsed.protocol === "https:"
        );

    } catch {

        return false;
    }
}

// ==========================================
// CREATE TEMPORARY SCAN IDENTIFIER
// ==========================================

function getPrivacyScanKey(tabId, url) {

    try {

        const parsed = new URL(url);

        // Exclude credentials, paths,
        // query parameters and fragments.

        return `${tabId}:${parsed.origin}`;

    } catch {

        return null;
    }
}

// ==========================================
// CLEAN TEMPORARY SCAN CACHE
// ==========================================

function cleanRecentRecords(
    records,
    maximumAge
) {

    const now = Date.now();

    for (

        const [key, value]

        of records.entries()

    ) {

        if (

            now - value.timestamp >

            maximumAge

        ) {

            records.delete(key);
        }
    }

    while (

        records.size > MAX_RECENT_RECORDS

    ) {

        const firstKey =
            records.keys().next().value;

        records.delete(firstKey);
    }
}

// ==========================================
// CREATE WEBSITE WARNING
// ==========================================

function createPrivacyWarning(result) {

    if (!result || !result.risks.length) {

        return null;
    }

    // HTTP warnings are handled directly
    // by content.js.

    const suspiciousRisks = result.risks

        .filter(risk =>

            risk.type !== "insecure-http"
        );

    if (suspiciousRisks.length === 0) {

        return null;
    }

    const importantRisk =

        suspiciousRisks.find(risk =>

            risk.type === "brand-impersonation" ||

            risk.type === "embedded-credentials"

        ) || suspiciousRisks[0];

    const description = suspiciousRisks

        .map(risk => risk.description)

        .join(" ");

    return {

        type: importantRisk.type,

        title: importantRisk.title,

        description: description,

        level: result.level === "high"

            ? "high"

            : result.level === "medium"

                ? "medium"

                : "low"
    };
}

// ==========================================
// QUEUE PRIVACY SCANS
// ==========================================

function queuePrivacyScan(task) {

    const operation =
        privacyScanQueue.then(task);

    privacyScanQueue = operation.catch(

        error => {

            console.error(

                "Privacy Scan Queue Error:",

                error
            );
        }
    );

    return operation;
}

// ==========================================
// ANALYZE AND RECORD WEBSITE SECURITY
// ==========================================

async function scanWebsitePrivacy(
    tabId,
    url
) {

    return queuePrivacyScan(async () => {

        if (!isSupportedWebsite(url)) {

            return null;
        }

        const settings =
            await getPrivacySettings();

        if (!settings.enabled) {

            return null;
        }

        const result = analyzeWebsiteURL(

            url,

            settings
        );

        if (!result) return null;

        cleanRecentRecords(

            recentPrivacyScans,

            PRIVACY_SCAN_INTERVAL
        );

        const key =
            getPrivacyScanKey(tabId, url);

        if (!key) return null;

        const previous =
            recentPrivacyScans.get(key);

        const now = Date.now();

        // Avoid duplicate scan statistics
        // from navigation and page-ready events.

        const fingerprint = JSON.stringify({

            score: result.score,

            risks: result.risks.map(
                risk => risk.type
            )
        });

        if (

            previous &&

            previous.fingerprint === fingerprint &&

            now - previous.timestamp <
                PRIVACY_SCAN_INTERVAL

        ) {

            return result;
        }

        await recordPrivacyScan(result);

        recentPrivacyScans.set(

            key,

            {

                timestamp: now,

                fingerprint: fingerprint
            }
        );

        cleanRecentRecords(

            recentPrivacyScans,

            PRIVACY_SCAN_INTERVAL
        );

        console.log(

            "Privacy Guardian Scan:",

            result.hostname,

            result.level
        );

        return result;
    });
}

// ==========================================
// SEND SECURITY WARNING TO WEBPAGE
// ==========================================

async function sendPrivacyWarning(
    tabId,
    warning
) {

    if (!warning) return;

    try {

        await chrome.tabs.sendMessage(

            tabId,

            {

                type: "PRIVACY_WARNING",

                warningType: warning.type,

                title: warning.title,

                description: warning.description,

                level: warning.level
            },

            {

                frameId: 0
            }
        );

    } catch {

        // Content script may not be ready.
        // PRIVACY_PAGE_READY will request
        // the warning again after page load.
    }
}

// ==========================================
// HANDLE WEBSITE NAVIGATION
// ==========================================

async function handlePrivacyNavigation(
    tabId,
    url
) {

    try {

        if (!isSupportedWebsite(url)) {

            return;
        }

        const result =
            await scanWebsitePrivacy(
                tabId,
                url
            );

        if (!result) return;

        const warning =
            createPrivacyWarning(result);

        if (!warning) return;

        // Confirm that the tab has not
        // navigated to another website.

        const tab =
            await chrome.tabs.get(tabId);

        if (

            !tab.url ||

            getPrivacyScanKey(tabId, tab.url) !==

            getPrivacyScanKey(tabId, url)

        ) {

            return;
        }

        await sendPrivacyWarning(

            tabId,

            warning
        );

    } catch (error) {

        console.error(

            "Privacy Navigation Error:",

            error.message
        );
    }
}

// ==========================================
// SECTION 4
// SENSITIVE FORM PROTECTION
// ==========================================

async function handleInsecureFormReport(
    sender
) {

    const settings =
        await getPrivacySettings();

    if (

        !settings.enabled ||

        !settings.detectInsecureForms

    ) {

        return {

            success: false,

            error: "Form protection is disabled."
        };
    }

    if (

        !sender.tab ||

        sender.frameId !== 0 ||

        !isSupportedWebsite(sender.url)

    ) {

        return {

            success: false,

            error: "Invalid webpage."
        };
    }

    // Use the browser-provided sender URL.
    // Never accept a hostname from page input.

    const parsed = new URL(sender.url);

    const hostname = parsed.hostname;

    const key =
        `${sender.tab.id}:${parsed.origin}`;

    return queuePrivacyScan(async () => {

        cleanRecentRecords(

            recentFormReports,

            FORM_REPORT_INTERVAL
        );

        const previous =
            recentFormReports.get(key);

        const now = Date.now();

        if (

            previous &&

            now - previous.timestamp <
                FORM_REPORT_INTERVAL

        ) {

            return {

                success: true,

                duplicate: true
            };
        }

        // Confirm protection is still enabled.

        const currentSettings =
            await getPrivacySettings();

        if (

            !currentSettings.enabled ||

            !currentSettings.detectInsecureForms

        ) {

            return {

                success: false,

                error: "Form protection is disabled."
            };
        }

        // Save only the website hostname
        // and security warning information.

        await recordInsecureForm(hostname);

        recentFormReports.set(

            key,

            {

                timestamp: now
            }
        );

        cleanRecentRecords(

            recentFormReports,

            FORM_REPORT_INTERVAL
        );

        console.log(

            "Sensitive Form Warning:",

            hostname
        );

        return {

            success: true
        };
    });
}

// ==========================================
// SECTION 5
// PRIVACY SETTINGS MANAGEMENT
// ==========================================

async function updatePrivacySettings(
    newSettings
) {

    const current =
        await getPrivacySettings();

    const allowedKeys = [

        "enabled",

        "detectInsecureHTTP",

        "detectSuspiciousURLs",

        "detectInsecureForms"
    ];

    const updated = {
        ...current
    };

    for (const key of allowedKeys) {

        if (

            typeof newSettings?.[key] ===
                "boolean"

        ) {

            updated[key] =
                newSettings[key];
        }
    }

    await savePrivacySettings(updated);

    recentPrivacyScans.clear();

    recentFormReports.clear();

    return {

        success: true,

        settings: updated
    };
}

// ==========================================
// GET PRIVACY DASHBOARD DATA
// ==========================================

async function getPrivacyDashboardData() {

    const settings =
        await getPrivacySettings();

    const stored =
        await chrome.storage.local.get([

            "privacyStatistics",

            "privacyAlerts"
        ]);

    return {

        success: true,

        settings: settings,

        statistics: {

            ...getPrivacyDefaultStatistics(),

            ...(stored.privacyStatistics || {})
        },

        alerts: Array.isArray(
            stored.privacyAlerts
        )

            ? stored.privacyAlerts

            : []
    };
}

// ==========================================
// SECTION 6
// BROWSER NAVIGATION LISTENERS
// ==========================================

// Detect completed top-level navigation

chrome.webNavigation.onCommitted.addListener(

    details => {

        if (details.frameId !== 0) {

            return;
        }

        checkWebsite(

            details.tabId,

            details.url
        );

        handlePrivacyNavigation(

            details.tabId,

            details.url
        );
    }
);

// Detect navigation inside single-page apps

chrome.webNavigation
    .onHistoryStateUpdated.addListener(

        details => {

            if (details.frameId !== 0) {

                return;
            }

            checkWebsite(

                details.tabId,

                details.url
            );

            handlePrivacyNavigation(

                details.tabId,

                details.url
            );
        }
    );

// Preserve dynamic website blocking

chrome.tabs.onUpdated.addListener(

    (tabId, changeInfo) => {

        if (changeInfo.url) {

            checkWebsite(

                tabId,

                changeInfo.url
            );
        }
    }
);

// Remove temporary records when tabs close

chrome.tabs.onRemoved.addListener(tabId => {

    const prefix = `${tabId}:`;

    for (const key of recentPrivacyScans.keys()) {

        if (key.startsWith(prefix)) {

            recentPrivacyScans.delete(key);
        }
    }

    for (const key of recentFormReports.keys()) {

        if (key.startsWith(prefix)) {

            recentFormReports.delete(key);
        }
    }
});

// ==========================================
// SECTION 7
// EXTENSION MESSAGE HANDLER
// ==========================================

function isExtensionPage(sender) {
    // Only accept privileged messages from this extension's own pages.
    // Chrome normally provides sender.url; use sender.origin only if
    // the URL is absent, never to override a mismatching URL.
    const extensionOrigin = chrome.runtime.getURL("").replace(/\/$/, "");
    if (sender.id !== chrome.runtime.id) return false;
    if (typeof sender.url === "string" && sender.url) {
        return sender.url.startsWith(extensionOrigin + "/");
    }
    return sender.origin === extensionOrigin;
}

chrome.runtime.onMessage.addListener(

    (message, sender, sendResponse) => {

        if (sender.id !== chrome.runtime.id) {

            return;
        }

        if (

            !message ||

            typeof message.type !== "string"

        ) {

            return;
        }

        // Exam Mode has its own queue and temporary rule IDs.
        if (message.type.startsWith("EXAM_")) {
            if (!isExtensionPage(sender)) {
                sendResponse({ success: false, error: "Open the SocialSentry extension page." });
                return;
            }
            globalThis.socialSentryExamRequest(message).then(sendResponse).catch(error => {
                sendResponse({ success: false, error: error.message || "Exam Mode error." });
            });
            return true;
        }

        let operation;

        switch (message.type) {

            case "PING":
                if (!isExtensionPage(sender)) {
                    sendResponse({ success: false, error: "Open the SocialSentry extension page." });
                    return;
                }
                operation = ensureStartupProtection().then(()=>({
                    success:true, engine:"SocialSentry V2.0.1 integrated"
                }));
                break;


            // ==============================
            // FOCUS MODE
            // ==============================

            case "SET_FOCUS_MODE":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = queueFocusUpdate(

                    () => applyFocusRules(

                        message.enabled === true
                    )

                ).then(result => ({

                    success: true,

                    ...result
                }));

                break;

            case "REFRESH_FOCUS_RULES":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = queueFocusUpdate(

                    initializeFocusEngine

                ).then(result => ({

                    success: true,

                    ...result
                }));

                break;

            // ==============================
            // PRIVACY PAGE ANALYSIS
            // ==============================

            case "PRIVACY_PAGE_READY":

                if (

                    !sender.tab ||

                    sender.frameId !== 0 ||

                    !isSupportedWebsite(sender.url)

                ) {

                    sendResponse({

                        success: false,

                        error: "Invalid webpage."
                    });

                    return;
                }

                operation = scanWebsitePrivacy(

                    sender.tab.id,

                    sender.url

                ).then(result => ({

                    success: true,

                    warning:
                        createPrivacyWarning(result)
                }));

                break;

            // ==============================
            // INSECURE FORM REPORT
            // ==============================

            case "REPORT_INSECURE_FORM":

                operation =
                    handleInsecureFormReport(
                        sender
                    );

                break;

            // ==============================
            // GET PRIVACY SETTINGS
            // ==============================

            case "GET_PRIVACY_SETTINGS":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = getPrivacySettings()

                    .then(settings => ({

                        success: true,

                        settings: settings
                    }));

                break;

            // ==============================
            // UPDATE PRIVACY SETTINGS
            // ==============================

            case "SET_PRIVACY_SETTINGS":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = queuePrivacyScan(

                    () => updatePrivacySettings(

                        message.settings
                    )
                );

                break;

            // ==============================
            // TOGGLE PRIVACY GUARDIAN
            // ==============================

            case "SET_PRIVACY_MODE":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = queuePrivacyScan(

                    () => updatePrivacySettings({

                        enabled:
                            message.enabled === true
                    })
                );

                break;

            // ==============================
            // GET DASHBOARD SECURITY DATA
            // ==============================

            case "GET_PRIVACY_DATA":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation =
                    getPrivacyDashboardData();

                break;

            // ==============================
            // CLEAR SECURITY ALERT HISTORY
            // ==============================

            case "CLEAR_PRIVACY_HISTORY":

                if (!isExtensionPage(sender)) {
                    sendResponse({
                        success: false,
                        error: "Request must come from a SocialSentry extension page."
                    });
                    return;
                }

                operation = queuePrivacyScan(

                    async () => {

                        await clearPrivacyHistory();

                        recentPrivacyScans.clear();

                        recentFormReports.clear();

                        return {

                            success: true
                        };
                    }
                );

                break;

            default:
                if (isExtensionPage(sender)) {
                    sendResponse({ success: false, error: "Unknown SocialSentry message type." });
                }
                return;
        }

        Promise.resolve(operation)

            .then(result => {

                sendResponse(result);
            })

            .catch(error => {

                console.error(

                    "SocialSentry Message Error:",

                    error
                );

                sendResponse({

                    success: false,

                    error: error.message ||
                        "Unexpected error."
                });
            });

        // Keep message channel open
        // for asynchronous operations.

        return true;
    }
);

// ==========================================
// SECTION 8
// EXTENSION INITIALIZATION
// ==========================================

// V2.0.1: initialize only the Content Safety rule group on install/startup.
// Keep the same rule list, IDs, normalization and lock as the settings page.
const initializeContentSafetyEngine = (() => {
  const RULE_IDS = {adult:20000,gambling:20001,custom:20002,demo:20003};
  const STORAGE_KEY="contentSafetySettings", MAX_CUSTOM=200;
  // Small, local starter lists for blocking only. No requests or visits are made to these domains.
  const LISTS = {
    adult:["pornhub.com","xvideos.com","xnxx.com","xhamster.com","redtube.com","youporn.com","tube8.com","spankbang.com","onlyfans.com","chaturbate.com"],
    gambling:["bet365.com","betway.com","stake.com","1xbet.com","888casino.com","pokerstars.com","bwin.com","williamhill.com","betfair.com","22bet.com"]
  };
  const defaults={enabled:true,adult:true,gambling:true,custom:[],demo:false,scanPages:true};
  const managedRuleIds=Object.values(RULE_IDS);
  const normalizeDomain=value=>{
    if(typeof value!=="string")return null;
    let input=value.trim().toLowerCase();
    if(!input || input.length>253 || /\s|\*|@/.test(input))return null;
    try{
      if(!/^https?:\/\//i.test(input))input="https://"+input;
      const url=new URL(input);
      if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.port)return null;
      const host=url.hostname.replace(/^www\./,"").replace(/\.$/,"");
      if(host.length>253||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))return null;
      return host;
    }catch{return null;}
  };
  function clean(raw){
    const r=raw&&typeof raw==="object"?raw:{};
    const custom=Array.isArray(r.custom)?[...new Set(r.custom.map(normalizeDomain).filter(Boolean))].slice(0,MAX_CUSTOM):[];
    return{enabled:r.enabled===true,adult:r.adult!==false,gambling:r.gambling!==false,custom,demo:r.enabled===true&&r.demo===true,scanPages:r.scanPages!==false};
  }
  function makeRule(name,domains){
    if(!domains.length)return null;
    return{id:RULE_IDS[name],priority:2,action:{type:"block"},condition:{requestDomains:[...new Set(domains)].sort(),resourceTypes:["main_frame","sub_frame","media"]}};
  }
  function expectedRules(s){
    if(!s.enabled)return [];
    return [s.adult&&makeRule("adult",LISTS.adult),s.gambling&&makeRule("gambling",LISTS.gambling),makeRule("custom",s.custom),s.demo&&makeRule("demo",["example.com"])].filter(Boolean);
  }
  const ours=r=>managedRuleIds.includes(r.id);
  // Ignore Chrome's ordering of resource types, domains and rule objects.
  function signature(rules){
    return JSON.stringify(rules.map(r=>({id:r.id,priority:r.priority,action:r.action.type,domains:[...(r.condition.requestDomains||[])].sort(),resources:[...(r.condition.resourceTypes||[])].sort()})).sort((a,b)=>a.id-b.id));
  }

  let queue=Promise.resolve();
  async function reconcile(){
    const saved=(await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    const next=clean(saved && typeof saved==="object" ? saved : defaults);
    const oldRules=(await chrome.declarativeNetRequest.getDynamicRules()).filter(ours);
    const newRules=expectedRules(next);
    const changed=signature(oldRules)!==signature(newRules);
    if(changed){
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds:oldRules.map(r=>r.id),addRules:newRules});
    }
    if(!saved || JSON.stringify(saved)!==JSON.stringify(next)){
      try{await chrome.storage.local.set({[STORAGE_KEY]:next});}
      catch(error){
        if(changed){
          try{await chrome.declarativeNetRequest.updateDynamicRules({
            removeRuleIds:newRules.map(r=>r.id),addRules:oldRules});}
          catch(e){console.error("Content Safety rule rollback:",e);}
        }
        throw error;
      }
    }
    const confirmed=(await chrome.declarativeNetRequest.getDynamicRules()).filter(ours);
    if(signature(confirmed)!==signature(newRules))throw new Error("Content Safety rule synchronization failed.");
    return next;
  }
  return function(){
    const operation=queue.then(()=>globalThis.navigator?.locks?.request
      ? globalThis.navigator.locks.request("socialsentry-content-safety",reconcile)
      : reconcile());
    queue=operation.catch(()=>{});
    return operation;
  };
})();

// First use waits for initialization. Reopening the popup never overrides a saved OFF.
let startupProtectionPromise=null;
function ensureStartupProtection(){
  if(!startupProtectionPromise){
    startupProtectionPromise=Promise.all([
      queueFocusUpdate(initializeFocusEngine),
      initializeContentSafetyEngine()
    ]).catch(error=>{startupProtectionPromise=null;throw error;});
  }
  return startupProtectionPromise;
}

async function initializeSocialSentry() {

    console.log(

        "Initializing SocialSentry V2.0.1..."
    );

    const results = await Promise.allSettled([

        ensureStartupProtection(),

        startTracking(),

        initializePrivacyEngine()
    ]);

    results.forEach((result, index) => {

        if (result.status === "rejected") {

            console.error(

                "Engine Initialization Error:",

                index,

                result.reason
            );
        }
    });

    const initialized = results.every(

        result => result.status === "fulfilled"
    );

    console.log(

        initialized

            ? "SocialSentry V2.0.1 initialization completed."

            : "SocialSentry initialized with errors."
    );
}

// Initialize after installation or update

chrome.runtime.onInstalled.addListener(

    () => {

        initializeSocialSentry();
    }
);

// Initialize when Chrome starts

chrome.runtime.onStartup.addListener(

    () => {

        initializeSocialSentry();
    }
);

// Ensure tracking alarm exists when
// the service worker becomes active.

startTracking();

// ==========================================
// END OF SOCIALSENTRY V1.6.1
// CENTRAL BACKGROUND ENGINE
// ==========================================

// =============================================================
// V1.9.0 EXAM SESSION ENGINE — independent of Focus and Content Safety
// =============================================================
(() => {
  "use strict";
  const KEY="examSession", HISTORY="examHistory", RULE_ID=30000, ALARM="socialSentryExamEnd";
  const MAX_HISTORY=50;
  let queue=Promise.resolve();
  function serial(fn){
    const job=queue.then(fn);
    queue=job.catch(()=>{});
    return job;
  }
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,Number.isFinite(n)?n:min));
  function cleanSession(s){
    if(!s||!["running","paused"].includes(s.status)||!Number.isFinite(s.durationMs)||s.durationMs<60000||s.durationMs>180*60000)return null;
    if(!Number.isFinite(s.startedAt)||!Number.isFinite(s.remainingMs)||s.status==="running"&&!Number.isFinite(s.endsAt))return null;
    return{id:String(s.id||s.startedAt),status:s.status,topic:String(s.topic||"Study session").slice(0,80),durationMs:s.durationMs,
      remainingMs:clamp(s.remainingMs,0,s.durationMs),startedAt:s.startedAt,endsAt:s.status==="running"?s.endsAt:0,
      domains:Array.isArray(s.domains)?[...new Set(s.domains.map(normalizeDomain).filter(Boolean))].slice(0,5000):[]};
  }
  async function load(){
    const data=await chrome.storage.local.get([KEY,HISTORY,"focusEnabled"]);
    return {session:cleanSession(data[KEY]),history:Array.isArray(data[HISTORY])?data[HISTORY].filter(x=>x&&typeof x==="object").slice(0,MAX_HISTORY):[],focusEnabled:data.focusEnabled===true};
  }
  function left(s,now=Date.now()){
    if(!s)return 0;
    return s.status==="running"?clamp(s.endsAt-now,0,s.remainingMs):s.remainingMs;
  }
  function ruleFor(s){
    return s?.status==="running"&&left(s)>0&&s.domains.length?{
      id:RULE_ID,priority:3,action:{type:"block"},
      condition:{requestDomains:[...s.domains].sort(),resourceTypes:["main_frame","sub_frame","media"]}
    }:null;
  }
  function sameRule(a,b){
    if(!a||!b)return a===b;
    return a.id===b.id&&a.priority===b.priority&&a.action.type===b.action.type&&
      JSON.stringify([...(a.condition.requestDomains||[])].sort())===JSON.stringify([...(b.condition.requestDomains||[])].sort())&&
      JSON.stringify([...(a.condition.resourceTypes||[])].sort())===JSON.stringify([...(b.condition.resourceTypes||[])].sort());
  }
  async function enact(session){
    // Do not alter any existing Focus/Content Safety rules.
    const rules=await chrome.declarativeNetRequest.getDynamicRules();
    const old=rules.find(r=>r.id===RULE_ID)||null;
    const wanted=ruleFor(session);
    if(!sameRule(old,wanted)){
      await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds:old?[RULE_ID]:[],addRules:wanted?[wanted]:[]});
    }
    const alarm=await chrome.alarms.get(ALARM);
    if(session?.status==="running"){
      if(!alarm||Math.abs((alarm.scheduledTime||0)-session.endsAt)>1000)await chrome.alarms.create(ALARM,{when:Math.max(Date.now()+1,session.endsAt)});
    }else if(alarm){await chrome.alarms.clear(ALARM);}
  }
  async function commit(previous,next,history){
    // Reconcile browser state from saved state if any operation fails.
    try{
      await enact(next);
      await chrome.storage.local.set({[KEY]:next,[HISTORY]:history.slice(0,MAX_HISTORY)});
    }catch(error){
      try{const actual=await load();await enact(actual.session);}catch(e){console.warn("Exam recovery:",e.message);}
      throw error;
    }
  }
  function archive(s,history,status,now){
    return [{id:s.id,topic:s.topic,startedAt:s.startedAt,finishedAt:status==="completed"?Math.min(now,s.endsAt||now):now,
      plannedMs:s.durationMs,elapsedMs:status==="completed"?s.durationMs:s.durationMs-left(s,now),status},...history.filter(x=>x.id!==s.id)].slice(0,MAX_HISTORY);
  }
  async function reconcile(){
    const data=await load();
    const s=data.session;
    if(s?.status==="running"&&left(s)===0){
      const history=archive(s,data.history,"completed",Date.now());
      await commit(s,null,history);
      return {...data,session:null,history};
    }
    // Restores the end alarm and the correct independent rule after an extension/browser restart.
    await enact(s);
    return data;
  }
  function response(data){return {success:true,session:data.session,history:data.history,focusEnabled:data.focusEnabled};}
  async function handle(m){
    let data=await reconcile(),s=data.session,history=data.history;
    const now=Date.now();
    switch(m.type){
      case "EXAM_GET":return response(data);
      case "EXAM_START":{
        if(s)throw new Error("Finish or end the current session first.");
        const minutes=Number(m.minutes);
        if(!Number.isInteger(minutes)||minutes<1||minutes>180)throw new Error("Choose 1 to 180 whole minutes.");
        const domains=[...new Set((await getEnabledWebsites()).map(normalizeDomain).filter(Boolean))].slice(0,5000);
        const durationMs=minutes*60000;
        const next={id:String(now)+"-"+Math.random().toString(36).slice(2,10),status:"running",topic:String(m.topic||"").trim().slice(0,80)||"Study session",durationMs,remainingMs:durationMs,startedAt:now,endsAt:now+durationMs,domains};
        await commit(s,next,history);return response({...data,session:next});
      }
      case "EXAM_PAUSE":{
        if(s?.status!=="running")throw new Error("No running session.");
        const remainingMs=left(s,now);
        if(!remainingMs){return response(await reconcile());}
        const next={...s,status:"paused",remainingMs,endsAt:0};
        await commit(s,next,history);return response({...data,session:next});
      }
      case "EXAM_RESUME":{
        if(s?.status!=="paused")throw new Error("No paused session.");
        const next={...s,status:"running",endsAt:now+s.remainingMs};
        await commit(s,next,history);return response({...data,session:next});
      }
      case "EXAM_END":{
        if(!s)return response(data);
        history=archive(s,history,"ended early",now);
        await commit(s,null,history);return response({...data,session:null,history});
      }
      case "EXAM_CLEAR_HISTORY":{
        await chrome.storage.local.set({[HISTORY]:[]});return response({...data,history:[]});
      }
      default:throw new Error("Unknown Exam Mode request.");
    }
  }
  globalThis.socialSentryExamRequest=m=>serial(()=>handle(m));
  function wake(){serial(reconcile).catch(e=>console.warn("Exam Mode initialization:",e.message));}
  chrome.alarms.onAlarm.addListener(alarm=>{
    if(alarm.name===ALARM)wake();
    // Existing 30-second tracking alarm is a backup if expiry alarm delivery is delayed.
    else if(alarm.name===TRACKING_ALARM)serial(async()=>{
      const data=await load();
      if(data.session?.status==="running"&&left(data.session)===0)await reconcile();
    }).catch(e=>console.warn("Exam expiry check:",e.message));
  });
  chrome.runtime.onInstalled.addListener(wake);
  chrome.runtime.onStartup.addListener(wake);
  wake();
})();
