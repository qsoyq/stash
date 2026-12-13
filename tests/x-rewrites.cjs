// Run with: node tests/x-rewrites.cjs (requires Ruby YAML and jq).
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const override = JSON.parse(execFileSync('ruby', ['-r', 'yaml', '-r', 'json', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', 'override/ad/x.stoverride'], { encoding: 'utf8' }));
const defaults = Object.fromEntries(Object.entries(override.arguments).map(([key, value]) => [key, value.default]));
function expand(text, values = defaults) {
    return text.replace(/\$\{args\.([a-z_]+)(\|json)?\}/g, (_, key, json) => {
        assert(Object.hasOwn(values, key), `Undeclared parameter: ${key}`);
        return json ? JSON.stringify(values[key]) : String(values[key]);
    });
}
const source = readFileSync('script/ad/x.js', 'utf8');
const diagnosticUrl = source.match(/const LAYOUT_DIAGNOSTICS_URL = '([^']+)'/)?.[1];
assert.equal(diagnosticUrl, override['script-providers'].x.url.replace('/script/ad/x.js', '/script/browser/layout-diagnostics.js'), 'Indirect diagnostic resource uses a different branch');
const parser = source.slice(source.indexOf('function getXOptions()'), source.indexOf('function removeAdsCode('));
const scriptDefaults = new Function(`${parser}; return getXOptions();`)();
// New override installations use system sharing; scripts without the parameter
// retain browser downloads for compatibility with older overrides.
assert.deepEqual(JSON.parse(expand(override.http.script[0].argument)), { ...scriptDefaults, video_save_method: 'system_share' }, 'Override defaults must enable system sharing without changing legacy script fallbacks');
const parseOptions = new Function('$argument', `${parser}; return getXOptions();`);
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
for (const [key, declaration] of Object.entries(override.arguments)) {
    if (declaration.type === 'switch') assert.equal(typeof declaration.default, 'boolean');
    if (declaration.type === 'select') assert(declaration.options.some(option => option.value === declaration.default));
}
const entry = (id, component, promoted = false) => ({ entryId: id, content: { itemContent: promoted ? { promotedMetadata: {} } : {}, clientEventInfo: { component } } });
const recommendations = ['for_you_pinned', 'community_to_join', 'suggest_who_to_subscribe', 'suggest_who_to_follow', 'premium-plus-upsell-prompt'];
const home = { data: { home: { home_timeline_urt: { instructions: [
    { type: 'TimelineShowAlert', alertType: 'NewTweets' },
    { entries: [entry('normal', 'tweet'), entry('ad', 'tweet', true), ...recommendations.map(id => entry(id, id))] },
] } } } };
const detail = { data: { nested: { entries: [
    { entryId: 'normal', content: { items: [{ item: { itemContent: {} } }] } },
    { entryId: 'ad', content: { items: [{ item: { itemContent: { promotedMetadata: {} } } }] } },
] } } };
const profile = { data: { nested: { entries: [entry('normal', 'tweet'), entry('follow', 'suggest_who_to_follow')] } } };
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
    assert.deepEqual(rewrite(operation, input).data.nested.entries.map(item => item.entryId), ['normal']);
    passed++;
}
const reply = { item: { content: { tweet_results: { quoted_status_result: { promotedMetadata: {} } } } } };
const adReply = { item: { content: { promotedMetadata: {} } } };
const legacyAdReply = detail.data.nested.entries[1].content.items[0];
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
const header = override.http['header-rewrite'][0];
assert(new RegExp(expand(header).split(' ')[0]).test('https://x.com/home'));
assert(!new RegExp(expand(header, { ...defaults, csp_policy: '^$' }).split(' ')[0]).test('https://x.com/home'));
console.log(`PASS: ${passed + 18} rewrite, parameter-binding and CSP checks`);

// Exercise the pure direction decision used by the injected runtime.
const decisionSource = source.slice(source.indexOf('    function nextScrollState('), source.indexOf('    function notificationBadges('));
const nextScrollState = new Function(`${decisionSource}; return nextScrollState;`)();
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
