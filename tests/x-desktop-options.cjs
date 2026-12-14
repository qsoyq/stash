const assert = require('node:assert/strict');
const { renderX } = require('./x-helpers.js');

// Sanitized desktop shell. The rail is outside header, and the inner grid
// shares the space left by it between the timeline and the right sidebar.
const html = `<!doctype html><style>
    body { margin:0; min-height:3000px }
    .grid { display:grid; width:min(1024px,100%); grid-template-columns:var(--x-main-column-width) minmax(0,1fr) }
    .blank { height:40px }
    @media(max-width:999px) { .grid { grid-template-columns:1fr } }
</style><div class="group/app-frame">
    <div class="w-(--x-sidebar-expanded)"><nav><a href="/home">Home</a><a id="grok" href="/i/grok">Grok</a>
        <a id="premium" href="/i/premium_sign_up">Premium</a><a id="verified" href="/i/verified-orgs-signup">Verified Orgs</a>
        <a id="jobs" href="/jobs">Jobs</a><a id="compose-link" href="/compose/post">Post</a>
        <a id="notifications" href="/notifications">Notifications<span id="badge">2</span></a><a id="messages" href="/i/chat">Chat</a></nav>
        <div><button id="account" aria-label="账号菜单">Account</button></div></div>
    <div class="grid grid-cols-[var(--x-main-column-width)]" style="--x-main-column-width:600px">
        <main class="max-w-(--x-main-column-width)">
            <header class="x-page-header-surface"><div role="tablist">Tabs</div></header>
            <div id="composer"><form><input type="file" accept="image/png,video/mp4"></form></div>
            <article><div id="blank" class="blank"></div><span><a class="x-link active text-secondary" href="/u/status/1">Date</a></span>
                <div class="@container/post"><button id="ask"><svg width="20" height="20"><path d="m9.27 15.28 7.98-5.92"/></svg></button></div>
                <button id="translate">翻译帖子</button><div class="whitespace-pre-wrap"><button id="literal">翻译帖子</button></div>
                <a href="/i/grok" id="inline">Grok</a><button aria-label="聊天" id="action">Chat</button></article>
            <article><div class="blank" id="reply"></div><span><a class="x-link active text-secondary" href="/u/status/2">Date</a></span></article>
            <article><div class="blank" id="other"></div><span><a class="x-link active text-secondary" href="https://example.org/u/status/1">External</a></span></article>
            <article><div class="blank" id="quote"></div><div data-slot="embedded-tweet-frame"><span><a class="x-link active text-secondary" href="/u/status/1">Quote</a></span></div></article>
        </main><aside><input id="search"><section id="trends"><div><section aria-labelledby="label"><h2 class="sr-only" id="label">Trends</h2>
            <a href="/search?q=test">Topic</a></section></div><a href="/explore">More</a></section>
            <section id="follow"><div><h2>Who to follow</h2></div><div><button>Follow</button></div><a href="/i/connect_people?source=sidebar">More</a></section>
            <nav id="terms"><span><a href="/tos">Terms</a></span><span><a href="https://x.com/privacy">Privacy</a></span>Cookies</nav>
            <nav id="help"><a href="/privacy">Privacy</a></nav>
            <section id="keep"><a href="/search?q=other">Other</a></section></aside>
    </div></div>
    <div data-slot="xds-dock-window"><button id="chat" aria-label="聊天" aria-expanded="false">Chat</button></div>
    <div data-slot="xds-dock-window"><button id="drawer" aria-label="展开 Grok" aria-expanded="false">Grok</button></div>`;

// The classic composer also has a scrolling tablist. Its controls belong to the composer.
const tabs = '<nav><div data-testid="ScrollSnap-List" role="tablist"><button role="tab">Tab</button></div></nav>';
const editor = '<div data-testid="tweetTextarea_0" role="textbox">Text</div><div data-testid="toolBar">' + tabs + '</div>';
const classic = `<!doctype html><style>body{margin:0}header{position:fixed}</style>
    <header role="banner">Rail</header><main role="main"><div data-testid="primaryColumn"><div>
        <div style="position:sticky;top:0"><div id="timeline" style="height:54px">${tabs}<button id="add">+</button></div>
            <div style="position:absolute"><button role="status">Updates</button></div></div>
        <div id="composer" style="height:120px"><div>${editor}</div></div>
        <div><section role="region"><article>Post<div id="reply">${editor}</div></article></section></div>
        <div role="dialog">${editor}</div>
    </div></div></main>`;

