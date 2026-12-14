const assert = require('node:assert/strict');
const { renderX, runXResponse, source } = require('./x-helpers.js');

module.exports = async function checkLifecycle(browser, engine) {
    const page = await browser.newPage({ viewport: { width: 420, height: 844 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const html = '<!doctype html><head><script>window.early = !!window.__stashXVideos</script></head>' +
        '<body><main><header class="x-page-header-surface"><div role="tablist">Feed</div></header><p>Label</p><section></section></main></body>';
    const layout = { hide_top_nav: true }, media = { enable_image_tools: true, enable_video_tools: true };
    let body;
    const load = async options => {
        body = (await renderX(page, html, options, 'https://x.com/home')).body;
        await page.goto('https://x.com/home');
        await page.evaluate(() => window.settle());
    };
    try {
        for (const [options, reads, rewritten] of [
            [{ url: 'https://x.com/search?q=private-query', contentType: 'Text/HTML; charset=utf-8' }, 1, true],
            [{ url: 'https://x.com.example.org/' }, 0, false], [{ type: 'request' }, 0, false],
            [{ contentType: 'application/json', failBody: true }, 0, false], [{ contentType: 'text/htmlx' }, 0, false],
            [{ body: '' }, 1, false], [{ failBody: true }, 1, false],
        ]) {
            const response = await page.evaluate(runXResponse, { source, body: html, ...options });
            assert.equal(response.reads, reads);
            assert.equal(!!response.result.body, rewritten);
            assert.doesNotMatch(response.logs.join(' '), /private-|https?:\/\//);
        }
        await page.route('**/*', route => route.request().isNavigationRequest()
            ? route.fulfill({ body, contentType: 'text/html; charset=utf-8' }) : route.abort());
        await page.addInitScript(() => {
            window.settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            window.original = { push: history.pushState, replace: history.replaceState, fetch };
            window.listeners = new Set();
            const add = window.addEventListener, remove = window.removeEventListener;
            window.addEventListener = function (type, fn, ...rest) {
                if (type === 'popstate') listeners.add(fn);
                return add.call(this, type, fn, ...rest);
            };
            window.removeEventListener = function (type, fn, ...rest) {
                if (type === 'popstate') listeners.delete(fn);
                return remove.call(this, type, fn, ...rest);
            };
        });
        for (const [options, mediaFirst] of [[layout, false], [media, true], [{ ...layout, ...media }, true], [{ ...layout, ...media }, false]]) {
            await load(options);
            const state = await page.evaluate(async mediaFirst => {
                // Run the delivered functions a second time in the same document.
                for (const script of [...document.scripts]) {
                    if (script.hasAttribute('data-stash-x-video') || script.hasAttribute('data-stash-x-layout')) {
                        const clone = document.createElement('script');
                        clone.textContent = script.textContent;
                        script.replaceWith(clone);
                    }
                }
                const layout = window.__stashXBlocker, media = window.__stashXVideos;
                const result = { layout: !!layout, media: !!media, early, count: listeners.size };
                if (layout) {
                    const header = document.querySelector('header');
                    result.hidden = header.offsetHeight === 0;
                    history.pushState({}, '', '/explore');
                    result.visible = header.offsetHeight > 0;
                    history.replaceState({}, '', '/home');
                    result.returned = header.offsetHeight === 0;
                }
                dispatchEvent(new Event('pagehide'));
                dispatchEvent(new Event('pageshow'));
                await settle();
                const [first, last] = mediaFirst ? [media, layout] : [layout, media];
                first.destroy();
                first.destroy();
                result.remaining = listeners.size;
                last?.destroy();
                result.restored = history.pushState === original.push && history.replaceState === original.replace &&
                    fetch === original.fetch && listeners.size === 0;
                return result;
            }, mediaFirst);
            const hasLayout = !!options.hide_top_nav, hasMedia = !!options.enable_video_tools;
            assert.deepEqual(state, { layout: hasLayout, media: hasMedia, early: hasMedia, count: 1,
                ...(hasLayout && { hidden: true, visible: true, returned: true }), remaining: Number(hasMedia && hasLayout), restored: true });
        }
        await load({ ...layout, ...media });
        assert(await page.evaluate(() => {
            const previous = history.pushState;
            const site = history.pushState = function (...args) { return previous.apply(this, args); };
            window.__stashXBlocker.destroy();
            window.__stashXVideos.destroy();
            history.pushState({}, '', '/explore');
            return history.pushState === site && location.pathname === '/explore' && !listeners.size;
        }), 'Site history wrapper lost on shutdown');
        await load(media);
        const counts = await page.evaluate(async () => {
            let globalQueries = 0, otherQueries = 0;
            const section = document.querySelector('section');
            const other = document.createElement('article');
            document.body.appendChild(other);
            await settle();
            for (const target of [Document.prototype, Element.prototype]) {
                const query = target.querySelectorAll;
                target.querySelectorAll = function (selector) {
                    if (/videoPlayer|tweetPhoto/.test(selector)) {
                        if ([document, document.body, document.documentElement, section].includes(this)) globalQueries++;
                        if (this === other) otherQueries++;
                    }
                    return query.call(this, selector);
                };
            }
            document.querySelector('p').textContent = 'unrelated';
            await settle();
            const afterText = globalQueries;
            const sizes = [];
            for (let i = 0; i < 5; i++) {
                const batch = Array.from({ length: 45 }, (_, j) => {
                    const id = i * 45 + j + 1;
                    const post = document.createElement('article');
                    post.innerHTML = `<a href="/u/status/${id}/photo/1"><img src="https://pbs.twimg.com/media/Pic${id}.jpg"></a>`;
                    return post;
                });
                section.replaceChildren(...batch);
                await settle();
                sizes.push(section.querySelectorAll('[data-stash-x-video]').length);
            }
            section.replaceChildren();
            await settle();
            const scans = { afterText, globalQueries, otherQueries };
            const { imageEntries, postsWithImages } = window.__stashXVideos.diagnostics();
            return { ...scans, sizes, imageEntries, postsWithImages };
        });
        assert.deepEqual(counts, { afterText: 0, globalQueries: 0, otherQueries: 0, sizes: [45, 45, 45, 45, 45], imageEntries: 0, postsWithImages: 200 });
        await load(media);
        const late = await page.evaluate(async () => {
            const section = document.querySelector('section');
            section.innerHTML = '<article><a href="/u/status/1"><time>One</time></a><div data-testid="tweetPhoto"></div><video></video></article>' +
                '<article><a href="/u/status/2"><time>Two</time></a><video></video></article>';
            await settle();
            const [first, other] = section.children;
            const entries = () => Array.from(first.querySelectorAll('[data-stash-x-video]'), host => host.shadowRoot.querySelector('button'));
            const before = entries().length;
            let otherScans = 0;
            const query = other.querySelectorAll;
            other.querySelectorAll = function (...args) { otherScans++; return query.apply(this, args); };
            const publish = async ids => {
                const script = document.createElement('script');
                script.type = 'application/json';
                script.textContent = JSON.stringify(ids.map(id => ({ __typename: 'Tweet', rest_id: String(id), media_entities2: [
                    { type: 'photo', media_url_https: `https://pbs.twimg.com/media/Pic${id}.jpg` },
                    { type: 'video', id_str: String(id), video_info: { variants: [
                        { content_type: 'video/mp4', url: `https://video.twimg.com/test/${id}.mp4` },
                    ] } },
                ] })));
                document.head.appendChild(script);
                await settle();
            };
            await publish([1]);
            const after = entries().length;
            const open = () => entries().find(button => button.title.startsWith('视频文件')).click();
            open();
            await publish(Array.from({ length: 210 }, (_, i) => i + 3));
            const panel = document.querySelector('body > [data-stash-x-video]').shadowRoot;
            panel.querySelector('button[aria-label="关闭"]').click();
            open();
            const address = panel.querySelector('input[readonly]')?.value || panel.querySelector('textarea[readonly]')?.value;
            // An explicit diagnostic snapshot is allowed to inspect all players.
            other.querySelectorAll = query;
            const { postsWithMedia, postsWithImages } = window.__stashXVideos.diagnostics();
            return { before, after, otherScans, address, postsWithMedia, postsWithImages };
        });
        assert.deepEqual(late, { before: 1, after: 2, otherScans: 0, address: 'https://video.twimg.com/test/1.mp4', postsWithMedia: 200, postsWithImages: 200 });
        assert.deepEqual(errors, []);
        console.log(`${engine.name()}: PASS response privacy, shared history, independent injection, local media updates and 225-post cache`);
    } finally { await page.close(); }
};
