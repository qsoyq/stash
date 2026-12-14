const assert = require('node:assert/strict');
const { renderX } = require('./x-helpers.js');

// X caps the frame and changes the left rail width at the wide breakpoint.
const html = `<!doctype html><style>
    body { margin: 0 }
    .frame { max-width: 1024px; padding-left: 72px; box-sizing: border-box }
    @media (min-width: 1280px) { .frame { max-width: 1280px; padding-left: 256px } }
    .grid { display: grid; --x-main-column-width: 600px; grid-template-columns: var(--x-main-column-width) minmax(0, 1fr) }
    main { min-width: 0; max-width: var(--x-main-column-width) }
    @media (max-width: 1023px) { .grid { grid-template-columns: 1fr } aside { display: none } }
</style><div class="group/app-frame frame"><div class="grid grid-cols-[var(--x-main-column-width)]">
    <main class="max-w-(--x-main-column-width)">Timeline</main><aside>Search</aside>
</div></div>`;

module.exports = async function checkDesktop(browser, engine) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const url = 'https://x.com/home';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const columns = () => page.evaluate(() => ['main', 'aside'].map(tag => document.querySelector(tag).offsetWidth));
    try {
        const { body } = await renderX(page, html, { enable_custom_layout: true, page_width_vw: 40 }, url);
        await page.route('**/*', route => route.fulfill({ body, contentType: 'text/html' }));
        await page.goto(url);
        for (const [width, main, side] of [[1440, 704, 320], [1280, 704, 320], [1084, 632, 320],
            [1024, 632, 320], [1000, 650, 0], [999, 600, 0], [1920, 704, 320]]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForFunction(expected => document.querySelector('main').offsetWidth === expected, main);
            assert.deepEqual(await columns(), [main, side], 'Viewport ' + width);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('aside').evaluate(el => { el.style.display = 'none'; });
        await page.waitForFunction(() => document.querySelector('main').offsetWidth === 936);
        await page.locator('aside').evaluate(el => { el.style.display = ''; });
        await page.waitForFunction(() => document.querySelector('aside').offsetWidth === 320);
        await page.evaluate(() => history.pushState({}, '', '/u/status/1'));
        await page.waitForFunction(() => document.querySelector('main').offsetWidth === 576);
        assert.deepEqual(await columns(), [576, 448], 'Preserve smaller requested widths');
        await page.evaluate(() => window.__stashXBlocker.destroy());
        assert.deepEqual(await columns(), [600, 424], 'Restore native grid');
        assert.deepEqual(errors, []);
        console.log(engine.name() + ': PASS desktop column widths, sidebar collapse, route change and cleanup');
    } finally { await page.close(); }
};