module.exports = async function checkDesktopOptions(browser, engine) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const switches = { grok: 'hide_nav_grok', account: 'hide_account_menu', composer: 'hide_home_composer',
        premium: 'hide_nav_premium', verified: 'hide_nav_verified_orgs', jobs: 'hide_nav_jobs',
        ask: 'hide_grok_actions', translate: 'hide_translate_button', badge: 'hide_notification_badge',
        notifications: 'hide_nav_notifications', messages: 'hide_nav_messages', trends: 'hide_sidebar_trends', drawer: 'hide_grok_drawer', chat: 'hide_chat_drawer' };
    const url = 'https://x.com/home';
    let body;
    const load = async (options, markup = html) => {
        body = (await renderX(page, markup, options, url)).body;
        await page.goto(url);
    };
    const check = async hidden => {
        for (const id of [...Object.keys(switches), 'inline', 'action', 'literal', 'compose-link', 'search', 'keep', 'follow', 'terms', 'help']) {
            assert.equal(await page.locator('#' + id).isVisible(), !hidden.includes(id), id + ' visibility');
        }
    };
    const resize = width => page.setViewportSize({ width, height: 900 });
    try {
        await page.route('**/*', route => route.fulfill({ body, contentType: 'text/html; charset=utf-8' }));
        await load({ block_ads_and_recommendations: true });
        await check(['follow', 'terms']);
        await page.locator('#follow a').evaluate(link => link.setAttribute('href', '/i/connect_people'));
        await check(['follow', 'terms']);
        await page.locator('#follow a').evaluate(link => link.setAttribute('href', '/explore'));
        await check(['terms']);
        for (const [id, key] of Object.entries(switches)) {
            await load({ [key]: true });
            await check(id === 'notifications' ? ['notifications', 'badge'] : [id]);
        }
        for (const hide_top_nav of [false, true]) for (const hide_home_composer of [false, true]) {
            await load({ hide_top_nav, hide_home_composer, hide_chat_drawer: true });
            const home = async () => {
                assert.equal(await page.locator('main header').isVisible(), !hide_top_nav);
                assert.equal(await page.locator('#composer').isVisible(), !hide_home_composer);
                assert(await page.locator('#compose-link').isVisible());
            };
            await home();
            await page.locator('main header').evaluate(header => {
                header.className = '';
                header.setAttribute('data-page-header', '');
                header.innerHTML = '<button data-pinned-timeline="for-you">For you</button><button>Following</button><button>+</button>';
            });
            await home();
            await page.evaluate(() => history.pushState({}, '', '/explore'));
            assert(await page.locator('main header').isVisible());
            assert(await page.locator('#composer').isVisible());
            await page.evaluate(() => history.pushState({}, '', '/'));
            await home();
            await page.locator('main header').evaluate(header => { header.innerHTML = '<input type="search">'; });
            assert(await page.locator('main header input').isVisible());
        }
        for (const hide_top_nav of [false, true]) for (const hide_home_composer of [false, true]) {
            await page.setViewportSize({ width: 942, height: 561 });
            await load({ hide_top_nav, hide_home_composer, hide_chat_drawer: true }, classic);
            const checkClassic = async home => {
                const showTabs = !home || !hide_top_nav, showComposer = !home || !hide_home_composer;
                for (const selector of ['#timeline [role=tab]', '#add']) assert.equal(await page.locator(selector).isVisible(), showTabs, selector);
                assert.equal(await page.locator('#composer nav').isVisible(), showComposer, 'composer toolbar');
                for (const selector of ['header', '[role=status]', '#reply nav', '[role=dialog] nav']) assert(await page.locator(selector).isVisible(), selector);
                assert.equal((await page.locator('article').boundingBox()).y, (showTabs ? 54 : 0) + (showComposer ? 120 : 0));
            };
            await checkClassic(true);
            await resize(1440);
            for (const path of ['/explore', '/u', '/u/status/1', '/home']) {
                await page.evaluate(path => history.pushState({}, '', path), path);
                await checkClassic(path === '/home');
            }
            await page.locator('main').evaluate(main => main.replaceWith(main.cloneNode(true)));
            await checkClassic(true);
        }
        await load({ hide_floating_post_button: true });
        await check(['compose-link']);
        const railHidden = ['grok', 'account', 'premium', 'verified', 'jobs', 'notifications', 'messages', 'badge', 'compose-link'];
        await load({ hide_bottom_bar: true, hide_bottom_bar_on_scroll: true });
        await check(railHidden);
        await load({ hide_bottom_bar_on_scroll: true });
        await check([]);
        const scroll = async (y, visible) => {
            await page.evaluate(y => window.scrollTo(0, y), y);
            await page.locator('#compose-link').waitFor({ state: visible ? 'visible' : 'hidden', timeout: 3000 });
            await check(visible ? [] : railHidden);
        };
        await scroll(250, false);
        await scroll(150, true);
        await scroll(300, false);
        await page.evaluate(() => window.__stashXBlocker.destroy());
        await check([]);
        await resize(390);
        await load({ hide_bottom_bar: true, hide_floating_post_button: true });
        await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin',
            '<header role="banner"><nav data-testid="BottomBar"><a id="mobile-home" href="/home">Home</a></nav></header>' +
            '<a id="mobile-post" data-testid="FloatingActionButtonBase" href="/compose/post">Post</a>'));
        for (const id of ['mobile-home', 'mobile-post']) {
            const entry = page.locator('#' + id);
            assert.equal(await entry.count(), 1);
            await entry.waitFor({ state: 'hidden', timeout: 3000 });
        }
        await resize(1440);
        // Legacy payloads keep independent mobile switches even with the new script.
        await load({ hide_bottom_grok: true, hide_bottom_bar: true, hide_bottom_bar_on_scroll: true, hide_floating_post_button: true });
        await check([]);
        await resize(900);
        await check([]);
        await resize(1440);
        await load({ ...Object.fromEntries(Object.values(switches).map(key => [key, true])),
            enable_double_tap_back: true });
        await check(Object.keys(switches));
        await page.locator('#chat').evaluate(el => el.setAttribute('aria-expanded', 'true'));
        assert(await page.locator('#chat').isVisible(), 'Do not hide an open dock');
        await page.evaluate(() => history.pushState({}, '', '/u/status/1'));
        await page.locator('#composer').waitFor({ state: 'visible' });
        for (const id of ['reply', 'other', 'quote']) {
            await page.locator('#' + id).dblclick();
            assert(page.url().endsWith('/u/status/1'), id + ' navigated');
        }
        await page.locator('#blank').dblclick();
        await page.waitForURL(url);
        await page.waitForFunction(() => !document.querySelector('#composer').offsetHeight);
        await page.evaluate(() => window.__stashXBlocker.destroy());
        await check([]);
        assert.deepEqual(errors, []);
        console.log(engine.name() + ': PASS modern desktop rail, dock, composer, trends, toggle isolation and detail double-click');
    } finally { await page.close(); }
};
