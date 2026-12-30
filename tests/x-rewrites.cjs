// Run with: node tests/x-rewrites.cjs (requires Ruby YAML and jq).
const { execFileSync } = require('node:child_process');
const { source, xFunctions } = require('./x-helpers.js');
const assert = require('node:assert/strict');
const override = JSON.parse(execFileSync('ruby', ['-r', 'yaml', '-r', 'json', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', 'override/ad/x.stoverride'], { encoding: 'utf8' }));
const defaults = Object.fromEntries(Object.entries(override.arguments).map(([key, value]) => [key, value.default]));
function expand(text, values = defaults) {
    return text.replace(/\$\{args\.([a-z_]+)(\|json)?\}/g, (_, key, json) => {
        assert(Object.hasOwn(values, key), `Undeclared parameter: ${key}`);
        return json ? JSON.stringify(values[key]) : String(values[key]);
    });
}
const { getXOptions, splitXOptions, nextScrollState, filterXTimelinePayload, filterXSSRPayload, LAYOUT_DIAGNOSTICS_URL, X_SCRIPT_VERSION } = xFunctions(source);
const provider = override['script-providers'].x.url;
assert.match(provider, /^https:\/\/raw\.githubusercontent\.com\/qsoyq\/stash\/.+\/script\/ad\/x\.js(?:\?v=\d{8}\.\d+)?$/);
assert.equal(LAYOUT_DIAGNOSTICS_URL, provider.replace('/script/ad/x.js', '/script/browser/layout-diagnostics.js'), 'Indirect diagnostic resource uses a different branch');
assert.match(X_SCRIPT_VERSION, /^\d{8}\.\d+$/);
if (new URL(provider).pathname === '/qsoyq/stash/main/script/ad/x.js') {
    assert.equal(override.category, 'ad', 'Production override must restore its category');
    assert.equal(new URL(provider).search, '', 'Production provider must drop the test cache parameter');
} else if (new URL(provider).search) {
    assert.equal(new URL(provider).searchParams.get('v'), X_SCRIPT_VERSION);
}
const scriptDefaults = getXOptions();
const switches = Object.keys(defaults).filter(key => override.arguments[key].type === 'switch');
assert.deepEqual(switches.filter(key => defaults[key] === false), ['hide_bottom_bar', 'enable_layout_diagnostics']);
// Keep legacy behavior when older overrides omit these keys.
const newlyEnabled = [
    'hide_show_posts_prompt', 'hide_nav_notifications', 'hide_nav_messages', 'hide_notification_badge',
    'enable_double_tap_back', 'enable_share_menu_download', 'enable_image_tools', 'preload_carousel_images',
];
const expectedDefaults = { ...scriptDefaults, video_save_method: 'system_share' };
for (const key of newlyEnabled) {
    assert.equal(scriptDefaults[key], false, key);
    expectedDefaults[key] = true;
}
assert.deepEqual(JSON.parse(expand(override.http.script[0].argument)), expectedDefaults);
const parseOptions = getXOptions;
assert.equal(parseOptions(expand(override.http.script[0].argument)).video_save_method, 'system_share', 'Override default must reach the script');
assert.equal(parseOptions(expand(override.http.script[0].argument, { ...defaults, video_save_method: 'browser' })).video_save_method, 'browser', 'Explicit browser download selection must be preserved');
assert.equal(parseOptions(expand(override.http.script[0].argument)).close_video_panel_on_safari_open, true, 'Safari auto-close must default to on');
assert.equal(parseOptions(expand(override.http.script[0].argument, { ...defaults, close_video_panel_on_safari_open: false })).close_video_panel_on_safari_open, false, 'Explicit opt-out must reach the script');
assert.equal(parseOptions('{}').close_video_panel_on_safari_open, true, 'An omitted option must keep the default');
for (const value of ['false', 0, null]) assert.equal(parseOptions(JSON.stringify({ close_video_panel_on_safari_open: value })).close_video_panel_on_safari_open, true, 'Invalid values must keep the default');
assert.equal(parseOptions('{}').video_save_method, 'browser', 'Older overrides must retain browser downloads');
assert.equal(parseOptions('{}').enable_image_tools, false, 'Older overrides must not enable the new image entry');
assert.equal(parseOptions('{}').image_save_method, 'system_share');
assert.equal(parseOptions('{"image_save_method":"browser"}').image_save_method, 'browser');
for (const value of [true, null, 'photos', 1]) assert.equal(parseOptions(JSON.stringify({ image_save_method: value })).image_save_method, 'system_share');
assert.equal(parseOptions('{"video_save_method":"system_share"}').video_save_method, 'system_share');
for (const value of ['photos', true, 1, null, {}, []]) assert.equal(parseOptions(JSON.stringify({ video_save_method: value })).video_save_method, 'browser', 'Invalid save method must use its default');
assert.equal(parseOptions('{}').enable_share_menu_download, false, 'Older overrides must keep the experiment disabled');
for (const value of ['true', 1, null]) assert.equal(parseOptions(JSON.stringify({ enable_share_menu_download: value })).enable_share_menu_download, false, 'Invalid menu parameter must use its default');
assert.equal(parseOptions('{"enable_share_menu_download":true,"enable_video_tools":false}').enable_share_menu_download, true);
assert.equal(parseOptions('{"enable_share_menu_download":true,"enable_video_tools":false}').enable_video_tools, false, 'Menu setting must preserve an explicit false toolbar setting');
const script = override.http.script[0];
const htmlURL = new RegExp(script.match);
assert(htmlURL.test('https://x.com/search?q=example'));
const rules = override.http['body-rewrite'];
for (const url of ['https://x-com/home', 'https://other.invalid/?next=https://x.com/home', 'https://api.x.com/graphql/q/TweetDetail']) {
    assert(!htmlURL.test(url), 'HTML rule matched unrelated URL');
}
for (const url of ['https://x.com/i/api/graphql/id/HomeTimelineSettings', 'https://api.x.com/graphql/id/SearchTimelineExtra',
    'https://other.invalid/?next=https://api.x.com/graphql/q/TweetDetail', 'https://api.x.com/not/graphql/q/TweetDetail']) {
    assert(!rules.some(raw => new RegExp(raw.split(' ')[0]).test(url)), 'Unrelated GraphQL operation matched');
}
const [versions, location, blank, ...items] = override.desc.split('\n');
assert.match(versions, /Stash 5\.0\+/);
assert.match(location, /覆写详情 → 参数.*刷新/);
assert.equal(blank, '');
assert.equal(items.length, Object.keys(defaults).length);
const titlesWith = marker => Object.entries(override.arguments).filter(([, item]) => item.title.includes(marker)).map(([key]) => key);
assert.deepEqual(titlesWith('仅移动端'), ['close_video_panel_on_safari_open', 'preload_carousel_images']);
assert.deepEqual(titlesWith('仅桌面布局'), ['enable_custom_layout', 'home_width_vw', 'page_width_vw', 'center_primary_column']);
const shared = ['hide_nav_grok', 'hide_bottom_bar', 'hide_bottom_bar_on_scroll', 'hide_floating_post_button'];
assert.deepEqual(shared.map(key => defaults[key]), [true, false, true, true]);
assert.deepEqual(titlesWith('导航栏 · '), [...shared, 'hide_nav_notifications', 'hide_nav_messages', 'hide_notification_badge']);
const counterparts = ['hide_bottom_grok', 'hide_desktop_sidebar', 'hide_desktop_sidebar_on_scroll', 'hide_desktop_post_button'];
for (const key of counterparts) {
    assert(!Object.hasOwn(defaults, key), key + ' must not appear in the form');
}
for (let mask = 0; mask < 16; mask++) {
    const values = { ...defaults };
    shared.forEach((key, i) => { values[key] = !!(mask & (1 << i)); });
    const { layout } = splitXOptions(parseOptions(expand(script.argument, values)));
    counterparts.forEach((key, i) => assert.equal(layout[key], values[shared[i]], key + ' mask ' + mask));
}
for (const [i, [key, declaration]] of Object.entries(override.arguments).entries()) {
    const { type, default: value, minimum, maximum, options } = declaration;
    const title = declaration.title.split(' · ').at(-1);
    let label, samples;
    if (type === 'switch') {
        assert.equal(typeof value, 'boolean');
        label = value ? '开' : '关';
        samples = [true, false];
    } else if (type === 'input') {
        assert.equal(declaration['value-type'], 'integer');
        assert([minimum, value, maximum].every(Number.isInteger) && minimum <= value && value <= maximum);
        label = ' ' + value + '%';
        samples = [minimum, maximum];
        for (const invalid of [minimum - 1, maximum + 1, value + 0.5, String(value)]) {
            assert.equal(parseOptions(JSON.stringify({ [key]: invalid }))[key], value, key);
        }
    } else {
        assert.equal(type, 'select');
        samples = options.map(option => option.value);
        assert(samples.includes(value));
        label = options.find(option => option.value === value).label.split('（')[0];
    }
    assert(items[i].startsWith(`${i + 1}. ${title}（默认${label}）`), key + ' description or default out of sync');
    const binding = '${args.' + key + '|json}';
    assert.equal(rules.some(rule => rule.includes(binding)), ['block_ads_and_recommendations', 'hide_new_tweets_alert'].includes(key));
    assert.equal(override.http['header-rewrite'].some(rule => rule.includes('${args.' + key + '}')), key === 'csp_policy');
    if (['hide_new_tweets_alert', 'csp_policy'].includes(key)) {
        assert(!script.argument.includes(binding));
        continue;
    }
    assert(script.argument.includes(`"${key}":${binding}`));
    for (const sample of samples) assert.equal(parseOptions(expand(script.argument, { ...defaults, [key]: sample }))[key], sample, key);
}
console.log(`PASS: ${items.length} parameter descriptions, types, defaults and bindings, provider versions and URL boundaries`);
const entry = (id, component, promoted = false) => ({ entryId: id, content: { itemContent: promoted ? { promotedMetadata: {} } : {}, clientEventInfo: { component } } });
const recommendations = ['for_you_pinned', 'community_to_join', 'suggest_who_to_subscribe', 'suggest_who_to_follow', 'premium-plus-upsell-prompt'];
const home = { data: { home: { home_timeline_urt: { instructions: [
    { type: 'TimelineShowAlert', alertType: 'NewTweets' },
    { entries: [entry('normal', 'tweet'), entry('ad', 'tweet', true), ...recommendations.map(id => entry(id, id))] },
] } } } };
const detail = { data: { threaded_conversation_with_injections_v2: { instructions: [{ type: 'TimelineAddEntries', entries: [
    { entryId: 'normal', content: { items: [{ item: { itemContent: {} } }] } },
    { entryId: 'ad', content: { items: [{ item: { itemContent: { promotedMetadata: {} } } }] } },
] }] } } };
const profile = { data: { user: { result: { timeline_v2: { timeline: { instructions: [
    { entries: [entry('normal', 'tweet'), entry('follow', 'suggest_who_to_follow')] },
] } } } } } };
let passed = 0;
function rewrite(operation, body, values = defaults) {
    return rewriteUrl(`https://x.com/i/api/graphql/query/${operation}?variables=example`, body, values);
}
function rewriteUrl(url, body, values = defaults) {
    let result = body;
    let matched = 0;
    for (const raw of override.http['body-rewrite']) {
        const [pattern, expression] = expand(raw, values).split(' response-jq ');
        if (!new RegExp(pattern).test(url)) continue;
        matched++;
        result = JSON.parse(execFileSync('jq', ['-c', expression], { input: JSON.stringify(result), encoding: 'utf8' }));
    }
    assert(matched > 0, `No rule matched ${url}`);
    return result;
}
for (const [operation, input] of [['HomeTimeline', home], ['HomeTimelineLatest', home], ['TweetDetail', detail], ['UserTweets', profile], ['UserTweetsAndReplies', profile]]) {
    const off = { ...defaults, block_ads_and_recommendations: false, hide_new_tweets_alert: false };
    assert.deepEqual(rewrite(operation, input, off), input);
    assert.deepEqual(rewrite(operation, { data: {} }), { data: {} });
    passed += 2;
}
const modernUrl = 'https://api.x.com/graphql/query-id/HomeTimeline';
const cursor = { entry_id: 'cursor', content: { __typename: 'TimelineTimelineCursor' } };
const organic = { entry_id: 'post', content: { client_event_info: { component: 'for_you_phoenix_retrieval' }, content: { tweet_results: {} } } };
const modernEntries = [cursor, organic,
    { entry_id: 'ad', content: { client_event_info: { component: 'for_you_promoted' }, content: { promotedMetadata: {} } } },
    { entry_id: 'metadata-only', content: { content: { promotedMetadata: {} } } },
    { entry_id: 'component-only', content: { client_event_info: { component: 'for_you_promoted' } } },
    { entry_id: 'follow', content: { client_event_info: { component: 'suggest_who_to_follow' } } },
    entry('legacy-ad', 'tweet', true),
];
const modernAlert = { alert_type: 'NewTweets' };
const timeline = (...instructions) => ({ data: { home: { home_timeline_urt: { instructions } } } });
const modernHome = timeline(modernAlert, { entries: modernEntries });
const filtered = { entries: [cursor, organic] };
// The new Following operation puts Latest before Timeline. Its field is
// aliased to the same home.home_timeline_urt as the For You response.
const following = timeline(modernAlert, { entries: [
    ...modernEntries, { entry_id: 'promoted-tweet-101', content: {} }, { entryId: 'promoted-tweet-102', content: {} },
] });
for (const operation of ['HomeLatestTimeline', 'HomeLatestTimelineQuery']) {
    for (const base of ['https://api.x.com/graphql/', 'https://x.com/i/api/graphql/']) {
        const url = base + 'query-id/' + operation;
        assert.deepEqual(rewriteUrl(url, following), timeline(filtered));
        assert.deepEqual(rewriteUrl(url + '?variables=example', following, { ...defaults, hide_new_tweets_alert: false }), timeline(modernAlert, filtered));
        assert.deepEqual(rewriteUrl(url, following, { ...defaults, block_ads_and_recommendations: false }), timeline(following.data.home.home_timeline_urt.instructions[1]));
        assert.deepEqual(rewriteUrl(url, following, { ...defaults, block_ads_and_recommendations: false, hide_new_tweets_alert: false }), following);
        passed += 4;
    }
}
assert.deepEqual(rewriteUrl(modernUrl, modernHome), timeline(filtered));
assert.deepEqual(rewriteUrl(modernUrl + '?variables=example', modernHome, { ...defaults, hide_new_tweets_alert: false }), timeline(modernAlert, filtered));
assert.deepEqual(rewriteUrl(modernUrl, modernHome, { ...defaults, block_ads_and_recommendations: false }), timeline({ entries: modernEntries }));
assert.deepEqual(rewriteUrl(modernUrl, modernHome, { ...defaults, hide_new_tweets_alert: false, block_ads_and_recommendations: false }), modernHome);
assert.deepEqual(rewrite('HomeTimeline', modernHome), timeline(filtered));
assert.deepEqual(rewriteUrl(modernUrl, home), rewrite('HomeTimeline', home));
for (const field of ['mitm', 'force-http-engine']) {
    for (const host of ['x.com', 'api.x.com']) assert(override.http[field].includes(host));
}
passed += 10;
const homeResult = rewrite('HomeTimeline', home).data.home.home_timeline_urt.instructions;
assert.equal(homeResult.length, 1);
assert.deepEqual(homeResult[0].entries.map(item => item.entryId), ['normal']);
const keepAlert = rewrite('HomeTimeline', home, { ...defaults, hide_new_tweets_alert: false }).data.home.home_timeline_urt.instructions;
assert.equal(keepAlert[0].alertType, 'NewTweets');
assert.equal(keepAlert[1].entries.length, 1);
const keepRecommendations = rewrite('HomeTimeline', home, { ...defaults, block_ads_and_recommendations: false }).data.home.home_timeline_urt.instructions;
assert.equal(keepRecommendations.length, 1);
assert.equal(keepRecommendations[0].entries.length, 7);
for (const [operation, input] of [['TweetDetail', detail], ['UserTweets', profile], ['UserTweetsAndReplies', profile]]) {
    const result = rewrite(operation, input).data;
    const feed = result.threaded_conversation_with_injections_v2 || result.user.result.timeline_v2.timeline;
    assert.deepEqual(feed.instructions[0].entries.map(item => item.entryId), ['normal']);
    passed++;
}
const reply = { item: { content: { tweet_results: { quoted_status_result: { promotedMetadata: {} } } } } };
const adReply = { item: { content: { promotedMetadata: {} } } };
const legacyAdReply = detail.data.threaded_conversation_with_injections_v2.instructions[0].entries[1].content.items[0];
const thread = (...items) => ({ entry_id: 'thread', content: { __typename: 'TimelineTimelineModule', items } });
const page = entries => ({ data: { timeline: { instructions: [{ entries }] } } });
const mixedPage = page([...modernEntries, thread(adReply, reply, legacyAdReply), thread(adReply), thread()]);
const cleanPage = page([cursor, organic, thread(reply), thread()]);
// Explore loads a segmented feed first, then requests individual timelines.
// Preserve search results, navigation metadata and quoted posts in both forms.
const explore = entries => ({ data: { explore_page: { initial_timeline: { timeline: { instructions: [{ entries }] } }, timelines: [{ id: 'news' }] } } });
const search = entries => ({ data: { search_by_raw_query: { search_timeline: { timeline: { instructions: [{ entries }] } } } } });
for (const [operation, response] of [['explorePageQuery', explore], ['genericTimelineQuery', page], ['exploreSidebarQuery', page], ['SearchByRawQuery', search], ['SearchTimeline', search]]) {
    const url = 'https://api.x.com/graphql/query-id/' + operation;
    const withAds = response([...modernEntries, { entry_id: 'promoted-tweet-1', content: {} },
        thread({ entry_id: 'promoted-tweet-2', item: {} }, adReply, reply), thread(legacyAdReply)]);
    const clean = response([cursor, organic, thread(reply)]);
    assert.deepEqual(rewriteUrl(url, withAds), clean);
    assert.deepEqual(rewriteUrl(url + '?variables=example', clean), clean);
    assert.deepEqual(rewriteUrl(url, withAds, { ...defaults, block_ads_and_recommendations: false }), withAds);
    passed += 3;
}
for (const operation of ['TweetDetail', 'UserTweets', 'UserTweetsAndReplies']) {
    for (const base of ['https://api.x.com/graphql/', 'https://x.com/i/api/graphql/']) {
        const url = base + 'query-id/' + operation;
        assert.deepEqual(rewriteUrl(url, mixedPage), cleanPage);
        assert.deepEqual(rewriteUrl(url + '?variables=example', mixedPage, { ...defaults, block_ads_and_recommendations: false }), mixedPage);
        assert.deepEqual(rewriteUrl(url, cleanPage), cleanPage);
        assert.deepEqual(rewriteUrl(url, { data: null }), { data: null });
        passed += 4;
    }
}
// Exercise the same ad shapes in both generations of each timeline. Neither
// a quoted post's metadata nor another object's entries make it an ad unit.
const ad = { entry_id: 'promoted-tweet-3', content: {} };
const itemAd = { entryId: 'promoted-tweet-4', item: {} };
const suggestion = entry('home-only', 'community_to_join');
const unknown = { type: 'TimelineFutureInstruction', entries: [ad], entry: ad, moduleItems: [itemAd], alert_type: 'NewTweets' };
const replaceCursor = { __typename: 'TimelineReplaceEntry', entry_id_to_replace: ad.entry_id, entry: cursor };
const inputInstructions = [
    { __typename: 'TimelineAddEntries', entries: [cursor, ad, thread(legacyAdReply, reply, itemAd, adReply), suggestion, organic, thread(adReply)] },
    { type: 'TimelineAddEntries', entries: [{ content: { item_content: { promoted_metadata: {} } } }, null, { content: 3 }] },
    { __typename: 'TimelineAddToModule', module_entry_id: 'module', module_items: [adReply, reply, itemAd] },
    { type: 'TimelineAddToModule', moduleItems: [legacyAdReply, reply] },
    { type: 'TimelineAddToModule', moduleItems: [legacyAdReply] },
    { __typename: 'TimelineReplaceEntry', entry_id_to_replace: 'cursor', entry: ad },
    { type: 'TimelineReplaceEntry', entryIdToReplace: 'thread', entry: thread(reply, adReply) },
    { type: 'TimelinePinEntry', entry: ad }, { type: 'TimelinePinEntry', entry: organic },
    { __typename: 'TimelineAddToThread', conversation_thread: thread(itemAd, reply) },
    { type: 'TimelineAddToThread', conversationThread: thread(adReply) },
    replaceCursor, unknown, { type: 'TimelineAddEntries', entries: 'unexpected' }, null,
];
const expectedInstructions = homeFeed => [
    { __typename: 'TimelineAddEntries', entries: [cursor, thread(reply), ...(homeFeed ? [] : [suggestion]), organic] },
    { type: 'TimelineAddEntries', entries: [null, { content: 3 }] },
    { __typename: 'TimelineAddToModule', module_entry_id: 'module', module_items: [reply] },
    { type: 'TimelineAddToModule', moduleItems: [reply] },
    { type: 'TimelineReplaceEntry', entryIdToReplace: 'thread', entry: thread(reply) },
    { type: 'TimelinePinEntry', entry: organic },
    { __typename: 'TimelineAddToThread', conversation_thread: thread(reply) },
    replaceCursor, unknown, { type: 'TimelineAddEntries', entries: 'unexpected' }, null,
];
for (const [operation, wrap] of [
    ['HomeTimeline', instructions => timeline(...instructions)],
    ['HomeLatestTimelineQuery', instructions => timeline(...instructions)],
    ['TweetDetail', instructions => ({ data: { threaded_conversation_with_injections_v2: { instructions } } })],
    ['UserTweets', instructions => ({ data: { user: { result: { timeline: { timeline: { instructions } } } } } })],
    ['explorePageQuery', instructions => ({ data: { explore_page: { page_body: {
        initial_timeline: { timeline: { timeline: { instructions } } }, timelines: [{ id: 'news' }],
    } } } })],
    ['exploreSidebarQuery', instructions => ({ data: { explore_sidebar: { timeline: { instructions } } } })],
    ['genericTimelineQuery', instructions => ({ data: { timeline: { timeline: { instructions } } } })],
    ['UserTweetsAndReplies', instructions => ({ data: { user_result: { result: { timeline_v2: { timeline: { instructions } } } } } })],
    ['UserOriginalsTimeline', instructions => ({ data: { user_result_by_screen_name: { result: { profile_user_originals_timeline: { timeline: { instructions } } } } } })],
    ['UserRepliesTimeline', instructions => ({ data: { user_result_by_screen_name: { result: { profile_user_replies_timeline: { timeline: { instructions } } } } } })],
    ['SearchTimeline', instructions => ({ data: { search_by_raw_query: { search_timeline: { timeline: { instructions } } } } })],
]) {
    const payload = instructions => {
        const response = wrap(instructions);
        response.data.unrelated = { entries: [ad], instructions: [{ entries: [ad] }] };
        return response;
    };
    const original = payload(inputInstructions);
    const expected = payload(expectedInstructions(operation.startsWith('Home')));
    assert.deepEqual(rewrite(operation, original), expected, operation);
    assert.deepEqual(rewrite(operation, expected), expected, operation + ' idempotence');
    assert.deepEqual(rewrite(operation, original, { ...defaults, block_ads_and_recommendations: false }), original);
    const ssrFiltered = filterXTimelinePayload(original, new Set());
    assert.equal(ssrFiltered.changed, true, operation + ' SSR filter changed');
    assert.deepEqual(ssrFiltered.value, expected, operation + ' SSR filter parity');
    const ssrIdempotent = filterXTimelinePayload(expected, new Set());
    assert.equal(ssrIdempotent.changed, false, operation + ' SSR filter idempotence');
    assert.deepEqual(ssrIdempotent.value, expected, operation + ' SSR filter clean value');
    passed += 5;
}
{
    const blocked = new Set();
    const ssrDetail = {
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
                                entry_id: 'conversationthread-303',
                                content: {
                                    __typename: 'TimelineTimelineModule',
                                    display_type: 'VerticalConversation',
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
                                entry_id: 'conversationthread-505',
                                content: {
                                    __typename: 'TimelineTimelineModule',
                                    items: [{
                                        entry_id: 'conversationthread-505-tweet-505',
                                        item: {
                                            __typename: 'TimelineTimelineItem',
                                            itemContent: {
                                                __typename: 'TimelineTweet',
                                                tweet_results: { rest_id: '505', quoted_status_result: { promotedMetadata: {} } },
                                            },
                                        },
                                    }],
                                },
                            },
                        ],
                    },
                ],
            },
        },
    };
    const filtered = filterXTimelinePayload(ssrDetail, blocked);
    assert.equal(filtered.changed, true);
    assert.deepEqual(filtered.value.data.threaded_conversation_with_injections_v2.instructions[1].entries.map(e => e.entry_id), ['tweet-101', 'conversationthread-505']);
    assert.deepEqual(Array.from(blocked), ['303']);
    passed += 1;

    // X SSR data-graphql-request-stream embeds a JSON array of stream events with result.value.data.
    const streamBlocked = new Set();
    const requestStream = [
        { kind: 0, requestId: 3, key: 'hash{"focalTweetId":"101"}', name: 'TweetDetail' },
        { kind: 1, requestId: 2, key: 'viewer{}', result: { kind: 0, value: { data: { viewer: { has_community_memberships: false } } } } },
        { kind: 1, requestId: 3, key: 'hash{"focalTweetId":"101"}', result: { kind: 0, value: ssrDetail } },
        {
            kind: 1,
            requestId: 4,
            key: 'search{}',
            result: {
                kind: 0,
                value: {
                    data: {
                        search_by_raw_query: {
                            search_timeline: {
                                timeline: {
                                    instructions: [{
                                        __typename: 'TimelineAddEntries',
                                        entries: [
                                            { entry_id: 'tweet-808', content: { itemContent: { tweet_results: { rest_id: '808' } } } },
                                            {
                                                entry_id: 'promoted-tweet-909-abc',
                                                content: {
                                                    itemContent: {
                                                        promotedMetadata: { impression_id: 'xyz' },
                                                        tweet_results: { result: { tweet: { legacy: { id_str: '909' } } } },
                                                    },
                                                },
                                            },
                                        ],
                                    }],
                                },
                            },
                        },
                    },
                },
            },
        },
    ];
    const streamFiltered = filterXSSRPayload(requestStream, streamBlocked);
    assert.equal(streamFiltered.changed, true);
    assert.deepEqual(streamFiltered.value[0], requestStream[0]);
    assert.deepEqual(streamFiltered.value[1], requestStream[1]);
    assert.deepEqual(streamFiltered.value[2].result.value.data.threaded_conversation_with_injections_v2.instructions[1].entries.map(e => e.entry_id), ['tweet-101', 'conversationthread-505']);
    assert.deepEqual(streamFiltered.value[3].result.value.data.search_by_raw_query.search_timeline.timeline.instructions[0].entries.map(e => e.entry_id), ['tweet-808']);
    assert.deepEqual(Array.from(streamBlocked), ['303', '909']);
    const streamIdempotent = filterXSSRPayload(streamFiltered.value, new Set());
    assert.equal(streamIdempotent.changed, false);
    assert.deepEqual(streamIdempotent.value, streamFiltered.value);
    passed += 2;
}
const header = override.http['header-rewrite'][0];
assert(new RegExp(expand(header).split(' ')[0]).test('https://x.com/home'));
assert(!new RegExp(expand(header, { ...defaults, csp_policy: '^$' }).split(' ')[0]).test('https://x.com/home'));
console.log(`PASS: ${passed + 18} rewrite, parameter-binding and CSP checks`);

// Exercise the pure direction decision used by the injected runtime.
const initial = () => ({ lastY: 0, distance: 0, direction: 0, collapsed: false });
let scroll = initial();
for (const y of [100, 104, 107]) scroll = nextScrollState(scroll, y);
assert.equal(scroll.collapsed, true);
for (const y of [105, 102, 98]) scroll = nextScrollState(scroll, y);
assert.equal(scroll.collapsed, false, 'Small upward movements did not accumulate');
scroll = nextScrollState(scroll, 99);
assert.equal(scroll.collapsed, false, 'A small direction reversal changed visibility');
scroll = nextScrollState(scroll, 110);
assert.equal(scroll.collapsed, true);
scroll = nextScrollState(scroll, 7);
assert.equal(scroll.collapsed, false, 'Top threshold must restore navigation');
const previous = { lastY: 500, direction: 1, distance: 20, collapsed: true };
assert.deepEqual(nextScrollState(previous, 500), previous, 'No movement changed the scroll decision');
assert.deepEqual(previous, { lastY: 500, direction: 1, distance: 20, collapsed: true }, 'Decision mutated its input');
console.log('PASS: 7 pure scroll-direction checks');
