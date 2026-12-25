const { execFileSync } = require('node:child_process');
const { renderX } = require('./x-helpers.js');
const assert = require('node:assert/strict');
const { readFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

module.exports = async function checkImages(browser, engine, width) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600 });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const bitmap = await page.evaluate(() => {
        const canvas = document.createElement('canvas');canvas.width = 320;canvas.height = 240;
        return ['#247b81', '#a84353', '#386b41', '#60518b', '#793632', '#203468'].map((color, index) => {
            const ctx = canvas.getContext('2d');ctx.fillStyle = color;ctx.fillRect(0, 0, 320, 240);
            ctx.fillStyle = '#fff';ctx.font = '30px sans-serif';ctx.fillText(`Image ${index + 1}`, 90, 130);
            return canvas.toDataURL(index === 1 ? 'image/png' : 'image/jpeg').split(',')[1];
        });
    });
    const photo = (post, index) => ({ type: 'photo', id_str: `${post}${index}`, media_url_https: `https://pbs.twimg.com/media/img${post}_${index}.${index === 2 ? 'png' : 'jpg'}`, expanded_url: `https://x.com/u/status/${post}/photo/${index}`, original_info: { width: 320, height: 240 } });
    const tweet = (id, media) => ({ __typename: 'Tweet', rest_id: id, media_entities2: media });
    const tiles = (id, indices) => `<div class="photos">${indices.map(index => `<div class="tile"><img alt="Photo ${index}" src="https://pbs.twimg.com/media/img${id}_${index}?format=${index === 2 ? 'png' : 'jpg'}&name=small"><a aria-label="View media" href="/u/status/${id}/photo/${index}"></a></div>`).join('')}</div>`;
    const quote = `<div role="link" data-testid="quoteTweet"><a href="/u/status/202"><time>Quote</time></a>${tiles('202', [1])}</div>`;
    const article = (id, indices, extra = '') => `<article id="post-${id}"><a href="/u/status/${id}"><time>Post ${id}</time></a>${tiles(id, indices)}${extra}</article>`;
    const timeline = `<article id="post-909"><div class="timeline"><div class="avatar"></div><div class="post-content"><a href="/u/status/909"><time>Post 909</time></a><div data-testid="tweetText">Timeline post with two images</div><div class="media-row">${tiles('909', [1, 2])}<span hidden></span></div><div role="group">Reply · Like · Share</div></div></div></article>`;
    const mixed = `<article id="post-910"><div class="timeline"><div class="avatar"></div><div class="post-content"><a href="/u/status/910"><time>Post 910</time></a><div data-testid="tweetText">Timeline post with a photo and a video</div><nav aria-label="Media"><div class="carousel-shell"><div data-testid="ScrollSnap-SwipeableList"><div data-testid="ScrollSnap-List" role="tablist"><div role="presentation">${tiles('910', [1])}</div><div role="presentation"><div data-testid="videoPlayer"><div data-testid="previewInterstitial"><button data-testid="playButton">Play</button></div></div></div></div></div><button class="next" aria-label="Next media">Next</button><span hidden></span></div></nav><div role="group">Reply · Like · Share</div></div></div></article>`;
    const replySingle = '<div role="article" data-href="/u/status/911"><a class="pointer-events-none" href="/u/status/911"></a><article role="none" id="post-911"><div class="timeline"><div class="avatar"></div><div class="reply-body"><div class="reply-header"><a href="/u/status/911"><span>3h</span></a></div><div class="reply-media"><div class="clipped-photo"><div class="photo-inner"><div class="photo-trigger" data-slot="xds-context-menu-trigger"><a class="photo-link" href="/u/status/911/photo/1"><img alt="Reply photo" src="https://pbs.twimg.com/media/img911_1?format=jpg&name=large"></a></div><div class="photo-badge"></div></div></div></div><div class="reply-actions" role="group">Reply · Like · Share</div></div></div></article></div>';
    const data = [tweet('101', [1, 2, 3, 4].map(index => photo('101', index))), tweet('202', [photo('202', 1)]), tweet('404', [{ type: 'video', media_url_https: 'https://pbs.twimg.com/amplify_video_thumb/404/img/poster.jpg' }, photo('404', 2), photo('404', 3)]), tweet('909', [photo('909', 1), photo('909', 2)]), tweet('911', [photo('911', 1)])];
    const batch = [1, 2, 3, 4, 5, 6];
    data.push(tweet('6060', batch.map(index => photo('6060', index))));
    // Reused media retains the source permalink even when displayed by another post.
    data[0].media_entities2[0].expanded_url = 'https://x.com/u/status/202/photo/1';
    data[0].media_entities2[0].source_status_id_str = '202';
    const roleArticleSingle = '<div role="article" id="post-808"><a href="/u/status/808">Post 808</a>' + tiles('808', [1]) + '</div>';
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:15px -apple-system,sans-serif;margin:0;color:#0f1419;background:white}main{max-width:580px;margin:auto;padding:16px}article,[role=article]{padding:16px 0;border-bottom:1px solid #ddd}.photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px}.tile{position:relative;aspect-ratio:4/3;overflow:hidden}.tile img{width:100%;height:100%;object-fit:cover}.tile a{position:absolute;inset:0}[data-testid=quoteTweet]{margin:12px;border:1px solid #ccc;padding:8px}</style><script>window.__INITIAL_STATE__=${JSON.stringify({ data })}</script></head><body><main>${article('101', [1, 2, 3, 4], quote)}${article('303', [], '<img src="https://pbs.twimg.com/profile_images/avatar.jpg"><div data-testid="card.wrapper"><img src="https://pbs.twimg.com/media/card?format=jpg&name=small"></div>')}${article('404', [2, 3], '<div data-testid="videoPlayer"><img src="https://pbs.twimg.com/amplify_video_thumb/404/img/poster.jpg"></div>')}${article('505', [1])}${article('707', [1])}${article('606', []).replace('<div class="photos"></div>', '<a href="/u/status/606/photo/1"><img src="https://example.com/foreign.jpg"></a>')}${roleArticleSingle}</main></body></html>`;
    const layoutHTML = html.replace('</style>', '.timeline{display:flex;gap:12px}.avatar{width:40px;height:40px;border-radius:50%;background:#ddd;flex:none}.post-content{flex:1;min-width:0}.media-row{display:flex;flex-direction:row;align-items:center;justify-content:center}.media-row>.photos{flex:none;width:100%}[data-testid=tweetText]{margin:8px 0}.carousel-shell{position:relative;display:flex;flex-direction:row}.carousel-shell>[data-testid=ScrollSnap-SwipeableList]{width:100%;min-width:0;flex:none}[data-testid=ScrollSnap-List]{display:flex;overflow:auto hidden;scroll-snap-type:x mandatory;gap:4px}[data-testid=ScrollSnap-List]>[role=presentation]{flex:0 0 calc(50% - 2px);scroll-snap-align:start}[data-testid=ScrollSnap-List] .photos{display:block}[data-testid=ScrollSnap-List] [data-testid=videoPlayer]{height:160px;background:#eee}.next{position:absolute;right:0;top:0}.reply-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}.reply-media{display:flex;flex-direction:column;gap:12px}.clipped-photo{position:relative;aspect-ratio:1/1;overflow:hidden}.photo-inner{position:relative;height:100%;width:100%}.photo-trigger,.photo-link{display:block;height:100%;width:100%}.photo-link img{display:block;width:100%;height:100%;object-fit:cover}.photo-badge{position:absolute;left:12px;bottom:12px;z-index:10;display:flex;align-items:center}</style>').replace('</main>', `${timeline}${mixed}${replySingle}${article('6060', batch)}</main>`);
    let rewritten;
    let failThird = false;
    const originals = [];
    let shellRequests = 0;
    try {
        await page.route('https://pbs.twimg.com/**', route => {
            const url = new URL(route.request().url());
            const index = Number(url.pathname.match(/_(\d+)/)?.[1]) || 1;
            if (url.searchParams.get('name') === 'orig') {
                originals.push(url.href);
                if (failThird && index === 3) return route.fulfill({ status: 503, contentType: 'text/html', body: 'Unavailable' });
            }
            return route.fulfill({ contentType: index === 2 ? 'image/png' : 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(bitmap[(index - 1) % bitmap.length], 'base64') });
        });
        await page.route('https://example.com/**', route => route.fulfill({ status: 404, body: '' }));
        await page.route('https://api.x.com/graphql/**', route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: tweet('707', [photo('707', 1)]) }));
        await page.route('https://x.com/**', route => {
            const pathname = new URL(route.request().url()).pathname;
            if (pathname.startsWith('/i/web/status/')) {
                shellRequests++;
                const id = pathname.split('/').at(-1);
                return route.fulfill({ contentType: 'text/html', body: id === '505' ? `<script type="application/json">${JSON.stringify(tweet(id, [photo(id, 1)]))}</script>` : '<html></html>' });
            }
            if (pathname.startsWith('/i/api/')) return route.fulfill({ json: tweet('707', [photo('707', 1)]) });
            return route.fulfill({ contentType: 'text/html; charset=utf-8', body: rewritten });
        });
        const folders = engine.name() === 'chromium' && width >= 600;
        await page.addInitScript(() => {
            const activation = navigator.userActivation;
            // Only replace the OS picker. Chromium performs real file I/O in
            // an isolated origin-private directory, including stream commits.
            const folderName = crypto.randomUUID();
            window.imageDirectory = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(folderName, { create: true });
            window.picks = [];
            if (typeof window.showDirectoryPicker === 'function') {
                window.showDirectoryPicker = async options => {
                    assertActivation();
                    window.picks.push(options);
                    if (window.pickerError) throw new DOMException('Unavailable', window.pickerError);
                    if (window.holdPicker) await new Promise(resolve => { window.resumePicker = resolve; });
                    return window.imageDirectory();
                };
            }
            window.shared = [];window.copied = [];window.shareFailure = null;window.supportShare = true;window.denyClipboard = false;
            Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: false } });
            Object.defineProperty(navigator, 'canShare', { configurable: true, value: ({ files }) => window.supportShare && files.length > 0 && files.every(file => file instanceof File && /^image\//.test(file.type)) });
            Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }) => {
                assertActivation();
                if (window.shareFailure) throw new DOMException('Cancelled', window.shareFailure);
                window.shared.push(await Promise.all(files.map(async file => ({ name: file.name, type: file.type, bytes: Array.from(new Uint8Array(await file.arrayBuffer())) }))));
            } });
            function assertActivation() { if (!activation.isActive) throw new Error('Missing user activation'); }
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { if (window.denyClipboard) throw new Error('Denied');window.copied.push(text); } } });
            document.addEventListener('click', () => { window.delegatedClicks = (window.delegatedClicks || 0) + 1; });
        });
        const slides = (count, offset = 0) => Array.from({ length: count }, (_, i) =>
            `<a href="/u/status/808/photo/${i + 1}"><img width="320" height="120" loading="${i + offset ? 'lazy' : 'eager'}" src="https://pbs.twimg.com/media/slide_${i + 1}?name=medium"></a>`).join('');
        const carousel = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><article>
            <div class="group/slides" id="strip" style="display:flex;overflow-x:auto">${slides(11)}</div>
            <div id="grid">${slides(2)}</div>
            <div class="group/slides" id="single">${slides(1, 1)}</div>
            <div style="height:3000px"></div>
            <div id="later" data-testid="ScrollSnap-List">${slides(2)}</div>
            </article></body></html>`;
        const lazy = id => page.locator('#' + id + ' img[loading=lazy]').count();
        for (const enabled of [false, true]) {
            rewritten = (await renderX(page, carousel, { preload_carousel_images: enabled, hide_chat_drawer: true })).body;
            await page.goto('https://x.com/u/status/808');
            await page.waitForFunction(() => window.__stashXBlocker !== undefined);
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            if (enabled && width < 600) {
                await page.waitForFunction(() => [...document.querySelectorAll('#strip img')].every(i => i.loading === 'eager' && i.complete && i.naturalWidth));
                assert.equal(await page.locator('#strip').evaluate(el => el.scrollLeft), 0);
                await page.locator('#strip').evaluate(el => el.append(document.querySelector('#grid a:last-child').cloneNode(true)));
                await page.waitForFunction(() => document.querySelectorAll('#strip img[loading=eager]').length === 12);
                assert.equal(await lazy('later'), 1);
                await page.locator('#later').scrollIntoViewIfNeeded();
                await page.waitForFunction(() => !document.querySelector('#later img[loading=lazy]'));
                await page.evaluate(() => window.__stashXBlocker.destroy());
                assert.equal(await lazy('strip'), 11);
            } else {
                assert.equal(await lazy('strip'), 10);
            }
            assert.equal(await lazy('grid'), 1);
            assert.equal(await lazy('single'), 1);
            assert.equal(originals.length, 0);
        }
        if (width < 600) {
            // Held responses keep download slots busy, so the queue order stays observable.
            const held = [];
            let holding = true;
            const image = { contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: Buffer.from(bitmap[0], 'base64') };
            const holdRoute = route => holding ? held.push(route) : route.fulfill(image);
            await page.route('https://pbs.twimg.com/media/hold_*', holdRoute);
            await page.addInitScript(() => {
                const decode = HTMLImageElement.prototype.decode;
                window.decoded = [];
                HTMLImageElement.prototype.decode = function () { window.decoded.push(this.getAttribute('src')); return decode.call(this); };
            });
            const holdSlides = (name, count, offset) => Array.from({ length: count }, (_, i) =>
                `<a href="/u/status/909/photo/${i + 1}"><img width="320" height="120" loading="${i + offset ? 'lazy' : 'eager'}" src="https://pbs.twimg.com/media/hold_${name}${i + 1}?name=medium"></a>`).join('');
            const strip = (id, name, count, offset) => `<div class="group/slides" id="${id}" style="display:flex;overflow-x:auto">${holdSlides(name, count, offset)}</div>`;
            // X renders posts after the page has loaded. #near starts within one screen
            // below the viewport; #far is several screens away.
            const queued = '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0"><article><div id="feed"></div></article></body></html>';
            const posts = `${strip('first', 'a', 11, 0)}<div style="height:1100px"></div>${strip('near', 'b', 11, 1)}<div style="height:4000px"></div>${strip('far', 'c', 4, 1)}`;
            const pattern = id => page.locator(`#${id} img`).evaluateAll(images => images.map(i => i.loading[0]).join(''));
            const until = async (check, message) => {
                for (let i = 0; i < 100; i++) {
                    if (await check()) return;
                    await page.waitForTimeout(50);
                }
                throw new Error(message);
            };
            rewritten = (await renderX(page, queued, { preload_carousel_images: true, hide_chat_drawer: true })).body;
            await page.goto('https://x.com/u/status/909');
            await page.waitForFunction(() => window.__stashXBlocker !== undefined);
            await page.evaluate(html => { document.getElementById('feed').innerHTML = html; }, posts);
            await page.waitForFunction(() => document.querySelectorAll('#first img[loading=eager], #near img[loading=eager]').length === 4);
            await page.waitForTimeout(300);
            // Three slots: leading slides of both strips go before the tail of the first strip.
            assert.equal(await pattern('first'), 'eee' + 'l'.repeat(8));
            assert.equal(await pattern('near'), 'e' + 'l'.repeat(10));
            assert.equal(await pattern('far'), 'llll');
            await until(() => held.some(route => route.request().url().includes('hold_a2?')), 'Preloaded slide was not requested');
            await held.splice(held.findIndex(route => route.request().url().includes('hold_a2?')), 1)[0].fulfill(image);
            await until(async () => await pattern('near') === 'ee' + 'l'.repeat(9), 'Settled slide did not free a slot');
            assert.equal(await pattern('first'), 'eee' + 'l'.repeat(8));
            holding = false;
            await Promise.all(held.splice(0).map(route => route.fulfill(image)));
            await page.waitForFunction(() => [...document.querySelectorAll('#first img, #near img')].every(i => i.loading === 'eager' && i.complete && i.naturalWidth));
            assert.equal(await pattern('far'), 'llll');
            const decoded = await page.evaluate(() => window.decoded.filter(src => /\/hold_[ab]\d+\?/.test(src)));
            assert.equal(new Set(decoded).size, 21, 'Preloaded slides were not decoded ahead of swiping');
            await page.unroute('https://pbs.twimg.com/media/hold_*', holdRoute);
        }
        const boot = async (enabled, method = 'system_share', videos = false) => {
            rewritten = (await renderX(page, layoutHTML, {
                enable_image_tools: enabled, image_save_method: method, enable_video_tools: videos,
            })).body || layoutHTML;
            await page.goto('https://x.com/u/status/101');
        };
        const entry = id => page.locator(`#post-${id}`).getByRole('button', { name: /^图片文件/ });
        const dialog = page.getByRole('dialog', { name: '图片文件', exact: true });
        const prompt = page.locator('[data-stash-x-video="save-prompt"]');
        const save = () => dialog.getByRole('button', { name: /^保存(?:全部|所选)/ });
        const close = () => dialog.getByRole('button', { name: '关闭', exact: true }).click();
        await boot(false);
        assert.equal(await page.evaluate(() => !!window.__stashXVideos), false, 'Disabled image tools installed media runtime');
        assert.equal(await page.getByRole('button', { name: /^图片文件/ }).count(), 0);
        const originalLayout = await page.locator('#post-909 .photos').evaluate(node => ({ left: node.getBoundingClientRect().left, width: node.getBoundingClientRect().width }));
        await boot(true);
        await entry('101').first().waitFor();
        const layout = await entry('909').evaluate(button => {
            const scope = document.querySelector('#post-909');
            const text = scope.querySelector('[data-testid="tweetText"]').getBoundingClientRect();
            const photos = scope.querySelector('.photos').getBoundingClientRect();
            const entry = button.getBoundingClientRect();
            return { textLeft: text.left, photoLeft: photos.left, photoWidth: photos.width, photoBottom: photos.bottom, entryLeft: entry.left, entryTop: entry.top };
        });
        console.log(`${engine.name()} ${width}px image entry layout: ${JSON.stringify(layout)}`);
        assert(Math.abs(layout.photoLeft - layout.textLeft) < 1, 'Image toolbar shifted photos away from the post text alignment');
        assert(Math.abs(layout.photoLeft - originalLayout.left) < 1 && Math.abs(layout.photoWidth - originalLayout.width) < 1, 'Image toolbar changed the original media geometry');
        assert(layout.entryTop >= layout.photoBottom, 'Image entry sits beside the photos instead of below them');
        assert(Math.abs(layout.entryLeft - layout.photoLeft) < 1, 'Image entry is not aligned with the photos');
        for (const scope of ['#post-101', '[data-testid="quoteTweet"]']) {
            const position = await page.locator(scope).getByRole('button', { name: /^图片文件/ }).first().evaluate(button => {
                const scope = button.getRootNode().host.parentElement;
                const photos = scope.querySelector('.photos').getBoundingClientRect();
                const entry = button.getBoundingClientRect();
                return { below: entry.top >= photos.bottom, aligned: Math.abs(entry.left - photos.left) < 1 };
            });
            assert(position.below && position.aligned, `${scope}: image entry moved into a grid or quote`);
        }
        const layoutArtifacts = path.join(os.tmpdir(), 'stash-x-image-verification');
        await mkdir(layoutArtifacts, { recursive: true });
        await page.locator('#post-909').screenshot({ path: path.join(layoutArtifacts, `${engine.name()}-${width}-entry-layout.png`) });
        assert.equal(await entry('101').count(), 2, 'Quote should have an independent entry');
        assert.equal(await entry('303').count(), 0, 'Avatar or link preview acquired an image entry');
        assert.equal(await entry('606').count(), 0, 'Foreign image acquired an entry');
        assert.equal(await entry('808').count(), 1, 'Single-photo role=article post was not identified');
        assert.equal(await entry('911').count(), 1, 'Single-photo reply with overlay badge was not mounted');
        assert.equal(await entry('911').getAttribute('aria-label'), '图片文件 · 1');
        const replyLayout = await entry('911').evaluate(button => {
            const scope = document.querySelector('#post-911');
            const frame = scope.querySelector('.clipped-photo');
            const actions = scope.querySelector('.reply-actions');
            const host = button.getRootNode().host;
            const frameRect = frame.getBoundingClientRect();
            const actionsRect = actions.getBoundingClientRect();
            const entryRect = button.getBoundingClientRect();
            return {
                escapedClip: !frame.contains(host),
                belowPhoto: entryRect.top >= frameRect.bottom,
                aboveActions: entryRect.bottom <= actionsRect.top,
                aligned: Math.abs(entryRect.left - frameRect.left) < 1,
                hasSize: entryRect.width > 0 && entryRect.height > 0,
            };
        });
        assert(replyLayout.escapedClip && replyLayout.belowPhoto && replyLayout.aboveActions && replyLayout.aligned && replyLayout.hasSize, `Clipped single-photo reply entry was hidden or misplaced: ${JSON.stringify(replyLayout)}`);
        await entry('911').click();
        await dialog.waitFor();
        assert.equal(await dialog.getByRole('checkbox', { name: /^选择图片/ }).count(), 1);
        await close();
        assert.equal(await entry('404').getAttribute('aria-label'), '图片文件 · 2', 'Video poster counted as a photo');
        assert.equal(await page.getByRole('button', { name: /^视频文件 · / }).count(), 0, 'Image switch enabled video tools');
        await entry('101').first().click();
        await dialog.waitFor();
        assert.equal(await page.evaluate(() => window.delegatedClicks || 0), 0, 'Entry triggered the tweet click handler');
        assert.equal(await dialog.getByRole('checkbox', { name: /^选择图片/ }).count(), 4);
        assert.equal(await save().getAttribute('aria-label'), '保存全部（4）');
        await dialog.locator('.image-pick img').first().evaluate(img => img.decode());
        assert.equal(await dialog.locator('.image-pick img').first().evaluate(img => img.naturalWidth), 320, 'Thumbnail is blank');
        await dialog.getByRole('checkbox', { name: '选择图片 1', exact: true }).uncheck();
        assert(await dialog.getByRole('checkbox', { name: '全选图片' }).evaluate(input => input.indeterminate));
        assert.equal(await save().getAttribute('aria-label'), '保存所选（3）');
        await dialog.getByRole('button', { name: '复制图片 2 地址' }).click();
        assert.equal(await page.evaluate(() => window.copied.at(-1)), 'https://pbs.twimg.com/media/img101_2?format=png&name=orig');
        assert.equal(await save().getAttribute('aria-label'), '保存所选（3）', 'Copy toggled image selection');
        await page.evaluate(() => { window.denyClipboard = true; });
        await dialog.getByRole('button', { name: '复制图片 2 地址' }).click();
        assert.equal(await dialog.getByRole('textbox', { name: '图片 2 原图地址' }).inputValue(), 'https://pbs.twimg.com/media/img101_2?format=png&name=orig');
        await dialog.getByRole('checkbox', { name: '全选图片' }).check();
        await dialog.getByRole('checkbox', { name: '全选图片' }).uncheck();
        assert(await save().isDisabled());
        await dialog.getByRole('checkbox', { name: '选择图片 2', exact: true }).check();
        await save().click();
        await prompt.waitFor();
        await page.evaluate(() => { window.shareFailure = 'AbortError'; });
        await prompt.getByRole('button', { name: '系统分享', exact: true }).click();
        await prompt.getByText('已取消分享。').waitFor();
        await page.evaluate(() => { window.shareFailure = null; });
        await prompt.getByRole('button', { name: '系统分享', exact: true }).click();
        await prompt.waitFor({ state: 'detached' });
        assert.deepEqual(await page.evaluate(() => window.shared[0]), [{ name: 'x-101-image-2.png', type: 'image/png', bytes: Array.from(Buffer.from(bitmap[1], 'base64')) }], 'Selected image, MIME or bytes changed');
        await close();
        await page.locator('[data-testid="quoteTweet"]').getByRole('button', { name: /^图片文件/ }).click();
        assert.equal(await dialog.getByRole('checkbox', { name: /^选择图片/ }).count(), 1, 'Parent images mixed into quote');
        await close();
        await entry('505').click();
        await dialog.locator('.image-meta').getByText('1 · 320×240', { exact: true }).waitFor();
        await dialog.getByRole('button', { name: '保存全部（1）' }).waitFor();
        await save().click();
        await prompt.getByText('图片已准备好。').waitFor();
        assert(shellRequests > 0, 'DOM fallback skipped metadata lookup');
        await close();
        await entry('707').click();
        await dialog.getByText('未取得完整图片数据，可重新读取。').waitFor();
        await page.evaluate(async url => { await (await fetch(url)).json(); }, width < 600 ? 'https://api.x.com/graphql/query/TweetDetail' : '/i/api/graphql/query/TweetDetail');
        await dialog.locator('.image-meta').getByText('1 · 320×240', { exact: true }).waitFor();
        await save().click();
        await prompt.getByText('图片已准备好。').waitFor();
        await close();

        await boot(true);
        await entry('101').first().click();
        failThird = true;
        const countBefore = originals.length;
        await save().click();
        await dialog.getByText('1 张图片准备失败，请重试或调整选择。').waitFor();
        assert.equal(await prompt.count(), 0, 'Partial preparation silently shared an incomplete set');
        assert.equal(await save().getAttribute('aria-label'), '保存全部（4）');
        assert.equal(originals.length - countBefore, 4);
        failThird = false;
        await save().click();
        await prompt.waitFor();
        assert.equal(originals.length - countBefore, 5, 'Retry refetched successful originals');
        await dialog.getByRole('checkbox', { name: '选择图片 1', exact: true }).uncheck();
        await prompt.waitFor({ state: 'detached' });
        assert.equal(await save().getAttribute('aria-label'), '保存所选（3）', 'Selection change retained prepared files for the old selection');
        await dialog.getByRole('checkbox', { name: '选择图片 1', exact: true }).check();
        await save().click();
        await prompt.waitFor();
        const artifacts = path.join(os.tmpdir(), 'stash-x-image-verification');
        await mkdir(artifacts, { recursive: true });
        await page.screenshot({ path: path.join(artifacts, `${engine.name()}-${width}.png`) });
        assert(await dialog.evaluate(node => { const r = node.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && node.scrollWidth <= node.clientWidth; }), 'Image panel overflows the viewport');
        assert(await prompt.getByRole('button', { name: '系统分享', exact: true }).evaluate(node => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'Prepared share action is clipped below the viewport');
        await prompt.getByRole('button', { name: '系统分享', exact: true }).click();
        await prompt.waitFor({ state: 'detached' });
        assert.deepEqual((await page.evaluate(() => window.shared[0])).map(file => file.name), ['x-101-image-1.jpg', 'x-101-image-2.png', 'x-101-image-3.jpg', 'x-101-image-4.jpg'], 'Image order was lost');
        await page.evaluate(() => { window.supportShare = false; });
        await save().click();
        await prompt.getByText(folders ? '此浏览器不支持分享这些图片，可保存到文件夹或下载 ZIP。' : '此浏览器不支持分享这些图片，可使用浏览器下载。').waitFor();
        const downloads = [];
        page.on('download', file => downloads.push(file));
        const zipButton = () => dialog.getByRole('button', { name: '下载 ZIP', exact: true });
        async function checkDownload(button, post, indices, zip = false) {
            const names = indices.map(i => `x-${post}-image-${i}.${i === 2 ? 'png' : 'jpg'}`);
            const expected = zip ? [`x-${post}-images.zip`] : names;
            const start = downloads.length;
            const ready = page.waitForEvent('download', () => downloads.length === start + expected.length);
            await button.click();
            await ready;
            if (zip) {
                await dialog.getByText(`已请求下载 ZIP，内含 ${indices.length} 张原图。`).waitFor();
                const archive = await downloads[start].path();
                const entries = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
                assert.deepEqual(entries, names);
                for (const [i, name] of names.entries()) {
                    assert.deepEqual(execFileSync('unzip', ['-p', archive, name]), Buffer.from(bitmap[indices[i] - 1], 'base64'));
                }
            } else {
                for (const [i, index] of indices.entries()) {
                    assert.deepEqual(await readFile(await downloads[start + i].path()), Buffer.from(bitmap[index - 1], 'base64'));
                }
            }
            assert.deepEqual(downloads.slice(start).map(file => file.suggestedFilename()), expected);
        }
        async function checkFolder(button, post, indices, collision = false) {
            const before = downloads.length;
            await button.click();
            await dialog.getByText(`已保存 ${indices.length} 张原图到所选文件夹。`).waitFor();
            const saved = await page.evaluate(async post => {
                const directory = await window.imageDirectory();
                const entries = {};
                for await (const [name, handle] of directory.entries()) {
                    if (name.startsWith(`x-${post}-`)) entries[name] = Array.from(new Uint8Array(await (await handle.getFile()).arrayBuffer()));
                }
                return entries;
            }, post);
            const expected = {};
            if (collision) expected[`x-${post}-image-1.jpg`] = [42];
            for (const i of indices) {
                const suffix = collision && i === 1 ? '-2' : '';
                expected[`x-${post}-image-${i}${suffix}.${i === 2 ? 'png' : 'jpg'}`] = Array.from(Buffer.from(bitmap[i - 1], 'base64'));
            }
            assert.deepEqual(Object.keys(saved).sort(), Object.keys(expected).sort());
            for (const name of Object.keys(expected)) assert.deepEqual(saved[name], expected[name], name);
            assert.deepEqual(await page.evaluate(() => window.picks.at(-1)), { mode: 'readwrite' });
            assert.equal(downloads.length, before, 'Folder save also triggered a download');
        }
        const beforeFallback = originals.length;
        if (folders) {
            await checkFolder(prompt.getByRole('button', { name: '保存到文件夹' }), '101', [1, 2, 3, 4]);
            await save().click();
        }
        if (width >= 600) await checkDownload(zipButton(), '101', [1, 2, 3, 4], true);
        else await checkDownload(prompt.getByRole('button', { name: '浏览器下载' }), '101', [1, 2, 3, 4]);
        assert.equal(originals.length, beforeFallback, 'Browser fallback fetched prepared images again');
        await close();

        await boot(true, 'browser');
        if (width >= 600) {
            await entry('6060').click();
            if (folders) {
                assert.equal(await save().getAttribute('aria-label'), '保存全部（6）到文件夹');
                const beforePicker = originals.length;
                const beforeDownloads = downloads.length;
                for (const [error, message] of [['AbortError', '已取消选择文件夹。'], ['NotAllowedError', '无法写入文件夹，请允许访问或下载 ZIP。']]) {
                    await page.evaluate(error => { window.pickerError = error; }, error);
                    await save().click();
                    await dialog.getByText(message).waitFor();
                    assert(await save().isEnabled() && await zipButton().isEnabled());
                }
                assert.equal(originals.length, beforePicker, 'Fetched before folder permission');
                assert.equal(downloads.length, beforeDownloads, 'Picker cancellation silently downloaded files');
                await page.evaluate(async () => {
                    window.pickerError = null;
                    const directory = await window.imageDirectory();
                    const existing = await directory.getFileHandle('x-6060-image-1.jpg', { create: true });
                    const writer = await existing.createWritable();
                    await writer.write(new Uint8Array([42]));
                    await writer.close();
                });
                await dialog.screenshot({ path: path.join(artifacts, 'desktop-image-folder.png') });
                await checkFolder(save(), '6060', batch, true);
            }
            await checkDownload(zipButton(), '6060', batch, true);
            await close();
        }
        await entry('101').first().click();
        await dialog.getByRole('checkbox', { name: '选择图片 1', exact: true }).uncheck();
        await dialog.getByRole('checkbox', { name: '选择图片 3', exact: true }).uncheck();
        if (folders) {
            await checkFolder(save(), '101', [2, 4]);
        } else await checkDownload(save(), '101', [2, 4]);
        if (width >= 600) await checkDownload(zipButton(), '101', [2, 4], true);
        await dialog.getByRole('checkbox', { name: '选择图片 4', exact: true }).uncheck();
        assert.equal(await zipButton().count(), 0);
        await checkDownload(save(), '101', [2]);
        await close();
        await entry('404').click();
        if (folders) {
            await page.evaluate(() => { window.holdPicker = true; });
            await save().click();
            await page.waitForFunction(() => !!window.resumePicker);
            assert(await save().isDisabled() && await zipButton().isDisabled());
            await close();
            await entry('404').click();
            await page.evaluate(() => {
                window.holdPicker = false;
                window.resumePicker();
                const create = FileSystemFileHandle.prototype.createWritable;
                FileSystemFileHandle.prototype.createWritable = function (...args) {
                    if (this.name === 'x-404-image-3.jpg') throw new DOMException('Denied', 'NotAllowedError');
                    return create.apply(this, args);
                };
            });
            await save().click();
            await dialog.getByText('已保存 1/2 张，写入失败。请检查文件夹权限或下载 ZIP。').waitFor();
            assert(await save().isEnabled());
            await checkDownload(zipButton(), '404', [2, 3], true);
        } else {
            await checkDownload(save(), '404', [2, 3]);
            if (width < 600) await dialog.getByText('已请求下载 2 张图片。').waitFor();
            else await dialog.getByText(/若只收到一张/).waitFor();
            assert.equal(await page.evaluate(() => window.picks.length), 0);
        }
        assert.equal(await prompt.count(), 0, 'Browser mode offered system share');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => { document.querySelector('#post-404 a').href = '/u/status/999'; });
        await entry('404').waitFor({ state: 'detached' });
        await entry('101').first().click();
        await page.evaluate(() => history.pushState({}, '', '/home'));
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.__stashXVideos.destroy());
        assert.equal(await page.getByRole('button', { name: /^图片文件/ }).count(), 0);
        assert.equal(await page.getByRole('dialog', { name: '图片文件' }).count(), 0);
        // Both tools must stay outside the native swipeable list, independently
        // and together, including the poster-to-video hydration transition.
        for (const [images, videos] of [[false, false], [true, false], [false, true], [true, true]]) {
            await boot(images, 'system_share', videos);
            const scope = page.locator('#post-910');
            if (images) await scope.getByRole('button', { name: /^图片文件/ }).waitFor();
            if (videos) await scope.getByRole('button', { name: /^视频文件 · / }).waitFor();
            const inspect = () => scope.evaluate(scope => {
                const list = scope.querySelector('[data-testid="ScrollSnap-List"]');
                const text = scope.querySelector('[data-testid="tweetText"]').getBoundingClientRect();
                const carousel = scope.querySelector('nav').getBoundingClientRect();
                const first = list.querySelector('[role="presentation"]').getBoundingClientRect();
                const controls = Array.from(scope.querySelectorAll('[data-stash-x-video]')).map(host => {
                    const button = host.shadowRoot.querySelector('button');
                    const rect = button.getBoundingClientRect();
                    return { label: button.getAttribute('aria-label'), below: rect.top >= carousel.bottom, aligned: Math.abs(rect.left - text.left) < 1, unwrapped: button.querySelector('span').getBoundingClientRect().height < 30 };
                });
                return { inside: list.querySelectorAll('[data-stash-x-video]').length, textLeft: text.left, photoLeft: first.left, width: list.getBoundingClientRect().width, controls };
            });
            const state = await inspect();
            console.log(`${engine.name()} ${width}px mixed layout (${images}/${videos}): ${JSON.stringify(state)}`);
            assert.equal(state.inside, 0, 'A media entry became a carousel slide');
            assert(Math.abs(state.photoLeft - state.textLeft) < 1, 'Mixed media lost text alignment');
            assert.equal(state.controls.length, Number(images) + Number(videos));
            assert(state.controls.every(control => control.below && control.aligned && control.unwrapped), 'Mixed media entry is beside the carousel or wrapped vertically');
            if (videos) {
                await scope.locator('[data-testid="previewInterstitial"]').evaluate(preview => preview.replaceWith(document.createElement('video')));
                await scope.getByRole('button', { name: /^视频文件 · / }).waitFor();
                assert.deepEqual(await inspect(), state, 'Video hydration shifted or duplicated media controls');
            }
            if (images && videos) await scope.screenshot({ path: path.join(layoutArtifacts, `${engine.name()}-${width}-mixed-entry-layout.png`) });
        }
        assert.deepEqual(errors, []);
        console.log(`${engine.name()} ${width}px: PASS image-only mode, original formats/order, quote isolation, selection/copy, metadata fallback, batch share/download, retry and cleanup`);
    } finally { await page.close(); }
};
