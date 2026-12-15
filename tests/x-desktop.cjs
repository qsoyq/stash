const assert = require('node:assert/strict');
const { renderX } = require('./x-helpers.js');

// X caps the frame and changes the left rail width at the wide breakpoint.
const html = `<!doctype html><style>
    body { margin: 0 }
    .frame { --x-main-column-width: 600px; max-width: 1024px; margin: auto; overflow-x: clip }
    .grid { display: grid; min-width: 0; grid-template-columns: var(--x-main-column-width) minmax(0, 1fr) }
    .outer { grid-template-columns: auto 1fr; justify-content: center }
    /* Size the whole rail so platform button fonts cannot widen the grid track. */
    #rail { width: 72px }
    #account { max-width: 100% }
    @media (min-width: 1280px) { .frame { max-width: 1280px } #rail { width: 256px } }
    main { min-width: 0; max-width: var(--x-main-column-width) }
    @media (max-width: 1023px) {
        .outer { grid-template-columns: auto minmax(0, var(--x-main-column-width)) }
        .inner { grid-template-columns: 1fr }
        aside { display: none }
    }
</style><div class="group/app-frame frame"><div class="grid outer grid-cols-[auto_minmax(0,var(--x-main-column-width))]">
    <div class="hidden sm:block"><div id="rail" class="sticky w-(--x-sidebar-expanded)">
        <div class="[container-name:rail]"><nav><a href="/home">Home</a></nav></div>
        <button id="account">Account</button>
    </div></div><div class="grid inner col-start-2 grid-cols-[var(--x-main-column-width)]">
    <main class="max-w-(--x-main-column-width)"><div class="w-(--x-sidebar-expanded)">Timeline</div></main><aside>Search</aside>
</div></div></div>`;

module.exports = async function checkDesktop(browser, engine) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const url = 'https://x.com/home';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const columns = () => page.evaluate(() => ['main', 'aside'].map(tag => document.querySelector(tag).offsetWidth));
    try {
        let body;
        const load = async settings => {
            body = (await renderX(page, html, settings, url)).body;
            await page.goto(url);
        };
        await page.route('**/*', route => route.fulfill({ body, contentType: 'text/html' }));
        const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const checkBounds = async (center = false) => {
            await settle();
            const [left, right, transform] = await page.evaluate(() => {
                const main = document.querySelector('main');
                const rect = main.getBoundingClientRect();
                const grid = main.parentElement.getBoundingClientRect();
                return [rect.left - grid.left, grid.right - rect.right, main.style.transform];
            });
            assert(left >= -0.5 && right >= -0.5, 'Reading column overlaps navigation or exceeds frame: ' + [left, right]);
            if (center) assert(Math.abs(left - right) < 1, 'Column not centered inside remaining space');
            assert.equal(transform, '', 'Grid layout left an inline translation');
        };
        await load({ enable_custom_layout: true, page_width_vw: 40, center_primary_column: true });
        await page.setViewportSize({ width: 1001, height: 900 });
        await settle();
        await page.setViewportSize({ width: 1440, height: 900 });
        await checkBounds();
        for (const [width, main, side] of [[1440, 704, 320], [1280, 704, 320], [1084, 632, 320],
            [1024, 632, 320], [1000, 650, 0], [999, 600, 0], [1920, 704, 320]]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForFunction(expected => document.querySelector('main').offsetWidth === expected, main);
            assert.deepEqual(await columns(), [main, side], 'Viewport ' + width);
            await checkBounds();
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('aside').evaluate(el => { el.style.display = 'none'; });
        await page.waitForFunction(() => document.querySelector('main').offsetWidth === 936);
        await checkBounds(true);
        await page.locator('aside').evaluate(el => { el.style.display = ''; });
        await page.waitForFunction(() => document.querySelector('aside').offsetWidth === 320);
        await page.evaluate(() => history.pushState({}, '', '/u/status/1'));
        await page.waitForFunction(() => document.querySelector('main').offsetWidth === 576);
        assert.deepEqual(await columns(), [576, 448], 'Preserve smaller requested widths');
        await page.evaluate(() => window.__stashXBlocker.destroy());
        assert.deepEqual(await columns(), [600, 424], 'Restore native grid');
        await checkBounds();
        for (const center of [true, false]) {
            await load({ enable_custom_layout: true, home_width_vw: 100, center_primary_column: center, hide_sidebar_trends: true });
            await page.locator('aside').evaluate(el => el.replaceChildren());
            await checkBounds(center);
            assert.deepEqual(await columns(), [1024, 0], 'Empty sidebar must not allow clipping');
            await page.locator('aside').evaluate(el => el.remove());
            await checkBounds(center);
            await page.evaluate(() => window.__stashXBlocker.destroy());
            await checkBounds();
        }
        await load({ center_primary_column: true });
        await page.locator('aside').evaluate(el => el.remove());
        await checkBounds(true);
        assert.equal(await page.locator('main').evaluate(el => el.offsetWidth), 600);
        // The desktop rail survives link replacement during route changes.
        for (const hide_bottom_bar_on_scroll of [false, true]) {
            await load({ hide_bottom_bar: true, hide_bottom_bar_on_scroll, enable_custom_layout: true });
            const checkHidden = async () => {
                assert.equal(await page.locator('#account').isVisible(), false, 'The entire rail must stay hidden');
                assert(await page.locator('main div').isVisible(), 'A width variable alone does not identify a rail');
                assert.deepEqual(await columns(), [936, 344], 'Full hiding must free the left track');
            };
            await checkHidden();
            await page.locator('nav').evaluate(nav => nav.replaceChildren());
            await checkHidden();
            await page.locator('nav').evaluate(nav => { nav.innerHTML = '<div><a href="/home">Home</a></div>'; });
            await checkHidden();
            await page.setViewportSize({ width: 900, height: 900 });
            assert.equal(await page.locator('nav a').isVisible(), false, 'Keep narrow desktop navigation hidden');
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.evaluate(() => window.__stashXBlocker.destroy());
            assert(await page.locator('#account').isVisible());
            assert.deepEqual(await columns(), [600, 424], 'Restore the original left track');
        }
        assert.deepEqual(errors, []);
        console.log(engine.name() + ': PASS desktop column widths, sidebar collapse, route change and cleanup');
    } finally { await page.close(); }
};
