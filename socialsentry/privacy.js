
// ==========================================
// SOCIALSENTRY V1.6.0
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
