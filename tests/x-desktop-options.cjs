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
        // SSR TweetDetail embeds both pre-rendered ad articles and serialized Relay payloads.
        const detailUrl = 'https://x.com/author/status/101';
        const ssrPayload = {
            data: {
                threaded_conversation_with_injections_v2: {
                    id: 'RankedRepliesProduct-Timeline',
                    instructions: [
                        { __typename: 'TimelineClearCache' },
                        {
                            __typename: 'TimelineAddEntries',
                            entries: [
                                { entry_id: 'tweet-101', content: { __typename: 'TimelineTimelineItem', itemContent: { __typename: 'TimelineTweet', tweet_results: { rest_id: '101' } } } },
                                {
                                    entry_id: 'conversationthread-202',
                                    content: {
                                        __typename: 'TimelineTimelineModule',
                                        items: [{
                                            entry_id: 'conversationthread-202-tweet-202',
                                            item: { __typename: 'TimelineTimelineItem', itemContent: { __typename: 'TimelineTweet', tweet_results: { rest_id: '202', note: '</script>' } } },
                                        }],
                                    },
                                },
                                {
                                    entry_id: 'conversationthread-303',
                                    content: {
                                        __typename: 'TimelineTimelineModule',
                                        items: [{
                                            entry_id: 'conversationthread-303-promoted-tweet-303-abc',
                                            item: {
                                                __typename: 'TimelineTimelineItem',
                                                itemContent: {
                                                    __typename: 'TimelineTweet',
                                                    promotedMetadata: { impression_id: 'abc' },
                                                    tweet_results: { rest_id: '303' },
                                                },
                                            },
                                        }],
                                    },
                                },
                                {
                                    entry_id: 'conversationthread-606',
                                    content: {
                                        __typename: 'TimelineTimelineModule',
                                        items: [
                                            {
                                                entry_id: 'conversationthread-606-tweet-606',
                                                item: { __typename: 'TimelineTimelineItem', itemContent: { __typename: 'TimelineTweet', tweet_results: { rest_id: '606' } } },
                                            },
                                            {
                                                entry_id: 'conversationthread-606-promoted-tweet-707-def',
                                                item: {
                                                    __typename: 'TimelineTimelineItem',
                                                    itemContent: {
                                                        __typename: 'TimelineTweet',
                                                        promotedMetadata: { impression_id: 'def' },
                                                        tweet_results: { rest_id: '707' },
                                                    },
                                                },
                                            },
                                        ],
                                    },
                                },
                            ],
                        },
                    ],
                },
            },
        };
        const serializedRelay = JSON.stringify(JSON.stringify(ssrPayload)).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
        const ssrDetailHtml = `<!doctype html><div class="group/app-frame"><main class="max-w-(--x-main-column-width)"><ul>
            <li data-index="0"><div id="focal"><article role="none">Focal post</article></div></li>
            <li data-index="1"><div id="organic-reply" role="article" aria-labelledby="r1-promoted r1-author" data-href="/author/status/202"><article role="none">Organic reply</article></div></li>
            <li data-index="2"><div id="card-ad" role="article" aria-labelledby="r2-promoted r2-author" data-href="/advertiser/status/303"><article role="none">Ad card 来自 advertiser.example 的广告</article></div></li>
            <li data-index="3"><div id="label-ad" role="article" aria-labelledby="r3-promoted r3-author" data-href="/sponsor/status/404"><article role="none"><a id="r3-promoted" href="/sponsor">广告</a>Promoted post</article></div></li>
            <li data-index="4"><div id="quoting-organic" role="article" data-href="/reader/status/505"><article role="none">Commentary<div data-slot="embedded-tweet-frame"><div role="article" data-href="/advertiser/status/303"><a id="rq-promoted" href="/advertiser">广告</a>Quoted ad</div></div></article></div></li>
            <li data-index="5"><div><div id="mixed-organic" role="article" data-href="/author/status/606"><article role="none">Mixed organic</article></div><div id="mixed-ad" role="article" data-href="/advertiser/status/707"><article role="none">Mixed ad</article></div></div></li>
        </ul></main></div>
        <script id="relay-ssr">window.__capturedRelay=null;($R=>{$R[49]={next(v){window.__capturedRelay=v}};return $R[49].next($R[50]={kind:1,requestId:3,key:"hash{\\"focalTweetId\\":\\"101\\"}",result:$R[51]={kind:0,value:${serializedRelay}}})})({});</script>`;
        body = (await renderX(page, ssrDetailHtml, { block_ads_and_recommendations: true }, detailUrl)).body;
        await page.goto(detailUrl);
        for (const id of ['focal', 'organic-reply', 'quoting-organic', 'mixed-organic']) {
            assert.equal(await page.locator('#' + id).isVisible(), true, id + ' should stay visible');
        }
        for (const id of ['card-ad', 'label-ad', 'mixed-ad']) {
            assert.equal(await page.locator('#' + id).isVisible(), false, id + ' should be hidden');
        }
        const cleanedRelay = await page.evaluate(() => JSON.parse(window.__capturedRelay.result.value));
        const cleanedEntries = cleanedRelay.data.threaded_conversation_with_injections_v2.instructions[1].entries;
        assert.deepEqual(cleanedEntries.map(e => e.entry_id), ['tweet-101', 'conversationthread-202', 'conversationthread-606']);
        assert.deepEqual(cleanedEntries[2].content.items.map(i => i.entry_id), ['conversationthread-606-tweet-606']);
        assert.equal(cleanedEntries[1].content.items[0].item.itemContent.tweet_results.note, '</script>');
        await page.evaluate(() => window.__stashXBlocker.destroy());
        for (const id of ['card-ad', 'label-ad', 'mixed-ad']) {
            assert.equal(await page.locator('#' + id).isVisible(), true, id + ' should restore after destroy');
        }
        body = (await renderX(page, ssrDetailHtml, { block_ads_and_recommendations: false, hide_top_nav: true }, detailUrl)).body;
        await page.goto(detailUrl);
        for (const id of ['focal', 'organic-reply', 'card-ad', 'label-ad', 'quoting-organic', 'mixed-organic', 'mixed-ad']) {
            assert.equal(await page.locator('#' + id).isVisible(), true, id + ' should stay visible when ad blocking is off');
        }
        const untouchedRelay = await page.evaluate(() => JSON.parse(window.__capturedRelay.result.value));
        assert.equal(untouchedRelay.data.threaded_conversation_with_injections_v2.instructions[1].entries.length, 4);

        // Modern SSR embeds GraphQL responses as JSON arrays inside script[data-graphql-request-stream],
        // and vanity-domain ad cards omit both [id$='-promoted'] and [id$='-social'].
        const streamEvents = [
            { kind: 0, requestId: 3, key: 'hash{"focalTweetId":"101"}', name: 'TweetDetail' },
            { kind: 1, requestId: 2, key: 'viewer{}', result: { kind: 0, value: { data: { viewer: { id: '1' } } } } },
            { kind: 1, requestId: 3, key: 'hash{"focalTweetId":"101"}', result: { kind: 0, value: ssrPayload } },
        ];
        const serializedStream = JSON.stringify(streamEvents).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
        const streamDetailHtml = `<!doctype html><div class="group/app-frame"><main class="max-w-(--x-main-column-width)"><ul>
            <li data-index="0"><div id="focal"><article role="none">Focal post</article></div></li>
            <li data-index="1"><div id="organic-reply" role="article" aria-labelledby="r1-social r1-author" data-href="/author/status/202"><article role="none">Organic reply</article></div></li>
            <li data-index="2"><div id="prefix-organic" role="article" data-href="/author/status/3030"><article role="none">Prefix organic reply</article></div></li>
            <li data-index="3"><div id="domain-card-ad" role="article" aria-labelledby="r2-social r2-author" data-href="/LangChain/status/303"><article role="none"><a><div>来自 langchain.com 的广告</div></a></article></div></li>
            <li data-index="4"><div id="cxt-card-ad" role="article" data-href="/LangChain/status/707?cxt=foo"><article role="none"><a id="r3-social" href="/LangChain">广告</a>Promoted with query</article></div></li>
            <li data-index="5"><div id="quoting-organic" role="article" data-href="/reader/status/505"><article role="none">Commentary<div data-slot="embedded-tweet-frame"><div role="article" data-href="/LangChain/status/303">Quoted ad</div></div></article></div></li>
            <li data-index="6"><div id="mixed-organic" role="article" data-href="/author/status/606"><article role="none">Mixed organic</article></div></li>
        </ul></main></div>
        <script type="application/json" data-graphql-request-stream>${serializedStream}</script>
        <script>(function(s){var d=s.previousElementSibling;window.__streamEvents=JSON.parse(d.textContent);d.remove();s.remove();})(document.currentScript)</script>`;
        await page.setViewportSize({ width: 390, height: 844 });
        body = (await renderX(page, streamDetailHtml, { block_ads_and_recommendations: true }, detailUrl)).body;
        await page.goto(detailUrl);
        for (const id of ['focal', 'organic-reply', 'prefix-organic', 'quoting-organic', 'mixed-organic']) {
            assert.equal(await page.locator('#' + id).isVisible(), true, 'stream ' + id + ' should stay visible');
        }
        for (const id of ['domain-card-ad', 'cxt-card-ad']) {
            assert.equal(await page.locator('#' + id).isVisible(), false, 'stream ' + id + ' should be hidden');
        }
        const cleanedStream = await page.evaluate(() => window.__streamEvents);
        assert.equal(cleanedStream.length, 3);
        assert.equal(cleanedStream[0].kind, 0);
        assert.deepEqual(cleanedStream[1], streamEvents[1]);
        const cleanedStreamEntries = cleanedStream[2].result.value.data.threaded_conversation_with_injections_v2.instructions[1].entries;
        assert.deepEqual(cleanedStreamEntries.map(e => e.entry_id), ['tweet-101', 'conversationthread-202', 'conversationthread-606']);
        assert.deepEqual(cleanedStreamEntries[2].content.items.map(i => i.entry_id), ['conversationthread-606-tweet-606']);
        assert.equal(cleanedStreamEntries[1].content.items[0].item.itemContent.tweet_results.note, '</script>');
        body = (await renderX(page, streamDetailHtml, { block_ads_and_recommendations: false, hide_top_nav: true }, detailUrl)).body;
        await page.goto(detailUrl);
        for (const id of ['focal', 'organic-reply', 'prefix-organic', 'domain-card-ad', 'cxt-card-ad', 'quoting-organic', 'mixed-organic']) {
            assert.equal(await page.locator('#' + id).isVisible(), true, 'stream ' + id + ' should stay visible when ad blocking is off');
        }
        const untouchedStream = await page.evaluate(() => window.__streamEvents);
        assert.equal(untouchedStream[2].result.value.data.threaded_conversation_with_injections_v2.instructions[1].entries.length, 4);
        assert.deepEqual(errors, []);
        console.log(engine.name() + ': PASS modern desktop rail, dock, composer, trends, SSR ads, toggle isolation and detail double-click');
    } finally { await page.close(); }
};
