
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
