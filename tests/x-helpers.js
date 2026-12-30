// Shared by the browser fixtures and Node. Direct function access is for pure
// decisions and fixtures that need a controlled Window or animation clock.
function xFunctions(source, realm = globalThis, globals = {}) {
    const environment = { $script: { type: 'fixture' }, $done() {}, ...globals };
    return new realm.Function(...Object.keys(environment), `${source}
        return { getXOptions, splitXOptions, nextScrollState, filterXTimelinePayload, filterXSSRPayload, LAYOUT_DIAGNOSTICS_URL, X_SCRIPT_VERSION,
            removeAds: (document, options, diagnostic) => removeAds(document, splitXOptions(options), diagnostic),
            removeAdsCode: options => removeAdsCode({ options: splitXOptions(options)?.layout || {}, navigation: getXNavigationSelectors() },
                { subscribeXRoute, nextScrollState }) };`)(...Object.values(environment));
}

function disabledXOptions(defaults) {
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, typeof value === 'boolean' ? false : value]));
}

// Self-contained so Playwright can execute it in the DOMParser's realm.
async function runXResponse({ source, body, url = 'https://x.com/home', argument, contentType = 'text/html',
    type = 'response', httpClient, failBody = false }) {
    const calls = [], logs = [];
    let reads = 0;
    const response = {
        headers: { 'Content-Type': contentType },
        get body() {
            reads++;
            if (failBody) throw new Error('private-body');
            return body;
        },
    };
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    const script = new AsyncFunction('$request', '$response', '$script', '$argument', '$done', '$httpClient', 'console', source);
    await script({ url }, response, { type }, argument, value => calls.push(value), httpClient,
        { log: (...args) => logs.push(args.join(' ')) });
    await Promise.resolve();
    if (calls.length !== 1) throw new Error(`Expected one $done call, received ${calls.length}`);
    return { result: calls[0], logs, reads };
}

if (typeof module !== 'undefined') {
    const source = require('node:fs').readFileSync(require.resolve('../script/ad/x.js'), 'utf8');
    const disabled = disabledXOptions(xFunctions(source).getXOptions());
    async function renderX(page, body, settings, url = 'https://x.com/u/status/101') {
        const argument = JSON.stringify({ ...disabled, ...settings });
        const { result } = await page.evaluate(runXResponse, { source, body, url, argument });
        return result;
    }
    module.exports = { source, xFunctions, runXResponse, renderX };
}
