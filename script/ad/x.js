/** @namespace x */

// Stash executes this file as an async function body. Do not redeclare injected globals.
function echo(...args) {
    console.log('[x-ad]', ...args)
}

function getScriptType() {
    return typeof $script !== 'undefined' ? $script.type : 'undefined'
}

function getScriptResponseBody() {
    const body = $response.body
    return typeof body === 'string' ? body : body == null ? '' : new TextDecoder('utf-8').decode(new Uint8Array(body))
}

async function get(params) {
    return new Promise((resolve, reject) => {
        $httpClient.get(params, (error, response, data) => {
            if (error) reject(new Error(String(error)))
            else resolve({ response, data })
        })
    })
}

function getXOptions(argument) {
    const options = {
        block_ads_and_recommendations: true,
        hide_top_nav: true,
        hide_home_composer: true,
        hide_chat_drawer: true,
        hide_sidebar_trends: true,
        hide_nav_grok: true,
        hide_nav_premium: true,
        hide_nav_verified_orgs: true,
        hide_nav_jobs: true,
        hide_account_menu: true,
        hide_grok_drawer: true,
        hide_floating_post_button: true,
        hide_reply_permissions: true,
        hide_grok_actions: true,
        hide_translate_button: true,
        hide_automated_content: true,
        hide_probable_spam_prompt: true,
        enable_custom_layout: true,
        home_width_vw: 65,
        page_width_vw: 55,
        center_primary_column: true,
        enable_escape_back: true,
        enable_double_tap_back: false,
        enable_layout_diagnostics: false,
        hide_bottom_bar: false,
        hide_bottom_bar_on_scroll: true,
        hide_nav_notifications: false,
        hide_nav_messages: false,
        hide_notification_badge: false,
        hide_show_posts_prompt: false,
        enable_video_tools: true,
        close_video_panel_on_safari_open: true,
        enable_share_menu_download: false,
        video_save_method: 'browser',
        enable_image_tools: false,
        preload_carousel_images: false,
        image_save_method: 'system_share',
    }
    if (!argument) return options
    let supplied
    try {
        supplied = JSON.parse(argument)
    } catch (_) {
        console.log('[x-ad] 参数不是有效 JSON，使用默认设置')
        return options
    }
    if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied)) return options
    for (const key of Object.keys(options)) {
        if (typeof options[key] === 'boolean' && typeof supplied[key] === 'boolean') {
            options[key] = supplied[key]
        } else if (typeof options[key] === 'number' && Number.isInteger(supplied[key]) && supplied[key] >= 30 && supplied[key] <= 100) {
            options[key] = supplied[key]
        } else if (['video_save_method', 'image_save_method'].includes(key) && ['browser', 'system_share'].includes(supplied[key])) {
            options[key] = supplied[key]
        }
    }
    // Old overrides sent separate Grok flags and did not apply mobile defaults to the rail.
    if (typeof supplied.hide_bottom_grok === 'boolean') {
        options.hide_bottom_grok = supplied.hide_bottom_grok
        for (const key of ['hide_desktop_sidebar', 'hide_desktop_sidebar_on_scroll', 'hide_desktop_post_button']) {
            options[key] = supplied[key] === true
        }
    }
    return options
}

function getXNavigationSelectors() {
    const legacyTopNav = "[data-testid='TopNavBar']"
    const mobileTopNav = "main header.x-page-header-surface > [class~='sm:hidden'][class~='h-[53px]']:not(:has([role='tablist'], input, [role='search']))"
    const primaryColumn = ":is([data-testid='primaryColumn'], main[class*='--x-main-column-width'])"
    const sidebarColumn = ":is([data-testid='sidebarColumn'], main[class*='--x-main-column-width'] + aside)"
    const mobileControls = "[class*='--x-bottom-bar-offset']"
    const mobileBottomBar = `${mobileControls} > nav[class~='row-start-2']`
    const homeHeader = "header:is(.x-page-header-surface, [data-page-header])"
    const classicRow = "[data-testid='primaryColumn'] > div > div"
    // Only collapse the tab row. Its sticky parent also hosts the new-post prompt.
    const classicList = "nav [data-testid='ScrollSnap-List'][role='tablist']"
    const classicTabs = `${classicRow}:first-child > div:has(${classicList} [role='tab']):not(:has([data-testid='toolBar'], [role='textbox'], article, input, [role='search']))`
    const classicComposer = `${classicRow}:not([role='dialog']):has([data-testid='tweetTextarea_0'][role='textbox']):has([data-testid='toolBar']):not(:has(article, [role='region'], [role='dialog'], [data-testid='cellInnerDiv']))`
    return {
        legacyTopNav, homeHeader, classicTabs, classicComposer,
        timelineTabs: `main ${homeHeader} [role='tablist'], ${classicRow}:first-child ${classicList}:not([data-testid='toolBar'] *)`,
        primaryColumn, sidebarColumn, mobileControls,
        topNav: `${legacyTopNav}, ${mobileTopNav}`,
        mobileBottomBar,
        bottomBar: `[data-testid='BottomBar'], ${mobileBottomBar}`,
    }
}

// Accumulate small movements, resetting when direction reverses. The caller
// clamps the scroll offset to account for page-end rubber banding.
function nextScrollState(previous, y) {
    const delta = y - previous.lastY
    const direction = Math.sign(delta)
    const distance = direction && direction !== previous.direction ? delta : previous.distance + delta
    return {
        lastY: y,
        direction: direction || previous.direction,
        distance: y <= 8 ? 0 : distance,
        collapsed: y <= 8 ? false : Math.abs(distance) >= 8 ? distance > 0 : previous.collapsed,
    }
}

// Serialized into each entrypoint. A single subscription list belongs to the
// page, independent of the order in which layout and media start or stop.
function subscribeXRoute(callback) {
    if (window.__stashXRoutes) return window.__stashXRoutes(callback)
    const listeners = new Set()
    const hooks = []
    function notify(pathChanged) {
        for (const listener of listeners) {
            try { listener(pathChanged) } catch (_) { /* Preserve site navigation and the other listeners. */ }
        }
    }
    const pop = () => notify(true)
    window.addEventListener('popstate', pop)
    for (const key of ['pushState', 'replaceState']) {
        const original = window.history[key]
        if (typeof original !== 'function') continue
        const wrapper = function (...args) {
            const before = new URL(window.location.href).pathname
            const result = original.apply(this, args)
            notify(new URL(window.location.href).pathname !== before)
            return result
        }
        window.history[key] = wrapper
        hooks.push(() => { if (window.history[key] === wrapper) window.history[key] = original })
    }
    function subscribe(listener) {
        listeners.add(listener)
        return () => {
            if (!listeners.delete(listener) || listeners.size) return
            window.removeEventListener('popstate', pop)
            hooks.forEach(restore => restore())
            if (window.__stashXRoutes === subscribe) delete window.__stashXRoutes
        }
    }
    window.__stashXRoutes = subscribe
    return subscribe(callback)
}

// Injected after the body is available. All external helpers travel with the call.
function removeAdsCode({ options, navigation, blockedPostIds = [] }, { subscribeXRoute, nextScrollState }) {
    const { homeHeader, classicTabs, classicComposer } = navigation
    const { primaryColumn, sidebarColumn, mobileControls, legacyTopNav, topNav, mobileBottomBar, bottomBar } = navigation
    window.__stashXBlocker?.destroy()
    const hiddenClass = 'x-ad-hidden'
    const sidebarClass = 'x-ad-empty-sidebar'
    const autoHideBottomBar = options.hide_bottom_bar_on_scroll && !options.hide_bottom_bar
    const autoHideRail = options.hide_desktop_sidebar_on_scroll && !options.hide_desktop_sidebar
    const autoHideNavigation = autoHideBottomBar || autoHideRail
    const preloadPhotos = options.preload_carousel_images && window.matchMedia('(pointer: coarse)').matches && typeof IntersectionObserver === 'function'
    const needsUpdates = preloadPhotos || Object.entries(options).some(([key, value]) =>
        !['enable_escape_back', 'enable_double_tap_back', 'preload_carousel_images'].includes(key) && value === true)
    // The named rail survives link replacement and no longer needs an app-frame ancestor.
    // Keep the home-link fallback scoped to the older desktop frame.
    const railContainer = "div[class*='--x-sidebar-expanded']"
    const rail = `:is(${railContainer}:has(> [class~='[container-name:rail]']), [class~='group/app-frame'] ${railContainer}:has(nav > a[href='/home']))`
    const desktopRail = `:is(${rail}, header[role='banner']:has(nav a[href='/home']):not(:has([data-testid='BottomBar'])))`
    const dock = "[data-slot='xds-dock-window']"
    const navLink = selector => `header a:is(${selector}), ${rail} nav > a:is(${selector})`
    const post = ":is([role='article'], main[class*='--x-main-column-width'] article)"
    // X renders the composer before the tablist is hydrated. Identify it independently.
    const homeComposer = "div:has(> form input[type='file'][accept*='image/'][accept*='video/'])"
    const simpleRules = [
        ['hide_desktop_sidebar', desktopRail],
        ['hide_desktop_post_button', `${desktopRail} :is(a[href='/compose/post'], a[href='/compose/tweet'], [data-testid='SideNav_NewTweet_Button'])`],
        ['hide_chat_drawer', "[data-testid='chat-drawer-main']"],
        ['hide_nav_grok', navLink("[aria-label='Grok'], [href='/i/grok']")],
        ['hide_nav_premium', navLink("[aria-label='Premium'], [href='/i/premium_sign_up']")],
        ['hide_nav_verified_orgs', navLink("[aria-label='Verified Orgs'], [href='/i/verified-orgs-signup']")],
        ['hide_nav_jobs', navLink("[aria-label='Jobs'], [href='/jobs'], [href='/i/jobs']")],
        ['hide_account_menu', `:is(header, ${rail}) :is(button[aria-label='Account menu'], button[aria-label='账号菜单'], button[aria-label='帳號選單'], [data-testid='SideNav_AccountSwitcher_Button'])`],
        ['hide_grok_drawer', `${dock}:has(> button[aria-expanded='false'][aria-label*='Grok'])`],
        ['hide_chat_drawer', `${dock}:has(> button[aria-expanded='false']:is([aria-label='聊天'], [aria-label='Chat'], [aria-label='Messages'], [aria-label='私信']))`],
        ['hide_home_composer', `html.x-ad-home-layout ${classicComposer}`],
        ['hide_home_composer', `html.x-ad-home-layout main[class*='--x-main-column-width'] ${homeHeader} + ${homeComposer}`],
        ['hide_sidebar_trends', "main[class*='--x-main-column-width'] + aside section:has(> a[href='/explore']):has(> div > section[aria-labelledby] > h2.sr-only):has(a[href^='/search?'])"],
        ['hide_floating_post_button', `[data-testid='FloatingActionButtonBase'], ${mobileControls}:has(> nav.row-start-2) > button.row-start-1.size-12:has(> svg)`],
        ['hide_grok_drawer', "[data-testid='GrokDrawer']"],
        ['hide_grok_actions', `button[aria-label='Grok actions'], ${post} [class~='@container/post'] button:has(svg path[d^='m9.27 15.28 7.98-5.92'])`],
        ['hide_translate_button', `button[aria-label='Translate post'], ${post} button:is([aria-label='翻译帖子'], [aria-label='翻譯貼文'], [aria-label='Translate Tweet'])`],
        ['hide_reply_permissions', "[data-testid='tweetReplyRestrictions'], [data-testid='reply-restrictions']"],
        ['hide_sidebar_trends', `${sidebarColumn} :is([data-testid='trend'], [data-testid='trends'])`],
        ['block_ads_and_recommendations', `${sidebarColumn} section:has(> a:is([href='/i/connect_people'], [href^='/i/connect_people?']))`],
        ['block_ads_and_recommendations', `${sidebarColumn} nav:has(a:is([href='/tos'], [href='https://x.com/tos'])):has(a:is([href='/privacy'], [href='https://x.com/privacy']))`],
        ['block_ads_and_recommendations', `${sidebarColumn} :is([data-testid='premium-signup'], [data-testid='super-upsell-UpsellCardRenderProperties'])`],
        ['block_ads_and_recommendations', `${primaryColumn} [role='article']:not([role='article'] *):not([data-slot='embedded-tweet-frame'] *):has([id$='-promoted']:not([role='article'] [role='article'] *, [data-slot='embedded-tweet-frame'] *))`],
        ...(Array.isArray(blockedPostIds) ? blockedPostIds
            .filter(id => typeof id === 'string' && /^\d+$/.test(id))
            .map(id => ['block_ads_and_recommendations', `${primaryColumn} [role='article']:is([data-href$='/status/${id}'], [data-href*='/status/${id}?']):not([role='article'] *):not([data-slot='embedded-tweet-frame'] *)`])
            : []),
    ].filter(([key]) => options[key])
    const style = document.createElement('style')
    style.id = 'x-ad-blocker-style'
    // X positions its overlay in fifths even when only two links remain.
    // Paint the selected link itself so its background shares the hit area.
    const compactBar = `${mobileBottomBar}:has(> div.${hiddenClass})`
    style.textContent = `
        .${hiddenClass}, .${sidebarClass} { display: none !important; }
        ${simpleRules.map(([, selector]) => `${selector} { display: none !important; }`).join('\n')}
        ${options.hide_top_nav ? `
        html.x-ad-hide-top-nav :is(${topNav}) { display: none !important; }
        html.x-ad-hide-home-tabs ${classicTabs},
        html.x-ad-hide-home-tabs main ${homeHeader}:has([role='tablist'], [data-pinned-timeline]):not(:has(input, [role='search'])) { display: none !important; }
        @media (min-width: 1000px) { ${legacyTopNav} { display: none !important; } }
        ` : ''}
        ${options.hide_bottom_grok || options.hide_nav_notifications || options.hide_nav_messages ? `
        ${compactBar} > span[aria-hidden='true'].absolute.inset-1 { display: none !important; }
        ${compactBar} > div > a[aria-current='page'] {
            background-color: var(--x-fg-alpha-10, color-mix(in srgb, currentColor 10%, transparent)) !important;
        }
        ` : ''}
        ${autoHideRail ? `html.x-ad-rail-collapsed ${desktopRail}:not(:focus-within) { visibility: hidden !important; }` : ''}
        ${autoHideBottomBar ? `
        .x-ad-bottom-bar-autohide { transition: transform 0.2s ease, opacity 0.2s ease !important; }
        .x-ad-bottom-bar-collapsed {
            transform: translateY(calc(100% + env(safe-area-inset-bottom))) !important;
            opacity: 0 !important;
            pointer-events: none !important;
        }
        @media (prefers-reduced-motion: reduce) { .x-ad-bottom-bar-autohide { transition: none !important; } }
        ` : ''}
        ${options.enable_custom_layout || options.center_primary_column ? `
        @media (min-width: 1000px) {
            /* Center the single track inside the space left by X's navigation rail. */
            [class~='group/app-frame'] .grid.x-ad-single-column {
                grid-template-columns: min(100%, var(--x-main-column-width, 100%)) !important;
                justify-content: ${options.center_primary_column ? 'center' : 'start'} !important;
            }
        }` : ''}
        ${options.enable_custom_layout ? `
        @media (min-width: 1000px) {
            [class~='group/app-frame'] { --stash-column-width: ${options.page_width_vw}vw; }
            html.x-ad-home-layout [class~='group/app-frame'] { --stash-column-width: ${options.home_width_vw}vw; }
            [class~='group/app-frame'] .grid[class*='--x-main-column-width'] {
                --x-main-column-width: var(--stash-column-width) !important;
            }
            /* The grid already excludes the left rail. Reserve space only for a visible right rail. */
            [class~='group/app-frame'] .grid.x-ad-with-sidebar {
                grid-template-columns: min(var(--stash-column-width), max(0px, 100% - 320px)) minmax(0, 1fr) !important;
            }
            main[class*='--x-main-column-width'] { --x-timeline-max-width: 100% !important; }
            div[data-testid='primaryColumn'] {
                width: ${options.page_width_vw}vw !important;
                max-width: 100% !important;
                min-width: 0 !important;
                flex: 0 1 ${options.page_width_vw}vw !important;
            }
            html.x-ad-home-layout div[data-testid='primaryColumn'] {
                width: ${options.home_width_vw}vw !important;
                flex-basis: ${options.home_width_vw}vw !important;
            }
        }` : ''}
    `

    const scopes = ['header', 'nav', "[data-testid='BottomBar']"]
    const scopedLinks = paths => scopes.flatMap(scope => paths.map(path => `${scope} a[href${path}]`)).join(', ')
    const notificationLinks = "a[data-testid='AppTabBar_Notifications_Link'], " + scopedLinks(["='/notifications'", "='/notifications/'"])
    const messageLinks = "a[data-testid='AppTabBar_DirectMessage_Link'], " + scopedLinks(["='/messages'", "='/messages/'", "^='/i/chat'"])
    const primaryButtons = `${primaryColumn} :is(button, [role='button'])`
    const modernHomeButtons = "main:has(header.x-page-header-surface [role='tablist']) :is(button, [role='button'])"
    const showPostsPattern = /^(?:Show|显示|顯示)\s*[\d.,]+\s*[KkMm万萬]?\s*(?:posts?|Tweets?|(?:条|個|个|篇|則|则)?\s*(?:帖子|贴子|推文|貼文))$/
    const detailPattern = /^\/[^/]+\/status\/\d+(?:\/|$)/
    const managed = new Map()
    const sidebarTargets = new Set()
    let bottomBarTargets = new Set()
    let barNodes = []
    let centered = null
    let layoutGrid = null
    let column = null
    let sidebar = null
    let destroyed = false
    let paused = false
    let frame = null
    let fullUpdate = true
    let layoutDirty = true
    let barsDirty = true
    let scrollDirty = false
    let domDirty = false
    let roots = new Set()
    let path = new URL(window.location.href).pathname
    const previousHomeClass = document.documentElement.classList.contains('x-ad-home-layout')
    const previousTopNavClass = document.documentElement.classList.contains('x-ad-hide-top-nav')
    const previousHomeTabsClass = document.documentElement.classList.contains('x-ad-hide-home-tabs')
    let scrollState = { lastY: currentScrollY(), distance: 0, direction: 0, collapsed: false }
    const listeners = []
    let observedLayout = []
    let touch = null
    let firstTap = null
    let lastTouchAt = -Infinity
    let lastBackAt = -Infinity

    function resetTaps() {
        touch = firstTap = null
    }

    // Only ordinary detail routes, never a photo/video viewer or a nested route.
    // Match the main article by its own timestamp permalink, not a quoted post's link.
    function backRegion(target) {
        const current = new URL(window.location.href).pathname.replace(/\/$/, '')
        if (destroyed || document.visibilityState === 'hidden' || !/^\/(?:[^/]+\/status|i\/web\/status)\/\d+$/.test(current)) return null
        if (!(target instanceof Element) || !target.isConnected || !target.closest(primaryColumn)) return null
        const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'
        const excluded = `a, button, ${editable}, [role='button'], [role='link'], [role='menuitem'], [role='slider'], [role='checkbox'], [role='switch'], [role='tab'], [data-slot='embedded-tweet-frame'], [class~='group/slides'], img, video, audio, iframe, canvas, [data-testid='tweetPhoto'], [data-testid='videoPlayer'], [data-testid='card.wrapper'], [data-testid='quoteTweet'], [data-stash-layout-diagnostic], [data-stash-x-video]`
        if (target.closest(excluded) || document.activeElement?.closest(editable) || window.getSelection()?.toString().trim()) return null
        const overlays = document.querySelectorAll('[role="dialog"], [role="menu"], [aria-modal="true"]')
        if (Array.from(overlays).some(element => element.getClientRects().length && window.getComputedStyle(element).visibility !== 'hidden')) return null
        const frame = target.closest("[role='article']")
        const overlay = frame?.querySelector(':scope > a.pointer-events-none[href^="/"]')
        if (overlay && target.closest('article')?.parentElement?.closest('article')) return null
        if (overlay && !frame.parentElement?.closest("article, [role='article']")) {
            const url = new URL(overlay.getAttribute('href'), window.location.href)
            return url.origin === new URL(window.location.href).origin && url.pathname.replace(/\/$/, '') === current ? frame : null
        }
        const article = target.closest("article, [role='article']")
        if (article) {
            // Desktop detail timestamps can be plain active links without a time element.
            const modernDetail = article.matches("main[class*='--x-main-column-width'] article:not([role])") &&
                !article.parentElement.closest("article, [role='article']")
            const permalink = Array.from(article.querySelectorAll('a[href]')).some(link => {
                if (link.closest("article, [role='article']") !== article || link.parentElement.closest("[role='link'], [data-testid='quoteTweet'], [data-slot='embedded-tweet-frame']")) return false
                if (!link.querySelector('time') && !(modernDetail && link.matches('span > a.x-link.active.text-secondary'))) return false
                const url = new URL(link.getAttribute('href'), window.location.href)
                return url.origin === new URL(window.location.href).origin && url.pathname.replace(/\/$/, '') === current
            })
            return permalink ? article : null
        }
        // Unrecognized timeline cells may have React click handlers without a role.
        if (target.closest("[data-testid='cellInnerDiv']")) return null
        return target.closest("[data-testid='primaryColumn']")
    }

    function gestureBack(event) {
        resetTaps()
        if (event.timeStamp - lastBackAt < 700) return
        lastBackAt = event.timeStamp
        event.preventDefault()
        event.stopPropagation()
        window.history.back()
    }

    function setClass(element, name, enabled) {
        if (element.classList.contains(name) !== enabled) element.classList.toggle(name, enabled)
    }

    function find(root, selector) {
        const matches = Array.from(root.querySelectorAll(selector))
        if (root instanceof Element && root.matches(selector)) matches.unshift(root)
        return matches
    }

    function navigationItem(element) {
        const stop = "body, main, header, nav, [role='navigation'], [data-testid='BottomBar'], [data-testid='primaryColumn'], #react-root, #layers"
        let target = element
        for (let parent = target.parentElement; parent && parent.children.length === 1 && !parent.matches(stop); parent = parent.parentElement) target = parent
        return target
    }

    function bottomBarContainer(bar) {
        if (bar.matches(mobileBottomBar)) return bar
        let target = bar
        for (;;) {
            if (window.getComputedStyle(target).position === 'fixed') return target
            const parent = target.parentElement
            if (!parent || parent.children.length !== 1 || parent.matches("body, main, header, nav, [role='navigation'], [data-testid='primaryColumn'], #react-root, #layers")) break
            target = parent
        }
        return bar
    }

    function refreshBars() {
        barNodes = Array.from(document.querySelectorAll(bottomBar))
        const targets = new Set(barNodes.map(bottomBarContainer))
        bottomBarTargets.forEach(item => {
            if (!targets.has(item)) item.classList.remove('x-ad-bottom-bar-autohide', 'x-ad-bottom-bar-collapsed')
        })
        bottomBarTargets = targets
        bottomBarTargets.forEach(item => setClass(item, 'x-ad-bottom-bar-autohide', true))
        renderBars()
    }

    function renderBars() {
        bottomBarTargets.forEach(item => setClass(item, 'x-ad-bottom-bar-collapsed', scrollState.collapsed))
    }

    function maxScrollY() {
        return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    }

    function currentScrollY() {
        const y = Math.max(0, window.scrollY || window.pageYOffset || 0)
        return Math.min(y, maxScrollY())
    }

    function notificationBadges(link) {
        const badges = []
        link.querySelectorAll('span, [aria-label]').forEach(element => {
            if (element.closest('svg') || element.querySelector('svg')) return
            const label = element.getAttribute('aria-label') || ''
            const text = element.textContent.trim()
            if (!/^\d+\+?$/.test(text) && !/unread|未读|未讀/i.test(label)) return
            if (!badges.some(badge => badge.contains(element))) badges.push(element)
        })
        return badges
    }

    function collect(root, hits) {
        function hide(element, reason) {
            if (!element) return
            if (!hits.has(element)) hits.set(element, new Set())
            hits.get(element).add(reason)
        }
        if (options.hide_home_composer && path === '/home') {
            find(root, "[data-testid='tweetTextarea_0']").forEach(composer => {
                const container = composer.closest("[data-testid='cellInnerDiv'], [data-testid='tweetComposer']")
                    || (composer.parentElement?.previousElementSibling?.matches("[role='progressbar']") ? composer.parentElement : null)
                hide(container, 'composer')
            })
        }
        if (options.hide_bottom_grok && window.innerWidth < 1000) {
            find(root, `:is(${bottomBar}) a[href='/i/grok']`).forEach(link => {
                if (!link.closest('header, article')) hide(link.closest(mobileBottomBar) ? navigationItem(link) : link, 'bottom-grok')
            })
        }
        if (options.hide_bottom_bar) find(root, bottomBar).forEach(bar => hide(bar.matches(mobileBottomBar) ? bar : navigationItem(bar), 'bottom-bar'))
        if (options.hide_nav_notifications || options.hide_notification_badge) {
            find(root, notificationLinks).forEach(link => {
                if (link.closest('article')) return
                if (options.hide_nav_notifications) hide(navigationItem(link), 'notifications')
                if (options.hide_notification_badge) notificationBadges(link).forEach(badge => hide(badge, 'notification-badge'))
            })
        }
        if (options.hide_nav_messages) find(root, messageLinks).forEach(link => {
            if (!link.closest('article')) hide(navigationItem(link), 'messages')
        })
        if (options.block_ads_and_recommendations) {
            find(root, `${sidebarColumn} a[href^='/i/premium_sign_up']`).forEach(link => {
                const card = link.closest('aside, section')
                hide(card && !card.matches(sidebarColumn) ? card : link, 'premium')
            })
            find(root, `${sidebarColumn} aside`).forEach(card => {
                if (card.querySelector("[data-testid='UserCell']")) hide(card, 'recommendation')
            })
        }
        if (options.hide_sidebar_trends) find(root, `${sidebarColumn} [data-testid='trend']`).forEach(trend => hide(trend.closest('section') || trend, 'trends'))
        if (options.hide_reply_permissions && detailPattern.test(path)) {
            find(root, `${primaryColumn} [aria-live='polite']`).forEach(region => {
                if (!region.closest("article, [role='article']") && ['Who can reply', '谁可以回复', '誰可以回覆'].includes(region.textContent.trim())) hide(region, 'reply-permissions')
            })
        }
        if (options.hide_translate_button) {
            find(root, ":is([role='article'], main[class*='--x-main-column-width']) article :is(button, [role='button'])").forEach(button => {
                if (!button.closest("[data-testid='tweetText'], .whitespace-pre-wrap") && ['Translate post', '翻译帖子', '翻譯貼文'].includes(button.textContent.trim())) hide(button, 'translate')
            })
        }
        if (options.hide_show_posts_prompt || options.hide_probable_spam_prompt) {
            const includeModernHome = options.hide_show_posts_prompt && path === '/home'
            const buttons = includeModernHome ? primaryButtons + ', ' + modernHomeButtons : primaryButtons
            find(root, buttons).forEach(button => {
                if (button.closest('article, [role="article"]')) return
                const text = button.textContent.replace(/\s+/g, ' ').trim()
                if (options.hide_show_posts_prompt && showPostsPattern.test(text)) {
                    const cell = button.closest("[data-testid='cellInnerDiv']")
                    // A reused cell may contain both a prompt and a tweet: never hide the tweet.
                    hide(cell && !cell.querySelector('article') ? cell : button, 'show-posts')
                }
                if (options.hide_probable_spam_prompt && ['Show probable spam', '显示可能的垃圾回复', '顯示可能的垃圾回覆'].includes(text) && button.matches(primaryButtons)) hide(button, 'spam')
            })
        }
        if (options.hide_automated_content) {
            // Text in tweetText or an unstructured article is not metadata. Prefer
            // explicit automation labels, with author metadata as a narrow fallback.
            find(root, `${primaryColumn} :is([data-testid='automationLabel'], [data-testid='automatedLabel'], [data-testid='User-Name'] span)`).forEach(label => {
                if (label.closest("[data-testid='tweetText']") || label.textContent.trim() !== 'Automated') return
                const article = label.closest('article')
                if (article && !article.parentElement?.closest('article')) hide(article.closest("[data-testid='cellInnerDiv']") || article, 'automated')
            })
        }
    }

    // Observe the whole strip: slides clipped horizontally never intersect until swiped.
    // Start one screen early, queue the leading slides of every strip first and
    // limit parallel downloads so the slides about to be seen keep the bandwidth.
    const stripSelector = '[class~="group/slides"], [data-testid="ScrollSnap-List"]'
    const photoSelector = ':is(a[href*="/photo/"], [data-testid="tweetPhoto"]) img[src^="https://pbs.twimg.com/media/"]'
    const preloadLead = 3
    const preloadConcurrency = 3
    const preloadTimeout = 8000
    const pendingStrips = new Set()
    const eagerPhotos = new Set()
    const queuedPhotos = new Set()
    const leadQueue = []
    const tailQueue = []
    // Photo → finish callback. Each entry holds one download slot.
    const loadingPhotos = new Map()
    const stripObserver = preloadPhotos ? new IntersectionObserver(entries => {
        if (paused || destroyed || document.visibilityState === 'hidden') return
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting || !pendingStrips.delete(target)) continue
            stripObserver.unobserve(target)
            if (!target.isConnected || !target.matches(stripSelector) || !target.closest('article, [role="article"]')) continue
            const photos = target.querySelectorAll(photoSelector)
            if (photos.length < 2) continue
            photos.forEach((photo, index) => {
                if (photo.loading !== 'lazy' || queuedPhotos.has(photo) || loadingPhotos.has(photo)) return
                const queue = index < preloadLead ? leadQueue : tailQueue
                queue.push(photo)
                queuedPhotos.add(photo)
            })
        }
        pumpPhotos()
    }, { rootMargin: '100% 0px' }) : null

    function pumpPhotos() {
        while (!paused && !destroyed && loadingPhotos.size < preloadConcurrency) {
            const photo = leadQueue.shift() || tailQueue.shift()
            if (!photo) return
            queuedPhotos.delete(photo)
            if (!photo.isConnected || photo.loading !== 'lazy') continue
            // Keep X's srcset, sizes and browser request priorities intact.
            photo.loading = 'eager'
            eagerPhotos.add(photo)
            let timer = null
            const finish = () => {
                if (loadingPhotos.get(photo) !== finish) return
                clearTimeout(timer)
                loadingPhotos.delete(photo)
                pumpPhotos()
            }
            loadingPhotos.set(photo, finish)
            timer = setTimeout(finish, preloadTimeout)
            // decode() settles after the download and decoding, so a swipe can paint
            // the slide at once. Failures and replaced sources only free the slot.
            if (typeof photo.decode === 'function') {
                photo.decode().then(finish, finish)
            } else {
                photo.addEventListener('load', finish, { once: true })
                photo.addEventListener('error', finish, { once: true })
            }
        }
    }

    function clearPhotoQueue() {
        leadQueue.length = tailQueue.length = 0
        queuedPhotos.clear()
    }

    function watchStrips(roots) {
        for (const strip of pendingStrips) {
            if (strip.isConnected) continue
            stripObserver.unobserve(strip)
            pendingStrips.delete(strip)
        }
        for (const photo of eagerPhotos) {
            if (!photo.isConnected || photo.loading !== 'eager') eagerPhotos.delete(photo)
        }
        for (const [photo, finish] of Array.from(loadingPhotos)) {
            if (!photo.isConnected) finish()
        }
        for (const root of roots) {
            const strips = find(root, stripSelector)
            const parent = root.parentElement?.closest(stripSelector)
            if (parent) strips.push(parent)
            for (const strip of strips) {
                if (pendingStrips.has(strip) || !strip.closest('article, [role="article"]')) continue
                const waiting = Array.from(strip.querySelectorAll(photoSelector + '[loading="lazy"]'))
                if (!waiting.some(photo => !queuedPhotos.has(photo))) continue
                pendingStrips.add(strip)
                stripObserver.observe(strip)
            }
        }
    }

    function reconcile(changedRoots) {
        if (stripObserver) watchStrips(changedRoots)
        // A nested nav/cell update also invalidates its managed ancestors. Scan
        // those containers before replacing their reasons; scanning only the
        // descendant cannot rediscover a hidden card/container itself.
        const boundaries = new Set(changedRoots.map(root => {
            let boundary = root
            for (let parent = root.parentElement; parent; parent = parent.parentElement) {
                if (managed.has(parent)) boundary = parent
            }
            return boundary
        }))
        const expanded = Array.from(boundaries)
        changedRoots = expanded.filter(root => !expanded.some(other => other !== root && other.contains(root)))
        const hits = new Map()
        changedRoots.forEach(root => collect(root, hits))
        managed.forEach((reasons, element) => {
            if (!element.isConnected || changedRoots.some(root => root === document || root.contains(element) || element.contains(root))) {
                managed.delete(element)
                if (!hits.has(element)) setClass(element, hiddenClass, false)
            }
        })
        hits.forEach((reasons, element) => {
            managed.set(element, reasons)
            setClass(element, hiddenClass, true)
        })
    }

    function hasVisibleContent(element, ignoreOwnDisplay = false) {
        if (!ignoreOwnDisplay && managed.has(element)) return false
        const computed = window.getComputedStyle(element)
        if ((!ignoreOwnDisplay && computed.display === 'none') || computed.visibility === 'hidden') return false
        const text = Array.from(element.childNodes).some(node => node.nodeType === 3 && node.textContent.trim())
        if (text || element.matches('input, button, img, svg, video, canvas, iframe')) return true
        return Array.from(element.children).some(child => hasVisibleContent(child))
    }

    function restoreCenter() {
        if (!centered) return
        if (centered.element.style.getPropertyValue('transform') === centered.applied) {
            if (centered.original) centered.element.style.setProperty('transform', centered.original, centered.priority)
            else centered.element.style.removeProperty('transform')
        }
        centered = null
    }

    function setLayoutGrid(grid, showSidebar) {
        if (layoutGrid && layoutGrid !== grid) layoutGrid.classList.remove('x-ad-with-sidebar', 'x-ad-single-column')
        layoutGrid = grid
        if (!grid) return
        setClass(grid, 'x-ad-with-sidebar', !!showSidebar && options.enable_custom_layout)
        setClass(grid, 'x-ad-single-column', !showSidebar)
    }

    function updateLayout() {
        if (options.hide_top_nav) {
            document.querySelectorAll("header[role='banner']").forEach(header => {
                const hasNavigation = header.querySelector("nav, a, button, input, [data-testid='TopNavBar']") !== null
                const collapse = window.innerWidth < 1000 && !path.startsWith('/explore') && !hasNavigation && !hasVisibleContent(header, true)
                const reasons = new Set(managed.get(header) || [])
                reasons.delete('banner')
                if (collapse) reasons.add('banner')
                if (reasons.size) managed.set(header, reasons)
                else managed.delete(header)
                setClass(header, hiddenClass, reasons.size > 0)
            })
        }
        column = document.querySelector(primaryColumn)
        sidebar = document.querySelector(sidebarColumn)
        sidebarTargets.forEach(old => { if (old !== sidebar) { setClass(old, sidebarClass, false); sidebarTargets.delete(old) } })
        // WebKit can report display:none for descendants of our collapsed sidebar.
        // Remove only our hiding class before measuring the site's own content.
        if (sidebar) setClass(sidebar, sidebarClass, false)
        const empty = sidebar && (options.block_ads_and_recommendations || options.hide_sidebar_trends) && !hasVisibleContent(sidebar, true)
        if (sidebar) {
            setClass(sidebar, sidebarClass, !!empty)
            sidebarTargets.add(sidebar)
        }
        const showSidebar = sidebar && !empty && window.getComputedStyle(sidebar).display !== 'none'
        const grid = (options.enable_custom_layout || options.center_primary_column) &&
            column?.matches("main[class*='--x-main-column-width']") && column.nextElementSibling === sidebar &&
            column.parentElement.matches("[class~='group/app-frame'] .grid[class*='--x-main-column-width']") ? column.parentElement : null
        setLayoutGrid(grid, showSidebar)
        if (centered && (centered.element !== column || column.style.getPropertyValue('transform') !== centered.applied)) restoreCenter()
        if (!column || grid || !options.center_primary_column || window.innerWidth < 1000 || showSidebar) restoreCenter()
        else {
            if (!centered) centered = { element: column, original: column.style.getPropertyValue('transform'), priority: column.style.getPropertyPriority('transform'), offset: 0, applied: null }
            // Account for our previous translation instead of clearing it and forcing two layouts.
            const rect = column.getBoundingClientRect()
            const offset = (window.innerWidth - rect.width) / 2 - rect.left + centered.offset
            const applied = `translateX(${offset}px)${centered.original ? ` ${centered.original}` : ''}`
            if (centered.applied === null || centered.offset !== offset) {
                column.style.setProperty('transform', applied, 'important')
                centered.offset = offset
                // CSSOM may round fractional translations. Compare against its serialized value.
                centered.applied = column.style.getPropertyValue('transform')
            }
        }
        if (resizeObserver) {
            const elements = [column, column?.parentElement, sidebar].filter(Boolean)
            if (elements.length !== observedLayout.length || elements.some((element, index) => element !== observedLayout[index])) {
                resizeObserver.disconnect()
                observedLayout = elements
                elements.forEach(element => resizeObserver.observe(element))
            }
        }
    }

    function addRoot(element) {
        if (!element?.isConnected) return
        const boundary = element.closest(`[data-testid='cellInnerDiv'], ${sidebarColumn}, header, nav, [data-testid='BottomBar'], [data-testid='primaryColumn'], [role='article']`) || element.closest("button, [role='button']") || element
        for (const existing of roots) if (existing.contains(boundary)) return
        for (const existing of roots) if (boundary.contains(existing)) roots.delete(existing)
        roots.add(boundary)
    }

    const layoutElements = `header, ${primaryColumn}, ${sidebarColumn}`

    function mutations(records) {
        let changed = false
        for (const record of records) {
            const target = record.target.nodeType === 1 ? record.target : record.target.parentElement
            if (!target || target.closest('script, style, [data-stash-layout-diagnostic]')) continue
            const nodes = record.type === 'childList' ? [...record.addedNodes, ...record.removedNodes] : []
            if (nodes.length && nodes.every(node => node.nodeType === 1 && node.matches('script, style, [data-stash-layout-diagnostic]'))) continue
            changed = domDirty = true
            if (barNodes.some(bar => target.contains(bar) || bar.contains(target)) || target.closest(bottomBar) || record.attributeName === 'class' && target.querySelector(bottomBar)) barsDirty = true
            if (record.type === 'childList') {
                for (const node of nodes) {
                    if (node.nodeType === 1 && (node.matches(bottomBar) || node.querySelector(bottomBar))) barsDirty = true
                }
            }
            if (target === document.body || target === document.documentElement) {
                const added = Array.from(record.addedNodes || []).filter(node => node.nodeType === 1 && !node.matches('script, style, [data-stash-layout-diagnostic]'))
                added.forEach(addRoot)
                if (record.type === 'attributes') layoutDirty = true
            } else addRoot(target)
            if (nodes.some(node => node.nodeType === 1 && (node.matches(layoutElements) || node.querySelector(layoutElements)))) layoutDirty = true
            // Timeline text updates do not change horizontal layout. Header/sidebar,
            // structural changes and external styles can change available column space.
            if (target.closest(`header, ${sidebarColumn}`) || target === column || target === column?.parentElement || record.type === 'attributes' && ['style', 'class'].includes(record.attributeName) || !column?.isConnected) layoutDirty = true
        }
        if (changed) schedule()
    }

    const observer = needsUpdates ? new MutationObserver(mutations) : null
    const observedWidths = new WeakMap()
    const resizeObserver = needsUpdates && (options.center_primary_column || options.hide_top_nav) ? new ResizeObserver(entries => {
        let widthChanged = false
        entries.forEach(entry => {
            if (observedWidths.get(entry.target) !== entry.contentRect.width) widthChanged = true
            observedWidths.set(entry.target, entry.contentRect.width)
        })
        if (widthChanged) { layoutDirty = true; schedule() }
    }) : null
    function observe() {
        observer?.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'href', 'aria-label', 'role', 'data-testid', ...(preloadPhotos ? ['src', 'loading'] : [])] })
    }

    function schedule() {
        if (destroyed || paused || document.visibilityState === 'hidden' || frame !== null || !needsUpdates) return
        frame = window.requestAnimationFrame(flush)
    }

    function flush() {
        frame = null
        if (destroyed || paused || document.visibilityState === 'hidden') return
        mutationsPending()
        observer?.disconnect()
        try {
            const nextPath = new URL(window.location.href).pathname
            if (nextPath !== path) {
                path = nextPath
                syncRoutePolicy()
                fullUpdate = layoutDirty = barsDirty = true
                scrollState = { lastY: currentScrollY(), distance: 0, direction: 0, collapsed: false }
            }
            if (fullUpdate || domDirty || roots.size) reconcile(fullUpdate ? [document] : Array.from(roots))
            if (fullUpdate || layoutDirty) updateLayout()
            if (autoHideBottomBar && (fullUpdate || barsDirty)) refreshBars()
            if (autoHideNavigation && scrollDirty) {
                const max = maxScrollY()
                // Shrinking content can clamp the window's position without a user
                // gesture. Do not interpret that clamp as an upward scroll.
                const previous = scrollState.lastY > max ? { ...scrollState, lastY: max, distance: 0 } : scrollState
                const next = nextScrollState(previous, currentScrollY())
                const changed = next.collapsed !== scrollState.collapsed
                scrollState = next
                if (changed && autoHideBottomBar) renderBars()
            }
            if (autoHideRail) setClass(document.documentElement, 'x-ad-rail-collapsed', scrollState.collapsed)
            fullUpdate = layoutDirty = barsDirty = scrollDirty = domDirty = false
            roots.clear()
        } finally { observe() }
    }

    function mutationsPending() {
        const records = observer?.takeRecords()
        if (records?.length) mutations(records)
        // mutations() may schedule another frame. This flush already includes its work.
        if (frame !== null) window.cancelAnimationFrame(frame)
        frame = null
    }

    function listen(target, type, callback, settings) {
        target.addEventListener(type, callback, settings)
        listeners.push(() => target.removeEventListener(type, callback, settings))
    }

    function syncRoutePolicy() {
        const route = new URL(window.location.href).pathname
        const home = route === '/' || route === '/home' || route === '/home/'
        if (options.enable_custom_layout || options.hide_home_composer) setClass(document.documentElement, 'x-ad-home-layout', home)
        if (!options.hide_top_nav) return
        setClass(document.documentElement, 'x-ad-hide-top-nav', !route.startsWith('/explore'))
        setClass(document.documentElement, 'x-ad-hide-home-tabs', home)
    }

    function refresh() {
        if (destroyed) return
        syncRoutePolicy()
        fullUpdate = layoutDirty = barsDirty = true
        schedule()
    }

    function pause() {
        paused = true
        stripObserver?.disconnect()
        pendingStrips.clear()
        // Started downloads keep their slots until they settle. Visible strips are
        // queued again after resume.
        clearPhotoQueue()
        if (frame !== null) window.cancelAnimationFrame(frame)
        frame = null
        observer?.disconnect()
        resizeObserver?.disconnect()
        observedLayout = []
    }

    function resume() {
        if (destroyed || document.visibilityState === 'hidden') return
        paused = false
        if (frame !== null) window.cancelAnimationFrame(frame)
        frame = null
        syncRoutePolicy()
        scrollState = { lastY: currentScrollY(), distance: 0, direction: 0, collapsed: false }
        fullUpdate = layoutDirty = barsDirty = true
        // Foreground rAF delivery can lag behind lifecycle events. Reconcile and
        // reconnect observers now; don't wait for scrolling to wake the page.
        flush()
    }

    function destroy() {
        if (destroyed) return
        destroyed = true
        stripObserver?.disconnect()
        pendingStrips.clear()
        clearPhotoQueue()
        for (const finish of Array.from(loadingPhotos.values())) finish()
        for (const photo of eagerPhotos) {
            if (photo.loading === 'eager') photo.loading = 'lazy'
        }
        eagerPhotos.clear()
        resetTaps()
        if (frame !== null) window.cancelAnimationFrame(frame)
        observer?.disconnect()
        resizeObserver?.disconnect()
        listeners.forEach(remove => remove())
        managed.forEach((_, element) => setClass(element, hiddenClass, false))
        sidebarTargets.forEach(element => setClass(element, sidebarClass, false))
        bottomBarTargets.forEach(element => element.classList.remove('x-ad-bottom-bar-autohide', 'x-ad-bottom-bar-collapsed'))
        restoreCenter()
        setLayoutGrid(null)
        if (autoHideRail) setClass(document.documentElement, 'x-ad-rail-collapsed', false)
        setClass(document.documentElement, 'x-ad-home-layout', previousHomeClass)
        if (options.hide_top_nav) {
            setClass(document.documentElement, 'x-ad-hide-top-nav', previousTopNavClass)
            setClass(document.documentElement, 'x-ad-hide-home-tabs', previousHomeTabsClass)
        }
        style.remove()
        managed.clear()
        sidebarTargets.clear()
        bottomBarTargets.clear()
        roots.clear()
        if (window.__stashXBlocker?.destroy === destroy) delete window.__stashXBlocker
    }

    window.__stashXBlocker = { refresh, destroy }
    if (options.enable_escape_back) listen(document, 'keydown', event => {
        if (event.key !== 'Escape' || event.isComposing || event.repeat || !detailPattern.test(new URL(window.location.href).pathname)) return
        if (window.__stashXVideos?.isOpen()) return
        if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
        event.preventDefault()
        event.stopPropagation()
        window.history.back()
    }, true)
    if (options.enable_double_tap_back) {
        listen(document, 'touchstart', event => {
            lastTouchAt = event.timeStamp
            const region = !event.defaultPrevented && event.touches.length === 1 && backRegion(event.target)
            if (!region) { resetTaps(); return }
            const point = event.touches[0]
            touch = { id: point.identifier, x: point.clientX, y: point.clientY, at: event.timeStamp, href: window.location.href, region }
        }, { capture: true, passive: true })
        listen(document, 'touchmove', event => {
            if (!touch) return
            const point = Array.from(event.touches).find(item => item.identifier === touch.id)
            if (event.touches.length !== 1 || !point || Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 10) resetTaps()
        }, { capture: true, passive: true })
        listen(document, 'touchend', event => {
            lastTouchAt = event.timeStamp
            const started = touch
            touch = null
            const point = started && Array.from(event.changedTouches).find(item => item.identifier === started.id)
            if (!started || !point || event.defaultPrevented || event.touches.length || event.timeStamp - started.at > 250 ||
                Math.hypot(point.clientX - started.x, point.clientY - started.y) > 10 || started.href !== window.location.href ||
                backRegion(event.target) !== started.region) { resetTaps(); return }
            const previous = firstTap
            firstTap = { ...started, x: point.clientX, y: point.clientY, at: event.timeStamp }
            if (previous && previous.href === started.href && previous.region === started.region &&
                started.at - previous.at <= 300 && Math.hypot(point.clientX - previous.x, point.clientY - previous.y) <= 24) gestureBack(event)
        }, { capture: true, passive: false })
        listen(document, 'touchcancel', resetTaps, { capture: true, passive: true })
        listen(document, 'scroll', resetTaps, { capture: true, passive: true })
        listen(document, 'dblclick', event => {
            if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
                event.timeStamp - lastTouchAt < 800 || !backRegion(event.target)) return
            gestureBack(event)
        }, true)
        listen(window, 'pagehide', resetTaps)
        listen(window, 'pageshow', resetTaps)
        listen(document, 'visibilitychange', resetTaps)
    }
    if (needsUpdates) {
        syncRoutePolicy()
        document.head.appendChild(style)
        flush()
        listen(window, 'resize', refresh)
        listen(window.visualViewport || window, 'resize', () => { layoutDirty = barsDirty = true; schedule() })
        if (autoHideNavigation) listen(window, 'scroll', () => { scrollDirty = true; schedule() }, { passive: true })
        listen(window, 'pageshow', resume)
        listen(window, 'focus', resume)
        listen(window, 'pagehide', pause)
        listen(document, 'visibilitychange', () => {
            if (document.visibilityState === 'hidden') pause()
            else resume()
        })
    }
    if (needsUpdates || options.enable_double_tap_back) {
        listeners.push(subscribeXRoute(pathChanged => {
            resetTaps()
            if (needsUpdates && pathChanged) refresh()
        }))
    }
}

// Media metadata from HTML, API responses and visible photos shares a single
// write path. An active panel or download must survive a long timeline.
function createXMediaStore(imagesEnabled, protectedPost, onChange) {
    const posts = new Map()
    const imagePosts = new Map()
    const scripts = new WeakMap()
    const limit = 200

    function remember(cache, record) {
        const { post, id } = record
        if (JSON.stringify(cache.get(post)?.get(id)) === JSON.stringify(record)) return false
        if (!cache.has(post)) {
            if (cache.size >= limit) {
                for (const oldest of cache.keys()) {
                    if (protectedPost(oldest)) continue
                    cache.delete(oldest)
                    break
                }
                if (cache.size >= limit) return false
            }
            cache.set(post, new Map())
        }
        cache.get(post).set(id, record)
        return true
    }

    function postId(url) {
        if (typeof url !== 'string') return null
        try {
            const parsed = new URL(url, location.href)
            return /^(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com$/.test(parsed.hostname) || parsed.origin === location.origin
                ? parsed.pathname.match(/\/(?:[^/]+\/status|i\/web\/status)\/(\d+)(?:\/|$)/)?.[1] || null : null
        } catch (_) { return null }
    }

    function mediaURL(url) {
        try {
            const parsed = new URL(url)
            return parsed.protocol === 'https:' && parsed.hostname === 'video.twimg.com' ? parsed.href : null
        } catch (_) { return null }
    }

    function imageURL(url, size = 'orig') {
        try {
            const parsed = new URL(url)
            const match = parsed.pathname.match(/^\/media\/([\w-]+)(?:\.(jpe?g|png|webp|gif))?$/i)
            const format = (match?.[2] || parsed.searchParams.get('format') || '').toLowerCase().replace('jpeg', 'jpg')
            if (parsed.protocol !== 'https:' || parsed.hostname !== 'pbs.twimg.com' || !match || !['jpg', 'png', 'webp', 'gif'].includes(format)) return null
            return `https://pbs.twimg.com/media/${match[1]}?format=${format}&name=${size}`
        } catch (_) { return null }
    }

    function rememberImage(owner, value, position, source) {
        const url = imageURL(value.media_url_https)
        if (!url) return false
        const key = new URL(url).pathname
        const previous = imagePosts.get(owner)?.get(key)
        if (previous && source === '页面图片' && previous.source !== source) return false
        const index = Number(value.expanded_url?.match(/\/photo\/(\d+)/)?.[1]) || position + 1
        const record = { id: key, post: owner, url, preview: imageURL(url, 'small'), index, width: value.original_info?.width || 0, height: value.original_info?.height || 0, source }
        return remember(imagePosts, record)
    }

    function rememberVideo(owner, value, source) {
        const variants = value.video_info.variants.map(variant => ({
            url: mediaURL(variant.url), type: variant.content_type, bitrate: Number(variant.bitrate) || 0,
        })).filter(variant => variant.url && ['video/mp4', 'application/x-mpegURL'].includes(variant.type))
        const mp4 = variants.filter(variant => variant.type === 'video/mp4').sort((a, b) => b.bitrate - a.bitrate)
        const variantId = variants.map(variant => new URL(variant.url).pathname.match(/^\/(?:amplify_video|ext_tw_video)\/(\d+)\//)?.[1]).find(Boolean)
        const key = String(value.id_str || value.media_key || variantId || value.media_url_https || mp4[0]?.url || '')
        if (!variants.length || !key) return false
        const previous = posts.get(owner)?.get(key)
        const sourcePostId = postId(value.expanded_url) || (typeof value.source_status_id_str === 'string' && /^\d+$/.test(value.source_status_id_str) ? value.source_status_id_str : previous?.sourcePostId || null)
        const record = { id: key, post: owner, sourcePostId, poster: value.media_url_https || previous?.poster || '', duration: value.video_info.duration_millis || 0, allowDownload: value.allow_download_status?.allow_download ?? value.additional_media_info?.downloadable ?? null, mp4, hls: variants.find(variant => variant.type === 'application/x-mpegURL')?.url || null, source }
        return remember(posts, record)
    }

    function ingest(data, source) {
        const stack = [[data, null]]
        const seen = new WeakSet()
        const changed = new Set()
        let budget = 50000
        while (stack.length && budget-- > 0) {
            const [value, inherited, position = 0] = stack.pop()
            if (!value || typeof value !== 'object' || seen.has(value)) continue
            seen.add(value)
            if (Array.isArray(value)) {
                for (let index = value.length - 1; index >= 0; index--) stack.push([value[index], inherited, index])
                continue
            }
            const tweet = value.__typename === 'Tweet' || value.media_entities2 || value.extended_entities || value.mediaDetails || value.legacy
            const candidate = value.rest_id || value.id_str || value.legacy?.id_str
            const id = tweet && typeof candidate === 'string' && /^\d+$/.test(candidate) ? candidate : inherited
            const bindings = value.binding_values
            const card = Array.isArray(bindings) ? bindings.find(binding => binding?.key === 'unified_card')?.value : bindings?.unified_card
            if (id && typeof card?.string_value === 'string' && card.string_value.length <= 1024 * 1024) {
                try {
                    const decoded = JSON.parse(card.string_value)
                    // Only ingest media; card destinations are external website links.
                    if (decoded?.media_entities && typeof decoded.media_entities === 'object') stack.push([decoded.media_entities, id])
                } catch (_) { /* Malformed cards must not prevent other tweet media from loading. */ }
            }
            // Embedded media keeps its original permalink; the enclosing tweet owns this display.
            const owner = id || postId(value.expanded_url) || (typeof value.source_status_id_str === 'string' ? value.source_status_id_str : null)
            if (imagesEnabled && owner && value.type === 'photo' && rememberImage(owner, value, position, source)) changed.add(owner)
            if (owner && Array.isArray(value.video_info?.variants) && ['video', 'animated_gif'].includes(value.type) && rememberVideo(owner, value, source)) changed.add(owner)
            for (const child of Object.values(value)) if (child && typeof child === 'object') stack.push([child, id])
        }
        if (changed.size) onChange(changed)
    }

    function readScript(script) {
        if (script.matches('[data-stash-x-video], [data-stash-x-layout], [data-layout-config]')) return
        const text = script.textContent || ''
        if ((!text.includes('video_info') && !(imagesEnabled && text.includes('media_url_https'))) || scripts.get(script) === text || text.length > 4 * 1024 * 1024) return
        scripts.set(script, text)
        try { ingest(JSON.parse(text), '页面数据'); return } catch (_) { /* Serialized hydration may wrap JSON in JavaScript. */ }
        const first = text.indexOf('{'), last = text.lastIndexOf('}')
        try { ingest(JSON.parse(text.slice(first, last + 1)), '页面数据'); return } catch (_) { /* Read string literals without executing page code. */ }
        for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"/g)) {
            if (!match[0].includes('video_info') && !(imagesEnabled && match[0].includes('media_url_https'))) continue
            try {
                const decoded = JSON.parse(match[0])
                if (typeof decoded === 'string' && decoded.trim().startsWith('{')) ingest(JSON.parse(decoded), '页面数据')
            } catch (_) { /* An unrelated string is not a JSON payload. */ }
        }
    }

    return { posts, imagePosts, postId, imageURL, rememberImage, ingest, readScript }
}

// Observe only X API responses. Leave subsequent site wrappers in place.
function observeXMediaResponses(ingest) {
    const originalFetch = window.fetch
    const originalOpen = XMLHttpRequest.prototype.open
    const originalSend = XMLHttpRequest.prototype.send
    const xhrURLs = new WeakMap()
    const pending = new Set()
    let destroyed = false

    function apiRequest(url) {
        try {
            const parsed = new URL(url, location.href)
            if (parsed.origin === 'https://api.x.com') return parsed.pathname.startsWith('/graphql/')
            return parsed.origin === location.origin && /^\/i\/api\/(?:graphql|2)\//.test(parsed.pathname)
        } catch (_) { return false }
    }

    const wrappedFetch = function (...args) {
        const result = originalFetch.apply(this, args)
        const url = typeof args[0] === 'string' || args[0] instanceof URL ? String(args[0]) : args[0]?.url
        if (!destroyed && apiRequest(url)) result.then(response => {
            if (destroyed || !response.ok) return
            response.clone().json().then(data => { if (!destroyed) ingest(data, '接口响应') }).catch(() => {})
        }).catch(() => {})
        return result
    }
    const wrappedOpen = function (method, url, ...args) {
        const result = originalOpen.call(this, method, url, ...args)
        xhrURLs.set(this, url)
        return result
    }
    const wrappedSend = function (...args) {
        if (destroyed || !apiRequest(xhrURLs.get(this))) return originalSend.apply(this, args)
        const loaded = () => {
            pending.delete(remove)
            if (destroyed || this.status < 200 || this.status >= 300) return
            try { ingest(this.responseType === 'json' ? this.response : JSON.parse(this.responseText), '接口响应') } catch (_) { /* Non-JSON or aborted response. */ }
        }
        const remove = () => this.removeEventListener('loadend', loaded)
        this.addEventListener('loadend', loaded, { once: true })
        pending.add(remove)
        try { return originalSend.apply(this, args) } catch (error) { remove(); pending.delete(remove); throw error }
    }
    window.fetch = wrappedFetch
    XMLHttpRequest.prototype.open = wrappedOpen
    XMLHttpRequest.prototype.send = wrappedSend

    return () => {
        destroyed = true
        pending.forEach(remove => remove())
        pending.clear()
        if (window.fetch === wrappedFetch) window.fetch = originalFetch
        if (XMLHttpRequest.prototype.open === wrappedOpen) XMLHttpRequest.prototype.open = originalOpen
        if (XMLHttpRequest.prototype.send === wrappedSend) XMLHttpRequest.prototype.send = originalSend
    }
}

// Resolve the displaying post separately from the original media permalink.
function createXMediaContext(posts, postId) {
    const playerSelector = 'video, [data-testid="videoPlayer"], [data-testid="previewInterstitial"]'
    const quoteSelector = '[data-testid="quoteTweet"], [data-slot="embedded-tweet-frame"]'
    // iPhone X can render only a poster and play button until playback starts.
    // Require the play control so unrelated interstitials are not treated as video.
    function players(scope) {
        return Array.from(scope.querySelectorAll(playerSelector)).filter(player =>
            !player.matches('[data-testid="previewInterstitial"]') || player.querySelector('[data-testid="playButton"]'))
    }

    function mediaPermalink(url) {
        try { return /\/(?:video|photo)\/\d+(?:\/|$)/.test(new URL(url, location.href).pathname) } catch (_) { return false }
    }

    function posterKey(url) {
        try {
            const parsed = new URL(url)
            return parsed.hostname === 'pbs.twimg.com' && /^\/(?:amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)\//.test(parsed.pathname) ? parsed.pathname.replace(/\.(?:jpe?g|png|webp)$/i, '') : null
        } catch (_) { return null }
    }

    function identifyContext(scope) {
        if (scope.matches('article[role="none"]')) {
            const overlay = scope.parentElement?.querySelector(':scope[role="article"] > a.pointer-events-none[href]')
            const id = postId(overlay?.href)
            if (id) return { id, method: 'permalink' }
        }
        // Quote frames keep their display permalink here even when a nested
        // article also links to the original source of a reused video.
        for (const attribute of ['data-href', 'href']) {
            const url = scope.getAttribute(attribute)
            const id = postId(url)
            if (id) return { id, method: mediaPermalink(url) ? 'media-permalink' : attribute }
        }
        const links = Array.from(scope.querySelectorAll('a[href]')).filter(link => {
            const quote = link.parentElement.closest(`${quoteSelector}, [role="link"]`)
            return (!quote || quote === scope || !scope.contains(quote)) && (scope.tagName !== 'ARTICLE' || link.closest('article') === scope)
        })
        const permalinks = links.filter(link => !mediaPermalink(link.href))
        for (const link of permalinks.filter(link => link.querySelector('time'))) {
            const id = postId(link.href)
            if (id) return { id, method: 'timestamp' }
        }
        // A media permalink can name a third-party source. It must not take
        // precedence over the quote's own ordinary (span-based) timestamp link.
        const candidates = new Set(permalinks.map(link => postId(link.href)).filter(Boolean))
        if (candidates.size === 1) return { id: candidates.values().next().value, method: 'permalink' }
        if (candidates.size > 1) {
            // New SSR can give both the display post and its media source
            // ordinary links. Require a matching poster AND a reuse relation
            // to another candidate. A cached source with the same poster alone
            // cannot establish which post is displaying it.
            const posters = new Set()
            for (const player of players(scope)) {
                const quote = player.closest(quoteSelector)
                if ((quote && quote !== scope && scope.contains(quote)) || (scope.tagName === 'ARTICLE' && player.closest('article') !== scope)) continue
                const nodes = player.tagName === 'VIDEO' ? [player] : player.querySelectorAll('video[poster], img')
                for (const node of nodes) {
                    const key = posterKey(node.getAttribute('poster') || node.currentSrc || node.src)
                    if (key) posters.add(key)
                }
            }
            const matches = Array.from(candidates).filter(id => Array.from(posts.get(id)?.values() || []).some(record =>
                posters.has(posterKey(record.poster)) && record.sourcePostId !== id && candidates.has(record.sourcePostId)))
            return matches.length === 1 ? { id: matches[0], method: 'media-match' } : null
        }
        const media = new Set(links.map(link => postId(link.href)).filter(Boolean))
        return media.size === 1 ? { id: media.values().next().value, method: 'media-permalink' } : null
    }

    function identify(scope) { return identifyContext(scope)?.id || null }

    function resolveMediaContext(node) {
        const quote = node.closest(quoteSelector)
        if (quote) {
            const identity = identifyContext(quote)
            // An unidentified quote is not the outer article's own media.
            return identity && identity.method !== 'media-permalink' ? { scope: quote, ...identity } : null
        }
        // New timeline cards can expose the post container as a generic
        // element with role=article instead of using an <article> element.
        // Keep both forms in the media ownership walk so single-photo cards
        // use the same context resolution as their multi-photo siblings.
        const article = node.closest('article, [role="article"]')
        const frame = article?.parentElement?.closest('[role="link"]')
        const boundary = frame || article
        const scopes = []
        for (let scope = node; scope; scope = scope.parentElement) {
            if (scope.matches('[role="link"]')) scopes.unshift(scope)
            if (scope === boundary) break
        }
        let media = null
        // Legacy unmarked quote frames can contain extra role=link wrappers,
        // or wrap the nearest article. Prefer the enclosing display frame.
        for (const scope of scopes) {
            const identity = identifyContext(scope)
            if (!identity) {
                const candidates = new Set(Array.from(scope.querySelectorAll('a[href]')).filter(link => !mediaPermalink(link.href)).map(link => postId(link.href)).filter(Boolean))
                if (candidates.size > 1) return null
                continue
            }
            const context = { scope, ...identity }
            if (identity.method !== 'media-permalink') return context
            media = context
        }
        // A frame wrapping a nested article is still a quote boundary, even
        // when none of its links establish the display owner.
        if (frame) return null
        const identity = article && identifyContext(article)
        return identity ? { scope: article, ...identity } : media
    }

    return { playerSelector, quoteSelector, players, identify, resolveMediaContext }
}

// Gather changes by outer post so quoted media stays in its own scope, while
// an updated overlay permalink also invalidates the article below it.
function watchXMedia({ marker, quoteSelector, mediaSelector, postId, readScript, update, menuPending }) {
    const postSelector = `article, [role="article"], ${quoteSelector}, [role="link"]`
    const dirty = new Set()
    const owners = new Map()
    let full = false
    let frame = null
    let stopped = false

    function postRoot(node) {
        let root = node.closest(postSelector)
        while (root) {
            const outer = root.parentElement?.closest(postSelector)
            if (!outer) break
            root = outer
        }
        return root
    }

    function mark(node) {
        const root = postRoot(node)
        if (root) dirty.add(root)
        return root
    }

    // Include ambiguous candidates. Later API data can establish the owner of
    // a reused video even when the DOM and the poster haven't changed.
    function index(root) {
        if (!root.isConnected || postRoot(root) !== root || !root.querySelector(mediaSelector)) {
            owners.delete(root)
            return
        }
        const ids = new Set()
        for (const node of [root, ...root.querySelectorAll('a[href], [data-href]')]) {
            for (const key of ['href', 'data-href']) {
                const id = postId(node.getAttribute(key))
                if (id) ids.add(id)
            }
        }
        owners.set(root, ids)
    }

    function flush() {
        frame = null
        if (stopped || !document.body || document.visibilityState === 'hidden') return
        observer.disconnect()
        try {
            if (full) {
                owners.clear()
                dirty.clear()
                if (mediaSelector) document.querySelectorAll(mediaSelector).forEach(mark)
            }
            for (const root of owners.keys()) if (!root.isConnected) owners.delete(root)
            for (const root of dirty) index(root)
            update(dirty, full)
        } finally {
            dirty.clear()
            full = false
            observe()
        }
    }

    function schedule() {
        if (!stopped && frame === null && document.visibilityState !== 'hidden') frame = requestAnimationFrame(flush)
    }

    function refresh() {
        full = true
        schedule()
    }

    function invalidate(ids) {
        for (const [root, candidates] of owners) {
            for (const id of candidates) {
                if (ids.has(id)) { dirty.add(root); break }
            }
        }
        if (dirty.size || menuPending()) schedule()
    }

    const observer = new MutationObserver(records => {
        let removed = false
        for (const record of records) {
            const target = record.target
            if (target.matches('script')) { readScript(target); continue }
            if (target.closest(`style, ${marker}`)) continue
            let structure = record.type === 'attributes'
            for (const node of record.addedNodes) {
                if (node.nodeType !== 1 || node.matches(`style, ${marker}`)) continue
                if (node.matches('script')) { readScript(node); continue }
                node.querySelectorAll('script').forEach(readScript)
                structure = true
                if (!mediaSelector || full || mark(node)) continue
                node.querySelectorAll(mediaSelector).forEach(mark)
            }
            for (const node of record.removedNodes) {
                if (node.nodeType === 1 && !node.matches('script, style')) removed = structure = true
            }
            if (mediaSelector && !full && structure) {
                if (owners.has(target)) dirty.add(target)
                mark(target)
            }
        }
        if (dirty.size || removed || menuPending()) schedule()
    })
    function observe() {
        observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
            attributeFilter: ['href', 'data-href', 'data-slot', 'role', 'src', 'poster', 'data-testid'] })
    }
    observe()
    return {
        schedule, refresh, invalidate,
        destroy() {
            stopped = true
            observer.disconnect()
            if (frame !== null) cancelAnimationFrame(frame)
            dirty.clear()
            owners.clear()
        },
    }
}

// File preparation and sharing have a separate lifetime from DOM entries.
// A share-menu download may outlive the menu that started it.
function createXMediaSaver({ originalFetch, element, shadowHost, iconButton }) {
    const maxBytes = 64 * 1024 * 1024
    const controllers = new Set()
    const objectURLs = new Set()
    const timers = new Set()
    let downloadNotice = null
    let savePrompt = null
    let destroyed = false

    async function fetchMediaBlob(url, controller, types, limit = maxBytes, kind = '视频') {
        controllers.add(controller)
        const timeout = setTimeout(() => controller.abort(), 60000)
        try {
            const response = await originalFetch.call(window, url, { credentials: 'omit', signal: controller.signal })
            const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
            if (!response.ok || !types.includes(type)) throw new Error('Invalid media response')
            if (Number(response.headers.get('content-length')) > limit) { await response.body?.cancel(); throw new Error(`${kind}较大，准备文件总量不能超过 64 MB。`) }
            const chunks = []
            let size = 0
            const reader = response.body.getReader()
            for (;;) {
                const { done, value } = await reader.read()
                if (done) break
                size += value.byteLength
                if (size > limit) { await reader.cancel(); throw new Error(`${kind}较大，准备文件总量不能超过 64 MB。`) }
                chunks.push(value)
            }
            return new Blob(chunks, { type })
        } finally {
            clearTimeout(timeout)
            controllers.delete(controller)
        }
    }

    function saveBlob(blob, filename, mount = document.body) {
        const blobURL = URL.createObjectURL(blob)
        objectURLs.add(blobURL)
        const link = element('a')
        link.setAttribute('data-stash-x-video', 'download')
        link.href = blobURL
        link.download = filename
        link.addEventListener('click', event => event.stopPropagation())
        mount.appendChild(link)
        link.click()
        link.remove()
        const timer = setTimeout(() => { URL.revokeObjectURL(blobURL); objectURLs.delete(blobURL); timers.delete(timer) }, 60000)
        timers.add(timer)
    }

    function reportDownloadError(message) {
        downloadNotice?.remove()
        const { host, root } = shadowHost()
        const status = element('p', message)
        status.setAttribute('role', 'status')
        status.style.cssText = 'margin:0;padding:10px 14px;border-radius:4px;background:light-dark(#0f1419,#eff3f4);color:light-dark(#fff,#0f1419)'
        host.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);z-index:2147483647;pointer-events:none'
        root.appendChild(status)
        document.body.appendChild(host)
        downloadNotice = host
        const timer = setTimeout(() => { host.remove(); timers.delete(timer) }, 6000)
        timers.add(timer)
    }

    function clearSavePrompt() {
        if (savePrompt?.owner?.imageActions) savePrompt.owner.imageActions.hidden = false
        savePrompt?.host.remove()
        savePrompt = null
    }

    function offerSystemShare(files, owner = null, kind = '视频', batch = null) {
        const mount = owner?.dialog || document.body
        clearSavePrompt()
        const { host, root } = shadowHost()
        host.setAttribute('data-stash-x-video', 'save-prompt')
        const inline = mount !== document.body
        host.style.cssText = inline ? 'display:block;margin:0 16px 16px' : 'position:fixed;bottom:calc(16px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:440px;max-width:calc(100% - 24px);z-index:2147483647'
        const surface = element('section')
        surface.setAttribute('aria-label', `${kind}保存`)
        surface.style.cssText = 'padding:12px;background:light-dark(#fff,#15202b);border:1px solid light-dark(#cfd9de,#536471);border-radius:6px'
        const status = element('p')
        status.className = 'status'
        status.setAttribute('role', 'status')
        const actions = element('div')
        actions.className = 'actions'
        actions.style.marginTop = '8px'
        const share = iconButton('share', '系统分享')
        const download = iconButton('download', batch?.folder ? '保存到文件夹' : '浏览器下载')
        const zip = batch && iconButton('download', '下载 ZIP')
        const dismiss = iconButton('close', '关闭保存提示')
        dismiss.className = 'icon'
        dismiss.querySelector('span').hidden = true
        let supported = false
        try { supported = typeof navigator.share === 'function' && navigator.canShare?.({ files }) === true } catch (_) { /* Unsupported file sharing keeps the browser download available. */ }
        share.hidden = !supported
        status.textContent = supported ? `${kind}已准备好。` : batch?.folder
            ? '此浏览器不支持分享这些图片，可保存到文件夹或下载 ZIP。'
            : `此浏览器不支持分享这些${kind}，可使用浏览器下载。`
        actions.append(share, download)
        if (zip) actions.appendChild(zip)
        actions.appendChild(dismiss)
        surface.append(status, actions)
        root.appendChild(surface)
        root.addEventListener('click', event => event.stopPropagation())
        root.addEventListener('keydown', event => {
            if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); clearSavePrompt() }
        })
        if (owner?.imageActions) {
            host.style.cssText = 'display:block'
            owner.imageActions.hidden = true
            owner.footer.appendChild(host)
        } else mount.appendChild(host)
        const current = { host, owner }
        savePrompt = current
        const notify = message => {
            if (owner?.dialog.open) owner.status.textContent = message
            else reportDownloadError(message)
        }
        dismiss.onclick = clearSavePrompt
        if (zip) zip.onclick = () => {
            if (!destroyed && savePrompt === current) batch.save('zip')
        }
        download.onclick = () => {
            if (destroyed || savePrompt !== current) return
            if (batch) return batch.save('browser')
            for (const file of files) saveBlob(file, file.name, mount)
            clearSavePrompt()
            notify('已请求浏览器下载。')
        }
        share.onclick = async () => {
            if (share.disabled || destroyed || savePrompt !== current) return
            if (zip) zip.disabled = true
            share.disabled = download.disabled = dismiss.disabled = true
            try {
                // Call before any await: iOS requires a fresh user activation.
                await navigator.share({ files })
                if (destroyed || savePrompt !== current) return
                clearSavePrompt()
                notify('已交给系统分享。')
            } catch (error) {
                if (destroyed || savePrompt !== current) return
                status.textContent = error.name === 'AbortError' ? '已取消分享。' : '系统分享未能打开，可重试或使用浏览器下载。'
            } finally {
                if (zip) zip.disabled = false
                share.disabled = download.disabled = dismiss.disabled = false
            }
        }
        if (supported && navigator.userActivation?.isActive) share.onclick()
    }

    return {
        maxBytes, fetchMediaBlob, saveBlob, offerSystemShare, reportDownloadError, clearSavePrompt,
        hasPrompt: owner => !!savePrompt && (!owner || savePrompt.owner === owner),
        clearNotice: () => downloadNotice?.remove(),
        destroy() {
            destroyed = true
            controllers.forEach(controller => controller.abort())
            downloadNotice?.remove()
            clearSavePrompt()
            timers.forEach(timer => clearTimeout(timer))
            objectURLs.forEach(url => URL.revokeObjectURL(url))
            objectURLs.clear()
            timers.clear()
        },
    }
}

// Injected in <head> before X starts requests; no Stash globals or page internals.
function startVideoTools(options, { subscribeXRoute, createXMediaStore, observeXMediaResponses, createXMediaContext, watchXMedia, createXMediaSaver }) {
    window.__stashXVideos?.destroy()
    const marker = '[data-stash-x-video]'
    const entries = new Map()
    const imageEntries = new Map()
    let imagePanel = null
    const cleanups = []
    const controllers = new Set()
    const timers = new Set()
    const shareDownloads = new Map()
    const originalFetch = window.fetch
    const standalone = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
    // iPadOS can use a desktop Mac identity. Restrict Safari handoff to iOS
    // web apps so desktop browsers keep their normal external-link handling.
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
    const openInSafari = standalone && ios
    let destroyed = false
    let panel = null
    let route = location.pathname
    let focusBefore = null
    let keyboardFocus = true
    let activePost = null
    let activeResolution = null
    let loading = false
    let metadataController = null
    const menuSelector = '[role="menu"], [data-testid="Dropdown"], [data-testid="sheetDialog"], [role="dialog"]'
    let shareContext = null
    let shareRow = null
    const shareDiagnostics = { enabled: options.enable_share_menu_download, trigger: false, menu: false, action: null }

    const { posts, imagePosts, postId, imageURL, rememberImage, ingest, readScript } = createXMediaStore(
        options.enable_image_tools,
        id => id === activePost || id === imagePanel?.post || id === shareContext?.id || shareDownloads.has(id),
        changed => {
            updates.invalidate(changed)
            if (panel?.dialog.open && changed.has(activePost) && panel.media.options.length !== posts.get(activePost)?.size) renderMedia()
            if (imagePanel?.dialog.open && changed.has(imagePanel.post)) renderImages()
        },
    )
    const { playerSelector, quoteSelector, players, identify, resolveMediaContext } = createXMediaContext(posts, postId)

    /* Lucide v0.468.0 (ISC), Copyright (c) Lucide Contributors.
     * Permission to use, copy, modify, and/or distribute this software for any
     * purpose with or without fee is hereby granted, provided that the above
     * copyright notice and this permission notice appear in all copies.
     * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
     * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
     * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
     * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
     * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
     * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
     * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
     * https://lucide.dev/license
     */
    const icons = {
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
        copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
        open: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
        close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        retry: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
        share: '<path d="M12 16V3"/><path d="m7 8 5-5 5 5"/><path d="M20 16v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4"/>',
        image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    }
    const css = `
        :host { color-scheme:light dark; font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif; color:light-dark(#0f1419,#e7e9ea); letter-spacing:0; }
        * { box-sizing:border-box; letter-spacing:0; }
        button,a,select,input,summary { font:inherit; touch-action:manipulation; }
        button,a { min-height:44px; display:inline-flex; align-items:center; justify-content:center; gap:8px; border:1px solid light-dark(#cfd9de,#536471); border-radius:6px; padding:8px 12px; background:transparent; color:inherit; cursor:pointer; text-decoration:none; }
        button:disabled { opacity:.5; cursor:wait; }
        button:focus-visible,a:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible { outline:2px solid #1d9bf0; outline-offset:2px; }
        svg { width:19px; height:19px; flex:none; }
        .entry { border:0; padding:4px 8px; color:light-dark(#536471,#8b98a5); }
        .icon { width:44px; padding:8px; border:0; flex:none; }
        dialog { color:inherit; background:light-dark(#fff,#15202b); width:min(480px,calc(100% - 24px)); max-height:calc(100dvh - 32px); padding:0; border:1px solid light-dark(#cfd9de,#536471); border-radius:8px; overscroll-behavior:contain; }
        dialog::backdrop { background:rgb(0 0 0 / .45); }
        header { display:flex; align-items:center; justify-content:space-between; padding:12px 16px; border-bottom:1px solid light-dark(#eff3f4,#38444d); }
        h2 { margin:0; font-size:18px; font-weight:700; }
        .body { padding:16px; display:grid; gap:16px; }
        .media { display:flex; align-items:center; gap:12px; }
        img { width:56px; height:56px; object-fit:cover; border-radius:4px; }
        .fields { display:grid; gap:6px; flex:1; min-width:0; }
        label { display:grid; gap:6px; min-width:0; }
        select,input { width:100%; min-width:0; height:44px; min-height:44px; color:inherit; background:light-dark(#fff,#15202b); border:1px solid light-dark(#cfd9de,#536471); border-radius:4px; padding:8px; font-size:16px; }
        .actions { display:flex; flex-wrap:wrap; gap:8px; }
        .primary { background:#1d9bf0; border-color:#1d9bf0; color:#fff; }
        .status { margin:0; min-height:21px; overflow-wrap:anywhere; color:light-dark(#536471,#8b98a5); }
        summary { cursor:pointer; min-height:44px; display:flex; align-items:center; }
        pre { white-space:pre-wrap; overflow-wrap:anywhere; font:12px/1.6 ui-monospace,monospace; max-height:240px; overflow:auto; }
        .image-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
        .image-item { min-width:0; }
        .image-pick { position:relative; cursor:pointer; }
        .image-pick img { width:100%; height:auto; aspect-ratio:1; object-fit:contain; background:light-dark(#f7f9f9,#202c35); border:2px solid transparent; }
        .image-pick:has(:checked) img { border-color:#1d9bf0; }
        input[type=checkbox] { width:20px; height:20px; min-height:20px; margin:0; padding:0; accent-color:#1d9bf0; flex:none; }
        .image-pick input { position:absolute; top:8px; left:8px; }
        .image-meta { display:flex; align-items:center; justify-content:space-between; gap:4px; min-height:44px; }
        .image-meta span { min-width:0; font-size:12px; overflow-wrap:anywhere; }
        .image-select-all { display:flex; align-items:center; gap:8px; min-height:44px; }
        .image-footer { position:sticky; bottom:0; display:grid; gap:8px; padding:12px 16px; border-top:1px solid light-dark(#eff3f4,#38444d); background:light-dark(#fff,#15202b); }
        .image-footer > .status:empty { display:none; }
        .image-footer .primary { flex:1 1 auto; }
        [hidden] { display:none !important; }
        @media (max-width:600px) { dialog { margin:auto 0 0; width:100%; max-width:none; max-height:85dvh; padding-bottom:env(safe-area-inset-bottom); border-radius:8px 8px 0 0; } }
        @media (hover:hover) { button:hover,a:hover { background:light-dark(#eff3f4,#273340); } .primary:hover { background:#1a8cd8; } }
    `

    function element(tag, text) {
        const node = document.createElement(tag)
        if (text) node.textContent = text
        return node
    }

    function iconButton(name, label, tag = 'button') {
        const node = element(tag)
        if (tag === 'button') node.type = 'button'
        node.title = label
        node.setAttribute('aria-label', label)
        // Only static, vendored icon markup enters innerHTML.
        node.innerHTML = `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`
        node.appendChild(element('span', label))
        return node
    }

    function shadowHost() {
        const host = element('div')
        host.setAttribute('data-stash-x-video', '')
        const root = host.attachShadow({ mode: 'open' })
        const style = element('style', css)
        root.appendChild(style)
        return { host, root }
    }

    function listen(target, type, handler, options) {
        target.addEventListener(type, handler, options)
        cleanups.push(() => target.removeEventListener(type, handler, options))
    }

    listen(document, 'keydown', () => { keyboardFocus = true }, true)
    listen(document, 'pointerdown', () => { keyboardFocus = false }, true)
    listen(document, 'touchstart', () => { keyboardFocus = false }, { capture: true, passive: true })

    const saver = createXMediaSaver({ originalFetch, element, shadowHost, iconButton })
    const { maxBytes, fetchMediaBlob, saveBlob, offerSystemShare, reportDownloadError, clearSavePrompt } = saver

    function clearShareRow() {
        if (!shareRow) return
        shareRow.button.remove()
        if (shareRow.original) {
            if (shareRow.style === null) shareRow.original.removeAttribute('style')
            else shareRow.original.setAttribute('style', shareRow.style)
        }
        shareRow = null
    }

    function validShareContext() {
        return shareContext && shareContext.path === location.pathname && shareContext.scope.isConnected && identify(shareContext.scope) === shareContext.id
    }

    function visibleMenu(menu) {
        return !menu.closest(marker) && menu.getClientRects().length > 0 && getComputedStyle(menu).visibility !== 'hidden'
    }

    function nativeDownload(item) {
        if (item.matches(marker)) return false
        if (/^(?:downloadVideo|download-video|videoDownload)$/i.test(item.getAttribute('data-testid') || '')) return true
        return [item.getAttribute('aria-label'), item.textContent, ...Array.from(item.querySelectorAll('span')).map(node => node.textContent)]
            .some(text => /^(?:下载视频|下載影片|下載視頻|download video)(?:\s|$)/i.test((text || '').trim()))
    }

    function shareMenu(menu) {
        return Array.from(menu.querySelectorAll('[role="menuitem"], button, [role="button"], a[href]')).some(item => nativeDownload(item) ||
            /^(?:copyLink|copy-link)$/i.test(item.getAttribute('data-testid') || '') ||
            /^(?:copy link(?: to (?:post|tweet))?|复制链接|複製連結|复制帖子链接|複製貼文連結)$/i.test((item.getAttribute('aria-label') || item.textContent || '').trim()))
    }

    function activateShare(context) {
        if (shareContext !== context || context.activating || shareDownloads.has(context.id) || !validShareContext()) return
        context.activating = true
        downloadSharedPost(context)
        const menu = context.menu
        const cancel = Array.from(menu.querySelectorAll('button, [role="button"], [role="menuitem"]')).find(item =>
            !item.closest(marker) && item.getClientRects().length &&
            /^(?:取消|cancel)$/i.test((item.getAttribute('aria-label') || item.textContent || '').trim()))
        const mask = menu.querySelector('[data-testid="mask"]')
        shareDiagnostics.dismissal = cancel ? 'cancel' : mask ? 'mask' : 'escape'
        // Mobile sheets manage their own focus and may ignore synthetic Escape.
        // Use their dismissal action while the MP4 downloads independently.
        if (cancel) cancel.click()
        else if (mask) mask.click()
        else menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }))
        const deadline = performance.now() + 1000
        const finish = () => {
            if (destroyed || shareContext !== context || !validShareContext()) return
            const closed = !menu.isConnected || !visibleMenu(menu)
            if (!closed && performance.now() < deadline) {
                const timer = setTimeout(() => { timers.delete(timer); finish() }, 32)
                timers.add(timer)
                return
            }
            context.activating = false
            shareDiagnostics.dismissed = closed
            // If dismissal was refused, retain the replacement rather than
            // exposing the original subscription action on the next tap.
            if (closed) { clearShareRow(); shareContext = null }
        }
        const timer = setTimeout(() => { timers.delete(timer); finish() }, 0)
        timers.add(timer)
    }

    function syncShareMenu() {
        if (!options.enable_share_menu_download) return
        if (!validShareContext()) { clearShareRow(); shareContext = null; return }
        if (shareContext.activating) return
        if (shareContext.menu && (!shareContext.menu.isConnected || !visibleMenu(shareContext.menu))) { clearShareRow(); shareContext = null; return }
        if (!shareContext.menu) {
            shareContext.menu = Array.from(document.querySelectorAll(menuSelector)).find(menu =>
                !shareContext.before.has(menu) && visibleMenu(menu) && shareMenu(menu))
        }
        const menu = shareContext.menu
        if (!menu) return
        shareDiagnostics.menu = true
        // Do not replace an author's explicit no-download setting with this experiment.
        if (Array.from(posts.get(shareContext.id)?.values() || []).some(record => record.allowDownload === false)) { clearShareRow(); shareDiagnostics.action = 'author-disabled'; return }
        const original = Array.from(menu.querySelectorAll('[role="menuitem"], button, [role="button"], a[href]')).find(nativeDownload)
        if (shareRow?.button.isConnected && shareRow.original === (original || null)) return
        clearShareRow()
        shareDiagnostics.action = original ? 'replaced' : 'added'
        const peers = Array.from(menu.querySelectorAll('[role="menuitem"], button, [role="button"], a[href]')).filter(item =>
            item !== original && !item.closest(marker) && !nativeDownload(item) && !item.disabled && item.getAttribute('aria-disabled') !== 'true' && item.getClientRects().length)
        const peer = peers[0]
        const label = peer && Array.from(peer.querySelectorAll('span')).find(span => !span.children.length && span.textContent.trim())
        const color = getComputedStyle(label || peer || menu).color
        const button = original ? original.cloneNode(true) : iconButton('download', '下载视频')
        // Preserve the native row's icon, spacing and typography. Its label can
        // have its own disabled color, independent of the menu container.
        for (const node of [button, ...button.querySelectorAll('*')]) {
            for (const attribute of Array.from(node.attributes)) {
                if (/^on/i.test(attribute.name) || ['id', 'href', 'disabled', 'aria-disabled'].includes(attribute.name)) node.removeAttribute(attribute.name)
            }
            node.style.setProperty('color', color, 'important')
            node.style.setProperty('opacity', '1', 'important')
        }
        button.style.setProperty('pointer-events', 'auto', 'important')
        button.setAttribute('role', 'menuitem')
        button.setAttribute('aria-label', '下载视频')
        button.tabIndex = 0
        button.setAttribute('data-stash-x-video', 'share-download')
        if (!original) {
            button.style.cssText += ';display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:12px 16px;border:0;border-radius:0;background:transparent;font:inherit;text-align:start;cursor:pointer;box-sizing:border-box'
            button.querySelector('svg').style.cssText = 'width:20px;height:20px;flex:none'
        }
        const context = shareContext
        // Keep the sheet's press responders from selecting a native item for
        // this injected control. Defaults remain available for touch scrolling.
        for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
            button.addEventListener(type, event => event.stopPropagation())
        }
        button.addEventListener('click', event => {
            event.preventDefault()
            event.stopPropagation()
            activateShare(context)
        })
        if (button.tagName !== 'BUTTON') button.addEventListener('keydown', event => {
            if (!['Enter', ' '].includes(event.key)) return
            event.preventDefault()
            event.stopPropagation()
            activateShare(context)
        })
        shareRow = { button, original: original || null, style: original?.getAttribute('style') ?? null }
        if (original) {
            original.style.setProperty('display', 'none', 'important')
            original.after(button)
        } else {
            const container = menu.querySelector('[role="menuitem"]')?.parentElement || menu
            container.appendChild(button)
        }
    }

    function shareTrigger(trigger) {
        if (!trigger) return false
        const label = trigger.getAttribute('aria-label') || ''
        if (/^(?:share|shareButton|share-button|tweetShare)$/i.test(trigger.getAttribute('data-testid') || '') || /^(?:share(?: post| tweet)?|分享(?:帖子|推文)?|共享(?:帖子|推文)?|分享貼文|分享推文)$/i.test(label.trim())) return true
        // The mobile action row may expose only X's upload/share icon.
        // Limit the icon fallback to a tweet's own reply/like action group.
        const scope = trigger.closest('article')
        const group = trigger.closest('[role="group"]')
        return !!scope && group?.closest('article') === scope &&
            group.querySelector('[data-testid="reply"]')?.closest('article') === scope &&
            group.querySelector('[data-testid="like"]')?.closest('article') === scope &&
            Array.from(trigger.querySelectorAll('svg path')).some(path => (path.getAttribute('d') || '').startsWith('M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41'))
    }

    function trackShare(event) {
        const target = event.target instanceof Element ? event.target : event.target?.parentElement
        if (!target || target.closest(`${marker}, [data-stash-layout-diagnostic]`)) return
        const trigger = target.closest('button, [role="button"]')
        const share = shareTrigger(trigger)
        const scope = share ? trigger.closest('article') : null
        const id = scope && identify(scope)
        if (trigger?.closest('article')) Object.assign(shareDiagnostics, { lastEvent: event.type, lastAttempt: !share ? 'unrecognized-trigger' : !id ? 'unidentified-post' : 'no-own-video' })
        if (id && (posts.has(id) || players(scope).some(player => player.closest('article') === scope && !player.closest(quoteSelector) && resolveMediaContext(player)?.id === id))) {
            // A touch may open the menu before its compatibility click. Keep
            // the original pre-menu snapshot through that same activation.
            if (validShareContext() && shareContext.trigger === trigger && (!shareContext.menu || (shareContext.menu.isConnected && visibleMenu(shareContext.menu)))) {
                shareDiagnostics.lastAttempt = 'recognized'
                updates.schedule()
                return
            }
            clearShareRow()
            Object.assign(shareDiagnostics, { trigger: true, menu: false, action: null, dismissal: null, dismissed: null, download: null, lastAttempt: 'recognized' })
            shareContext = { id, scope, trigger, path: location.pathname, before: new Set(Array.from(document.querySelectorAll(menuSelector)).filter(visibleMenu)), menu: null }
            updates.schedule()
        } else if (!shareContext?.menu?.contains(target)) {
            clearShareRow()
            shareContext = null
        }
    }

    if (options.enable_share_menu_download) {
        listen(document, 'pointerdown', trackShare, true)
        listen(document, 'touchstart', trackShare, { capture: true, passive: true })
        listen(document, 'click', trackShare, true)
        const cancelShare = event => {
            if (!shareContext?.menu && shareContext?.trigger.contains(event.target)) {
                shareContext = null
                shareDiagnostics.lastAttempt = 'cancelled'
            }
        }
        listen(document, 'pointercancel', cancelShare, true)
        listen(document, 'touchcancel', cancelShare, true)
    }

    function mountMediaEntry(host, nodes, scope) {
        let mount = nodes[0].tagName === 'A' ? nodes[0].parentElement : nodes[0]
        while (mount !== scope && !nodes.every(node => mount.contains(node))) mount = mount.parentElement
        // A tool is not a carousel slide. Escape the native swipeable list
        // before walking its outer layout, including mixed photo/video posts.
        const carousel = mount.closest('[data-testid="ScrollSnap-SwipeableList"], [data-testid="ScrollSnap-List"], [class~="group/slides"]')
        if (carousel && scope.contains(carousel)) mount = carousel
        while (mount !== scope && mount.parentElement && mount.parentElement !== scope) {
            const parent = mount.parentElement
            const computed = getComputedStyle(parent)
            const mediaRow = ['flex', 'inline-flex'].includes(computed.display) && computed.flexDirection.startsWith('row') &&
                !parent.querySelector('[data-testid="tweetText"], time, [data-testid="reply"], [data-testid="like"], [data-testid="quoteTweet"], [data-testid="card.wrapper"]')
            // Ignore out-of-flow overlays (such as media badge slots) and hidden
            // placeholders so single-media wrappers keep climbing out of outer
            // aspect-ratio or overflow-hidden frames.
            const children = Array.from(parent.children).filter(child => {
                if (child === mount) return true
                if (child.matches(marker)) return false
                const style = getComputedStyle(child)
                return !['absolute', 'fixed'].includes(style.position) && style.display !== 'none'
            })
            const clips = computed.aspectRatio !== 'auto' || ['hidden', 'clip'].includes(computed.overflow) || ['hidden', 'clip'].includes(computed.overflowY)
            if (!mediaRow && children.length !== 1 && !clips) break
            mount = parent
        }
        if (mount === scope) scope.appendChild(host)
        else {
            while (mount.nextElementSibling?.matches(marker)) mount = mount.nextElementSibling
            mount.insertAdjacentElement('afterend', host)
        }
    }

    const photoSelector = '[data-testid="tweetPhoto"], a[href*="/photo/"]'
    const mediaSelector = [options.enable_video_tools && playerSelector, options.enable_image_tools && photoSelector].filter(Boolean).join(', ')

    function collectImages(root, groups) {
        for (const node of root.querySelectorAll(photoSelector)) {
            if (node.closest(marker)) continue
            const context = resolveMediaContext(node)
            if (!context) continue
            const { scope, id } = context
            if (node.tagName === 'A' && postId(node.href) !== id) continue
            const image = node.querySelector('img') || node.parentElement?.querySelector('img')
            const url = imageURL(image?.currentSrc || image?.src)
            if (url) rememberImage(id, { media_url_https: url, expanded_url: node.closest('a')?.href || '' }, groups.get(scope)?.nodes.length || 0, '页面图片')
            if (!imagePosts.get(id)?.size) continue
            if (!groups.has(scope)) groups.set(scope, { id, nodes: [], root })
            groups.get(scope).nodes.push(node)
        }
    }

    function collectVideos(root, groups) {
        for (const player of players(root)) {
            if (player.closest(marker)) continue
            const context = resolveMediaContext(player)
            if (!context || groups.has(context.scope)) continue
            const node = player.closest('[data-testid="videoPlayer"]') || player
            groups.set(context.scope, { id: context.id, nodes: [node], root })
        }
    }

    function reconcileEntries(current, groups, roots, full, images) {
        for (const [scope, entry] of current) {
            const reconsider = full || roots.has(entry.root) || groups.has(scope)
            if (!scope.isConnected || !entry.host.isConnected || (reconsider && groups.get(scope)?.id !== entry.post)) {
                entry.host.remove()
                current.delete(scope)
            }
        }
        for (const [scope, { id, nodes, root }] of groups) {
            const count = (images ? imagePosts : posts).get(id)?.size || 1
            const label = `${images ? '图片' : '视频'}文件 · ${count}`
            const existing = current.get(scope)
            if (existing) {
                existing.root = root
                if (existing.button.title === label) continue
                existing.button.querySelector('span').textContent = label
                existing.button.setAttribute('aria-label', label)
                existing.button.title = label
                continue
            }
            const shadow = shadowHost()
            const button = iconButton(images ? 'image' : 'download', label)
            button.className = 'entry'
            button.addEventListener('click', event => {
                event.preventDefault()
                event.stopPropagation()
                if (images) {
                    if (identify(scope) === id) openImagePanel(id, button)
                    return
                }
                // Hydration can replace the original player without replacing
                // its scope. Re-resolve live nodes rather than a stale ID.
                const context = players(scope).map(resolveMediaContext).find(context => context?.scope === scope)
                if (context?.id === id) openPanel(context, button)
                else updates.invalidate(new Set([id]))
            })
            shadow.host.addEventListener('click', event => event.stopPropagation())
            shadow.root.appendChild(button)
            mountMediaEntry(shadow.host, nodes, scope)
            current.set(scope, { host: shadow.host, button, post: id, root })
        }
    }

    function updateEntries(roots, full) {
        if (route !== location.pathname) { route = location.pathname; closePanel(); closeImagePanel(); clearSavePrompt() }
        for (const current of [panel, imagePanel]) {
            if (!current || current.host.isConnected) continue
            const wasOpen = current.dialog.open
            document.body.appendChild(current.host)
            if (wasOpen) { current.dialog.close(); current.dialog.showModal() }
        }
        const videos = new Map(), images = new Map()
        for (const root of roots) {
            if (!root.isConnected) continue
            if (options.enable_video_tools) collectVideos(root, videos)
            if (options.enable_image_tools) collectImages(root, images)
        }
        if (options.enable_video_tools) reconcileEntries(entries, videos, roots, full, false)
        if (options.enable_image_tools) reconcileEntries(imageEntries, images, roots, full, true)
        if (shareContext) syncShareMenu()
    }

    function imageRecords(id) {
        return Array.from(imagePosts.get(id)?.values() || []).sort((a, b) => a.index - b.index)
    }

    function makeImagePanel() {
        const { host, root } = shadowHost()
        const dialog = element('dialog')
        dialog.setAttribute('aria-label', '图片文件')
        const header = element('header')
        header.appendChild(element('h2', '图片文件'))
        const close = iconButton('close', '关闭')
        close.className = 'icon'
        close.querySelector('span').hidden = true
        close.onclick = closeImagePanel
        header.appendChild(close)
        const body = element('div')
        body.className = 'body'
        const allLabel = element('label')
        allLabel.className = 'image-select-all'
        const all = element('input')
        all.type = 'checkbox'
        all.setAttribute('aria-label', '全选图片')
        allLabel.append(all, element('span', '全选'))
        const grid = element('div')
        grid.className = 'image-grid'
        body.append(allLabel, grid)
        const footer = element('div')
        footer.className = 'image-footer'
        const status = element('p')
        status.className = 'status'
        status.setAttribute('role', 'status')
        const save = iconButton('download', '保存全部（0）')
        save.className = 'primary'
        save.onclick = () => saveImages(options.image_save_method)
        const zip = iconButton('download', '下载 ZIP')
        zip.onclick = () => saveImages('zip')
        const imageActions = element('div')
        imageActions.className = 'actions'
        imageActions.append(save, zip)
        const retry = iconButton('retry', '重新读取图片')
        retry.hidden = true
        retry.onclick = readImages
        footer.append(status, imageActions, retry)
        dialog.append(header, body, footer)
        root.appendChild(dialog)
        document.body.appendChild(host)
        imagePanel = { host, root, dialog, all, grid, footer, status, imageActions, save, zip, retry, items: new Map(), selected: new Set(), files: new Map(), post: null, busy: false, signature: '' }
        all.onchange = () => {
            clearSavePrompt()
            for (const [id, item] of imagePanel.items) {
                item.check.checked = all.checked
                if (all.checked) imagePanel.selected.add(id)
                else imagePanel.selected.delete(id)
            }
            updateImageSelection()
        }
        dialog.addEventListener('cancel', event => { event.preventDefault(); closeImagePanel() })
        dialog.addEventListener('click', event => {
            if (event.target !== dialog) return
            const rect = dialog.getBoundingClientRect()
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeImagePanel()
        })
        root.addEventListener('click', event => event.stopPropagation())
        root.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); closeImagePanel() } })
    }

    function updateImageSelection() {
        const current = imagePanel
        const count = current.selected.size
        const total = current.items.size
        current.all.checked = total > 0 && count === total
        current.all.indeterminate = count > 0 && count < total
        current.all.disabled = current.busy || !total
        for (const item of current.items.values()) item.check.disabled = current.busy
        const batch = desktopImageBatch(count)
        current.zip.hidden = !batch
        current.zip.disabled = current.busy
        const folder = options.image_save_method === 'browser' && batch && canPickFolder()
        const label = `${count === total ? '保存全部' : '保存所选'}（${count}）${folder ? '到文件夹' : ''}`
        current.save.title = label
        current.save.querySelector('span').textContent = label
        current.save.setAttribute('aria-label', label)
        current.save.disabled = current.busy || !count
    }

    function renderImages() {
        const current = imagePanel
        if (!current?.dialog.open) return
        const records = imageRecords(current.post)
        const signature = JSON.stringify(records)
        if (signature === current.signature) return
        current.signature = signature
        const previous = new Set(current.items.keys())
        current.grid.replaceChildren()
        current.items.clear()
        const valid = new Set(records.map(record => record.id))
        for (const id of current.selected) if (!valid.has(id)) current.selected.delete(id)
        for (const [index, record] of records.entries()) {
            if (!previous.has(record.id)) current.selected.add(record.id)
            const item = element('div')
            item.className = 'image-item'
            const pick = element('label')
            pick.className = 'image-pick'
            const check = element('input')
            check.type = 'checkbox'
            check.checked = current.selected.has(record.id)
            check.setAttribute('aria-label', `选择图片 ${index + 1}`)
            check.onchange = () => {
                clearSavePrompt()
                if (check.checked) current.selected.add(record.id)
                else current.selected.delete(record.id)
                updateImageSelection()
            }
            const thumbnail = element('img')
            thumbnail.alt = `图片 ${index + 1}`
            thumbnail.src = record.preview
            thumbnail.loading = 'lazy'
            pick.append(thumbnail, check)
            const meta = element('div')
            meta.className = 'image-meta'
            meta.appendChild(element('span', `${index + 1}${record.width && record.height ? ` · ${record.width}×${record.height}` : ''}`))
            const copy = iconButton('copy', `复制图片 ${index + 1} 地址`)
            copy.className = 'icon'
            copy.querySelector('span').hidden = true
            const address = element('input')
            address.readOnly = true
            address.value = record.url
            address.hidden = true
            address.setAttribute('aria-label', `图片 ${index + 1} 原图地址`)
            copy.onclick = async () => {
                try {
                    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
                    await navigator.clipboard.writeText(record.url)
                    if (current.dialog.open) current.status.textContent = '已复制原图地址。'
                } catch (_) {
                    if (!current.dialog.open) return
                    address.hidden = false
                    address.focus()
                    address.select()
                    current.status.textContent = '请长按地址复制。'
                }
            }
            meta.appendChild(copy)
            const error = element('p')
            error.className = 'status'
            error.hidden = true
            item.append(pick, meta, address, error)
            current.grid.appendChild(item)
            current.items.set(record.id, { check, error })
        }
        updateImageSelection()
    }

    async function readImages() {
        const current = imagePanel
        current.metadataController?.abort()
        const controller = new AbortController()
        current.metadataController = controller
        current.status.textContent = '正在读取图片…'
        current.retry.hidden = true
        try {
            await readPost(current.post, controller)
            if (destroyed || controller.signal.aborted || !current.dialog.open) return
            renderImages()
            const unresolved = imageRecords(current.post).some(record => record.source === '页面图片')
            current.status.textContent = unresolved || !current.items.size ? '未取得完整图片数据，可重新读取。' : ''
            current.retry.hidden = !unresolved && current.items.size > 0
        } catch (_) {
            if (!controller.signal.aborted && current.dialog.open) { current.status.textContent = '图片数据读取失败，可重试。'; current.retry.hidden = false }
        } finally {
            if (current.metadataController === controller) current.metadataController = null
        }
    }

    function openImagePanel(id, button) {
        closePanel()
        closeImagePanel()
        if (!imagePanel) makeImagePanel()
        const current = imagePanel
        current.post = id
        current.focusBefore = button
        current.signature = ''
        current.items.clear()
        current.selected.clear()
        current.status.textContent = ''
        current.retry.hidden = true
        current.dialog.showModal()
        renderImages()
        if (!current.items.size || imageRecords(id).some(record => record.source === '页面图片')) readImages()
    }

    function closeImagePanel() {
        const current = imagePanel
        if (!current?.dialog.open) return
        current.dialog.close()
        current.metadataController?.abort()
        current.saveController?.abort()
        current.metadataController = current.saveController = null
        current.files.clear()
        current.busy = false
        current.post = null
        if (saver.hasPrompt(current)) clearSavePrompt()
        if (current.focusBefore?.isConnected) {
            if (keyboardFocus) current.focusBefore.focus({ preventScroll: true })
            else current.focusBefore.blur()
        }
    }

    function desktopImageBatch(count) {
        return count > 1 && !ios && !/Android/i.test(navigator.userAgent) && window.matchMedia('(any-pointer: fine)').matches
    }

    function canPickFolder() {
        return typeof window.showDirectoryPicker === 'function'
    }

    // Probe only the generated names. Never open an existing file for writing.
    async function newImageFile(directory, filename, signal) {
        for (let i = 1; i <= 1000; i++) {
            signal.throwIfAborted()
            const name = i === 1 ? filename : filename.replace(/\./, `-${i}.`)
            try {
                await directory.getFileHandle(name)
            } catch (error) {
                if (error.name === 'TypeMismatchError') continue // A folder has this name.
                if (error.name !== 'NotFoundError') throw error
                signal.throwIfAborted()
                const handle = await directory.getFileHandle(name, { create: true })
                if ((await handle.getFile()).size === 0) return handle
            }
        }
        throw new Error('No unused image filename')
    }

    async function writeImages(current, directory, files, signal) {
        let saved = 0
        try {
            for (const file of files) {
                signal.throwIfAborted()
                current.status.textContent = `正在保存原图 ${saved + 1}/${files.length}…`
                const handle = await newImageFile(directory, file.name, signal)
                signal.throwIfAborted()
                // pipeTo closes the writer on success and aborts it on cancellation.
                await file.stream().pipeTo(await handle.createWritable(), { signal })
                saved++
            }
            if (!signal.aborted) current.status.textContent = `已保存 ${saved} 张原图到所选文件夹。`
        } catch (_) {
            if (!signal.aborted) current.status.textContent = `已保存 ${saved}/${files.length} 张，写入失败。请检查文件夹权限或下载 ZIP。`
        }
    }

    // One download avoids desktop browsers blocking subsequent files. ZIP STORE
    // keeps the originals intact and lets the Blob reuse their existing bytes.
    async function imageZip(files, signal) {
        const crcTable = new Uint32Array(256)
        for (let i = 0; i < crcTable.length; i++) {
            let value = i
            for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
            crcTable[i] = value
        }
        const parts = [], directory = []
        const encoder = new TextEncoder()
        const names = new Set()
        let offset = 0, directorySize = 0
        for (const file of files) {
            let filename = file.name
            for (let n = 2; names.has(filename); n++) filename = file.name.replace(/\./, `-${n}.`)
            names.add(filename)
            const name = encoder.encode(filename)
            let crc = -1
            const chunkSize = 1024 * 1024
            for (let start = 0; start < file.size; start += chunkSize) {
                const bytes = new Uint8Array(await file.slice(start, start + chunkSize).arrayBuffer())
                if (signal.aborted) return
                for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255]
            }
            const date = new Date(file.lastModified)
            const local = new DataView(new ArrayBuffer(30))
            local.setUint32(0, 0x04034b50, true)
            local.setUint16(4, 20, true)
            local.setUint16(10, date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1, true)
            local.setUint16(12, (date.getFullYear() - 1980) << 9 | (date.getMonth() + 1) << 5 | date.getDate(), true)
            local.setUint32(14, ~crc, true)
            local.setUint32(18, file.size, true)
            local.setUint32(22, file.size, true)
            local.setUint16(26, name.length, true)
            parts.push(local, name, file)

            const entry = new DataView(new ArrayBuffer(46))
            entry.setUint32(0, 0x02014b50, true)
            entry.setUint16(4, 20, true)
            // The central directory repeats the local fields after its version.
            new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(local.buffer, 4))
            entry.setUint32(42, offset, true)
            directory.push(entry, name)
            offset += local.byteLength + name.length + file.size
            directorySize += entry.byteLength + name.length
        }
        const end = new DataView(new ArrayBuffer(22))
        end.setUint32(0, 0x06054b50, true)
        end.setUint16(8, files.length, true)
        end.setUint16(10, files.length, true)
        end.setUint32(12, directorySize, true)
        end.setUint32(16, offset, true)
        return new Blob([...parts, ...directory, end], { type: 'application/zip' })
    }

    async function prepareImages(current, controller, chosen) {
        for (const url of current.files.keys()) if (!chosen.some(record => record.url === url)) current.files.delete(url)
        const files = []
        let failed = 0
        let total = Array.from(current.files.values()).reduce((sum, file) => sum + file.size, 0)
        for (const [index, record] of chosen.entries()) {
            if (controller.signal.aborted || destroyed) return
            current.status.textContent = `正在准备图片 ${index + 1}/${chosen.length}…`
            const item = current.items.get(record.id)
            if (item) item.error.hidden = true
            try {
                let file = current.files.get(record.url)
                if (!file) {
                    if (record.source === '页面图片') throw new Error('未取得原图数据，请重新读取。')
                    const blob = await fetchMediaBlob(record.url, controller, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], maxBytes - total, '图片')
                    if (controller.signal.aborted || destroyed) return
                    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[blob.type]
                    file = new File([blob], `x-${current.post}-image-${record.index}.${extension}`, { type: blob.type })
                    total += file.size
                    current.files.set(record.url, file)
                }
                files.push(file)
            } catch (error) {
                if (destroyed || !current.dialog.open || current.saveController !== controller) return
                if (controller.signal.aborted) { current.status.textContent = '图片读取已中止，请重试。'; return }
                failed++
                if (item) { item.error.textContent = error.message.startsWith('图片较大') || error.message.startsWith('未取得') ? error.message : '原图读取失败，可重试。'; item.error.hidden = false }
            }
        }
        if (failed) { current.status.textContent = `${failed} 张图片准备失败，请重试或调整选择。`; return }
        return files
    }

    async function saveImages(method, preparedFiles) {
        const current = imagePanel
        if (current.busy || !current.selected.size) return
        const controller = new AbortController()
        current.saveController = controller
        current.busy = true
        updateImageSelection()
        clearSavePrompt()
        try {
            let directory
            // Metadata may arrive while the system picker is open. Keep the clicked selection.
            const chosen = preparedFiles ? null : imageRecords(current.post).filter(record => current.selected.has(record.id))
            const count = preparedFiles?.length ?? chosen.length
            if (method === 'browser' && desktopImageBatch(count) && canPickFolder()) {
                // The picker must run in the click handler, before fetching originals.
                try {
                    directory = await window.showDirectoryPicker({ mode: 'readwrite' })
                } catch (error) {
                    if (!controller.signal.aborted) current.status.textContent = error.name === 'AbortError'
                        ? '已取消选择文件夹。' : '无法写入文件夹，请允许访问或下载 ZIP。'
                    return
                }
                if (controller.signal.aborted || destroyed) return
            }
            const files = preparedFiles || await prepareImages(current, controller, chosen)
            if (!files?.length || controller.signal.aborted || destroyed) return
            current.status.textContent = ''
            if (method === 'system_share') {
                const batch = desktopImageBatch(files.length) ? {
                    folder: canPickFolder(),
                    save: action => saveImages(action, files),
                } : null
                offerSystemShare(files, current, '图片', batch)
            } else if (directory) {
                await writeImages(current, directory, files, controller.signal)
            } else if (method === 'zip') {
                current.status.textContent = `正在打包 ${files.length} 张原图…`
                try {
                    const archive = await imageZip(files, controller.signal)
                    if (controller.signal.aborted || destroyed) return
                    saveBlob(archive, `x-${current.post}-images.zip`, current.dialog)
                    current.status.textContent = `已请求下载 ZIP，内含 ${files.length} 张原图。`
                } catch (_) {
                    if (!controller.signal.aborted && !destroyed) current.status.textContent = '打包下载失败，请重试或减少选择。'
                }
            } else {
                for (const file of files) saveBlob(file, file.name, current.dialog)
                current.status.textContent = desktopImageBatch(files.length)
                    ? `已请求下载 ${files.length} 张图片。若只收到一张，请允许多文件下载或下载 ZIP。`
                    : `已请求下载 ${files.length} 张图片。`
            }
        } finally {
            if (current.saveController === controller) {
                current.saveController = null
                current.busy = false
                updateImageSelection()
            }
        }
    }

    function makePanel() {
        const { host, root } = shadowHost()
        const dialog = element('dialog')
        dialog.setAttribute('aria-label', '视频文件')
        const header = element('header')
        header.appendChild(element('h2', '视频文件'))
        const close = iconButton('close', '关闭')
        close.className = 'icon'
        close.querySelector('span').hidden = true
        close.onclick = closePanel
        header.appendChild(close)
        const body = element('div')
        body.className = 'body'
        const mediaRow = element('div')
        mediaRow.className = 'media'
        const poster = element('img')
        poster.alt = '视频封面'
        const fields = element('div')
        fields.className = 'fields'
        const media = element('select')
        media.setAttribute('aria-label', '视频')
        const quality = element('select')
        quality.setAttribute('aria-label', '画质')
        fields.append(media, quality)
        mediaRow.append(poster, fields)
        const actions = element('div')
        actions.className = 'actions'
        const open = iconButton('open', openInSafari ? '在 Safari 打开' : '打开原文件', 'a')
        open.target = openInSafari ? '_self' : '_blank'
        open.rel = 'noopener noreferrer'
        open.className = 'primary'
        if (openInSafari && options.close_video_panel_on_safari_open) {
            // Close before iOS backgrounds the web app, without canceling the native link.
            open.onclick = () => { if (open.hasAttribute('href')) closePanel() }
        }
        const copy = iconButton('copy', '复制地址')
        const save = iconButton('download', '保存视频')
        const saveAll = iconButton('download', '保存全部')
        actions.append(open, copy, save)
        const addressLabel = element('label', 'MP4 地址')
        const address = element('input')
        address.readOnly = true
        address.setAttribute('aria-label', 'MP4 地址')
        address.onclick = () => address.select()
        addressLabel.appendChild(address)
        const status = element('p')
        status.className = 'status'
        status.setAttribute('role', 'status')
        const retry = iconButton('retry', '重新读取')
        const details = element('details')
        details.appendChild(element('summary', '调试信息'))
        const debug = element('pre')
        const copyDebug = iconButton('copy', '复制调试信息')
        details.append(debug, copyDebug)
        body.append(mediaRow, actions, saveAll, addressLabel, status, retry, details)
        dialog.append(header, body)
        root.appendChild(dialog)
        document.body.appendChild(host)
        panel = { host, root, dialog, media, quality, poster, actions, addressLabel, address, status, retry, debug, copy, save, saveAll, open }
        dialog.addEventListener('cancel', event => { event.preventDefault(); closePanel() })
        dialog.addEventListener('click', event => {
            if (event.target !== dialog) return
            const rect = dialog.getBoundingClientRect()
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePanel()
        })
        root.addEventListener('keydown', event => { if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); closePanel() } })
        root.addEventListener('click', event => event.stopPropagation())
        media.onchange = updateQuality
        quality.onchange = updateAddress
        retry.onclick = () => loadPost(activePost)
        copy.onclick = () => copyText(address.value)
        copyDebug.onclick = () => copyText(debug.textContent)
        save.onclick = () => saveVideo()
        saveAll.onclick = () => saveVideo(true)
    }

    function records() { return Array.from(posts.get(activePost)?.values() || []) }
    function selected() { return records().find(record => record.id === panel.media.value) }

    function renderMedia() {
        if (!panel?.dialog.open) return
        const previous = panel.media.value
        panel.media.replaceChildren()
        records().forEach((record, index) => panel.media.add(new Option(`视频 ${index + 1}${record.duration ? ` · ${(record.duration / 1000).toFixed(1)} 秒` : ''}`, record.id)))
        if (records().some(record => record.id === previous)) panel.media.value = previous
        panel.media.hidden = panel.media.options.length < 2
        panel.saveAll.hidden = panel.media.options.length < 2
        const label = `保存全部（${panel.media.options.length}）`
        panel.saveAll.querySelector('span').textContent = label
        panel.saveAll.setAttribute('aria-label', label)
        panel.saveAll.title = label
        updateQuality()
    }

    function updateQuality() {
        const record = selected()
        panel.quality.replaceChildren()
        for (const [index, variant] of (record?.mp4 || []).entries()) {
            const size = new URL(variant.url).pathname.match(/\/(\d+x\d+)\//)?.[1]
            const label = [size, variant.bitrate ? `${Math.round(variant.bitrate / 1000)} kbps` : 'MP4'].filter(Boolean).join(' · ')
            panel.quality.add(new Option(`${label}${index === 0 ? ' · 最高画质' : ''}`, variant.url))
        }
        const poster = record?.poster
        panel.poster.hidden = !poster
        if (poster && /^https:\/\/pbs\.twimg\.com\//.test(poster)) panel.poster.src = poster
        else panel.poster.removeAttribute('src')
        updateAddress()
    }

    function updateAddress() {
        const record = selected()
        const url = panel.quality.value
        panel.address.value = url
        panel.actions.hidden = panel.addressLabel.hidden = !url
        panel.quality.hidden = !url
        if (url) panel.open.href = openInSafari ? url.replace(/^https:/, 'x-safari-https:') : url
        else panel.open.removeAttribute('href')
        panel.debug.textContent = JSON.stringify({ version: 1, postId: activePost, resolution: activeResolution, mediaId: record?.id || null, sourcePostId: record?.sourcePostId || null, source: record?.source || null, allowDownload: record?.allowDownload ?? null, variants: record?.mp4 || [], hls: record?.hls || null, shareMenu: shareDiagnostics }, null, 2)
        panel.status.textContent = url ? '' : loading ? '正在读取视频地址…' : record?.hls ? '仅返回了 HLS 地址，可在调试信息中复制。' : '尚未收到视频地址，可播放视频后重新读取。'
    }

    async function readPost(id, controller) {
        controllers.add(controller)
        const timeout = setTimeout(() => controller.abort(), 12000)
        try {
            const response = await originalFetch.call(window, `/i/web/status/${id}`, { credentials: 'same-origin', signal: controller.signal })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const html = await response.text()
            if (destroyed || controller.signal.aborted) return
            const doc = new DOMParser().parseFromString(html, 'text/html')
            doc.querySelectorAll('script').forEach(readScript)
        } finally {
            clearTimeout(timeout)
            controllers.delete(controller)
        }
    }

    async function loadPost(id) {
        if (!id || loading || destroyed) return
        loading = true
        panel.retry.disabled = true
        if (!records().length) updateAddress()
        const controller = new AbortController()
        metadataController = controller
        try {
            await readPost(id, controller)
        } catch (_) {
            if (!destroyed && !controller.signal.aborted && activePost === id && panel?.dialog.open && !records().length) panel.status.textContent = '读取失败，可播放视频后重试。'
        } finally {
            if (metadataController === controller) {
                metadataController = null
                loading = false
                if (panel && activePost === id) { panel.retry.disabled = false; renderMedia() }
            }
        }
    }

    function openPanel(context, button) {
        closeImagePanel()
        if (!panel) makePanel()
        activePost = context.id
        activeResolution = { method: context.method, scope: context.scope.matches(quoteSelector) ? 'quote' : context.scope.tagName === 'ARTICLE' ? 'article' : 'link', pagePostId: postId(location.href) }
        focusBefore = button
        panel.media.replaceChildren()
        panel.dialog.showModal()
        renderMedia()
        if (!records().length) loadPost(activePost)
    }

    function closePanel() {
        if (!panel?.dialog.open) return
        panel.dialog.close()
        if (saver.hasPrompt(panel)) clearSavePrompt()
        activePost = null
        activeResolution = null
        metadataController?.abort()
        panel.downloadController?.abort()
        metadataController = null
        loading = false
        panel.retry.disabled = false
        if (focusBefore?.isConnected) {
            // dialog.close() can restore focus automatically as well. Clear
            // pointer focus so Safari does not retain an entry focus ring.
            if (keyboardFocus) focusBefore.focus({ preventScroll: true })
            else focusBefore.blur()
        }
    }

    async function copyText(text) {
        const current = panel
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
            await navigator.clipboard.writeText(text)
            if (current.dialog.open) current.status.textContent = '已复制'
            return
        } catch (_) { /* Safari may deny the async API; try the user-initiated fallback. */ }
        const input = element('textarea', text)
        input.readOnly = true
        input.style.cssText = 'position:fixed;left:0;top:0;opacity:0'
        current.dialog.appendChild(input)
        input.select()
        let copied = false
        try { copied = document.execCommand('copy') } catch (_) { /* Keep a selectable address on failure. */ }
        input.remove()
        if (!current.dialog.open) return
        if (copied) current.status.textContent = '已复制'
        else {
            if (text === current.address.value) { current.address.focus(); current.address.select() }
            else window.getSelection()?.selectAllChildren(current.debug)
            current.status.textContent = '无法写入剪贴板，请长按内容复制。'
        }
    }

    async function downloadSharedPost(context) {
        const controller = new AbortController()
        const button = shareRow?.button
        saver.clearNotice()
        shareDownloads.set(context.id, controller)
        button?.setAttribute('aria-busy', 'true')
        shareDiagnostics.download = 'preparing'
        if (options.video_save_method === 'system_share') clearSavePrompt()
        const startPath = location.pathname
        try {
            let media = Array.from(posts.get(context.id)?.values() || [])
            if (!media.length || media.some(record => !record.mp4.length)) {
                await readPost(context.id, controller)
                media = Array.from(posts.get(context.id)?.values() || [])
            }
            if (destroyed || controller.signal.aborted) return
            if (media.some(record => record.allowDownload === false)) throw new Error('作者已关闭视频下载。')
            if (!media.length || media.some(record => !record.mp4.length)) throw new Error('未找到可下载的 MP4。')
            const files = []
            let totalBytes = 0
            for (const record of media) {
                const limit = options.video_save_method === 'system_share' ? maxBytes - totalBytes : maxBytes
                const blob = await fetchMediaBlob(record.mp4[0].url, controller, ['video/mp4'], limit)
                if (destroyed || controller.signal.aborted) return
                const filename = `x-${context.id}-${record.id}.mp4`
                if (options.video_save_method === 'system_share') {
                    totalBytes += blob.size
                    files.push(new File([blob], filename, { type: 'video/mp4' }))
                } else saveBlob(blob, filename)
            }
            if (files.length && location.pathname === startPath) offerSystemShare(files)
            shareDiagnostics.download = 'requested'
        } catch (error) {
            if (destroyed) return
            shareDiagnostics.download = 'failed'
            reportDownloadError(error.message.startsWith('作者') || error.message.startsWith('未找到') ? error.message : error.message.startsWith('视频较大') ? '视频超过 64 MB 下载上限。' : '视频下载失败，请稍后重试。')
        } finally {
            shareDownloads.delete(context.id)
            button?.removeAttribute('aria-busy')
        }
    }

    async function saveVideo(all = false) {
        const current = panel
        const id = activePost
        const url = current.address.value
        const media = all ? records() : [{ id: selected()?.id || 'video', mp4: [{ url }] }]
        if ((!all && !url) || current.save.disabled || !media.length) return
        if (media.some(record => !record.mp4.length)) { current.status.textContent = '部分视频尚无 MP4 地址，请重新读取后再保存全部。'; return }
        const controller = new AbortController()
        current.downloadController = controller
        current.save.disabled = current.saveAll.disabled = true
        clearSavePrompt()
        current.status.textContent = '正在准备视频…'
        try {
            const files = []
            let totalBytes = 0
            for (const record of media) {
                const blob = await fetchMediaBlob(record.mp4[0].url, controller, ['video/mp4'], maxBytes - totalBytes)
                if (destroyed || controller.signal.aborted || activePost !== id || !current.dialog.open) return
                totalBytes += blob.size
                files.push(new File([blob], `x-${id}-${record.id}.mp4`, { type: 'video/mp4' }))
            }
            if (options.video_save_method === 'system_share') {
                offerSystemShare(files, current)
                current.status.textContent = ''
            } else {
                for (const file of files) saveBlob(file, file.name, current.dialog)
                current.status.textContent = '已请求保存；若浏览器转为播放，可通过系统分享菜单保存。'
            }
        } catch (error) {
            if (activePost === id && current.dialog.open) current.status.textContent = error.message.startsWith('视频较大') ? error.message : '保存失败，请打开原文件后通过浏览器保存。'
        } finally {
            if (current.downloadController === controller) current.downloadController = null
            current.save.disabled = current.saveAll.disabled = false
        }
    }

    // Install capture before X's first request. A full pass is reserved for
    // startup, returning to a page or changing routes.
    const updates = watchXMedia({ marker, quoteSelector, mediaSelector, postId, readScript, update: updateEntries, menuPending: () => !!shareContext })
    cleanups.push(observeXMediaResponses(ingest))
    function readInitial() {
        if (destroyed) return
        if (window.__INITIAL_STATE__) ingest(window.__INITIAL_STATE__, '页面数据')
        document.querySelectorAll('script').forEach(readScript)
        updates.refresh()
    }
    listen(document, 'DOMContentLoaded', readInitial, { once: true })
    listen(window, 'pageshow', readInitial)
    listen(document, 'visibilitychange', () => { if (document.visibilityState !== 'hidden') updates.refresh() })
    cleanups.push(subscribeXRoute(pathChanged => { if (pathChanged) updates.refresh() }))
    window.__stashXVideos = {
        isOpen: () => !!panel?.dialog.open || !!imagePanel?.dialog.open || !!shareContext?.activating || saver.hasPrompt(),
        diagnostics: () => ({
            toolbarEnabled: options.enable_video_tools,
            shareEnabled: options.enable_share_menu_download,
            saveMethod: options.video_save_method,
            imageToolsEnabled: options.enable_image_tools,
            imageSaveMethod: options.image_save_method,
            imageEntries: imageEntries.size,
            postsWithImages: imagePosts.size,
            players: players(document).length,
            previews: document.querySelectorAll('[data-testid="previewInterstitial"]').length,
            identifiedPlayers: players(document).filter(player => !!resolveMediaContext(player)).length,
            entries: Array.from(entries.values()).filter(entry => entry.host.isConnected).length,
            postsWithMedia: posts.size,
            share: { ...shareDiagnostics },
            visibleMenuRoles: Array.from(document.querySelectorAll(menuSelector)).filter(visibleMenu).map(menu => menu.getAttribute('role')).slice(0, 8),
        }),
        destroy() {
            if (destroyed) return
            destroyed = true
            closePanel()
            closeImagePanel()
            clearShareRow()
            shareContext = null
            updates.destroy()
            controllers.forEach(controller => controller.abort())
            shareDownloads.clear()
            saver.destroy()
            timers.forEach(timer => clearTimeout(timer))
            cleanups.forEach(cleanup => cleanup())
            entries.forEach(entry => entry.host.remove())
            imageEntries.forEach(entry => entry.host.remove())
            entries.clear()
            imageEntries.clear()
            panel?.host.remove()
            imagePanel?.host.remove()
            posts.clear()
            imagePosts.clear()
            delete window.__stashXVideos
        },
    }
    if (document.readyState !== 'loading') readInitial()
}

const X_SCRIPT_VERSION = '20261230.1'
const LAYOUT_DIAGNOSTICS_URL = 'https://raw.githubusercontent.com/qsoyq/stash/main/script/browser/layout-diagnostics.js'
const X_SSR_TIMELINE_KEYS = /^(home|home_timeline_urt|user|user_result|user_result_by_screen_name|result|timeline(_v2)?|profile_user_originals_timeline|profile_user_replies_timeline|threaded_conversation_with_injections(_v2)?|explore_page|page_body|explore_sidebar|initial_timeline|timelines|search_by_raw_query|search_timeline|generic_timeline)$/
const X_SSR_AD_MARKERS = [
    'promotedMetadata', 'promoted_metadata', 'promoted-tweet-',
    'for_you_promoted', 'suggest_who_to_follow',
    'for_you_pinned', 'community_to_join', 'suggest_who_to_subscribe', 'premium-plus-upsell-prompt',
]

function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value)
}

function extractXPromotedPostId(entry) {
    if (!isPlainObject(entry)) return null
    const container = isPlainObject(entry.item) ? entry.item : isPlainObject(entry.content) ? entry.content : entry
    const content = isPlainObject(container.itemContent) ? container.itemContent
        : isPlainObject(container.item_content) ? container.item_content
            : isPlainObject(container.content) ? container.content : container
    const results = content.tweet_results ?? content.tweetResults
    const candidate = results?.rest_id
        ?? results?.result?.rest_id
        ?? results?.result?.tweet?.rest_id
        ?? results?.result?.legacy?.id_str
        ?? results?.result?.tweet?.legacy?.id_str
    if (typeof candidate === 'string' && /^\d+$/.test(candidate)) return candidate
    const entryId = String(entry.entry_id ?? entry.entryId ?? '')
    const match = entryId.match(/(?:^|-)promoted-tweet-(\d+)(?:-|$)/)
    return match ? match[1] : null
}

function collectXBlockedPostIds(entry, blockedPostIds) {
    const id = extractXPromotedPostId(entry)
    if (id) blockedPostIds.add(id)
    if (Array.isArray(entry?.content?.items)) {
        for (const item of entry.content.items) {
            const itemId = extractXPromotedPostId(item)
            if (itemId) blockedPostIds.add(itemId)
        }
    }
}

function filterXTimelinePayload(payload, blockedPostIds = new Set()) {
    if (!isPlainObject(payload) || !isPlainObject(payload.data)) return { changed: false, value: payload }
    const baseBlocked = ['for_you_promoted', 'suggest_who_to_follow']
    const homeBlocked = [...baseBlocked, 'for_you_pinned', 'community_to_join', 'suggest_who_to_subscribe', 'premium-plus-upsell-prompt']

    function marked(node, blocked) {
        if (!isPlainObject(node)) return false
        if (node.promotedMetadata != null || node.promoted_metadata != null) return true
        const component = node.clientEventInfo?.component ?? node.client_event_info?.component
        return typeof component === 'string' && blocked.includes(component)
    }

    function organic(entry, blocked) {
        if (!isPlainObject(entry)) return true
        const entryId = String(entry.entry_id ?? entry.entryId ?? '')
        if (entryId.startsWith('promoted-tweet-')) return false
        if (marked(entry, blocked)) return false
        const container = isPlainObject(entry.item) ? entry.item : isPlainObject(entry.content) ? entry.content : entry
        return ![container, container.itemContent, container.item_content, container.content].some(node => marked(node, blocked))
    }

    function cleanEntry(entry, blocked) {
        if (!isPlainObject(entry)) return { keep: true, changed: false, value: entry }
        if (!organic(entry, blocked)) {
            collectXBlockedPostIds(entry, blockedPostIds)
            return { keep: false, changed: true, value: null }
        }
        if (Array.isArray(entry.content?.items) && entry.content.items.length > 0) {
            const kept = []
            let changed = false
            for (const item of entry.content.items) {
                if (organic(item, blocked)) kept.push(item)
                else {
                    changed = true
                    collectXBlockedPostIds(item, blockedPostIds)
                }
            }
            if (!changed) return { keep: true, changed: false, value: entry }
            if (!kept.length) return { keep: false, changed: true, value: null }
            return { keep: true, changed: true, value: { ...entry, content: { ...entry.content, items: kept } } }
        }
        return { keep: true, changed: false, value: entry }
    }

    function cleanEntries(list, blocked) {
        const kept = []
        let changed = false
        for (const item of list) {
            const result = cleanEntry(item, blocked)
            if (result.changed) changed = true
            if (result.keep) kept.push(result.value)
        }
        return { changed, value: changed ? kept : list }
    }

    function cleanInstruction(instruction, blocked) {
        if (!isPlainObject(instruction)) return { keep: true, changed: false, value: instruction }
        const kind = instruction.type ?? instruction.__typename ?? ''
        if ((kind === 'TimelineAddEntries' || kind === '') && Array.isArray(instruction.entries)) {
            const entries = cleanEntries(instruction.entries, blocked)
            return { keep: true, changed: entries.changed, value: entries.changed ? { ...instruction, entries: entries.value } : instruction }
        }
        if (kind === 'TimelineAddToModule') {
            let current = instruction, changed = false
            for (const key of ['module_items', 'moduleItems']) {
                if (!Array.isArray(current[key]) || current[key].length === 0) continue
                const items = cleanEntries(current[key], blocked)
                if (!items.changed) continue
                if (!items.value.length) return { keep: false, changed: true, value: null }
                current = { ...current, [key]: items.value }
                changed = true
            }
            return { keep: true, changed, value: current }
        }
        if (kind === 'TimelineReplaceEntry' || kind === 'TimelinePinEntry') {
            if (!isPlainObject(instruction.entry)) return { keep: true, changed: false, value: instruction }
            const entry = cleanEntry(instruction.entry, blocked)
            if (!entry.changed) return { keep: true, changed: false, value: instruction }
            if (!entry.keep) return { keep: false, changed: true, value: null }
            return { keep: true, changed: true, value: { ...instruction, entry: entry.value } }
        }
        if (kind === 'TimelineAddToThread') {
            let current = instruction, changed = false
            for (const key of ['conversation_thread', 'conversationThread']) {
                if (!isPlainObject(current[key])) continue
                const entry = cleanEntry(current[key], blocked)
                if (!entry.changed) continue
                if (!entry.keep) return { keep: false, changed: true, value: null }
                current = { ...current, [key]: entry.value }
                changed = true
            }
            return { keep: true, changed, value: current }
        }
        return { keep: true, changed: false, value: instruction }
    }

    function cleanFeed(node, isHome) {
        const blocked = isHome ? homeBlocked : baseBlocked
        const kept = []
        let changed = false
        for (const item of node.instructions) {
            const result = cleanInstruction(item, blocked)
            if (result.changed) changed = true
            if (result.keep) kept.push(result.value)
        }
        return { changed, value: changed ? { ...node, instructions: kept } : node }
    }

    function walkTimelines(node, isHome) {
        if (Array.isArray(node)) {
            let changed = false
            const mapped = node.map(item => {
                const result = walkTimelines(item, isHome)
                if (result.changed) changed = true
                return result.value
            })
            return { changed, value: changed ? mapped : node }
        }
        if (!isPlainObject(node)) return { changed: false, value: node }
        if (Array.isArray(node.instructions)) return cleanFeed(node, isHome)
        let changed = false
        let copy = null
        for (const [key, value] of Object.entries(node)) {
            if (!X_SSR_TIMELINE_KEYS.test(key)) continue
            const result = walkTimelines(value, key === 'home_timeline_urt' || isHome)
            if (result.changed) {
                if (!copy) copy = { ...node }
                copy[key] = result.value
                changed = true
            }
        }
        return { changed, value: changed ? copy : node }
    }

    const data = walkTimelines(payload.data, false)
    return { changed: data.changed, value: data.changed ? { ...payload, data: data.value } : payload }
}

function filterXSSRPayload(node, blockedPostIds = new Set()) {
    if (Array.isArray(node)) {
        let changed = false
        const mapped = node.map(item => {
            const result = filterXSSRPayload(item, blockedPostIds)
            if (result.changed) changed = true
            return result.value
        })
        return { changed, value: changed ? mapped : node }
    }
    if (!isPlainObject(node)) return { changed: false, value: node }
    if (isPlainObject(node.data)) return filterXTimelinePayload(node, blockedPostIds)
    if (isPlainObject(node.result)) {
        const value = node.result.value
        if (isPlainObject(value) && isPlainObject(value.data)) {
            const filtered = filterXTimelinePayload(value, blockedPostIds)
            if (filtered.changed) {
                return { changed: true, value: { ...node, result: { ...node.result, value: filtered.value } } }
            }
        } else if (typeof value === 'string' && hasXSSRAdCandidate(value)) {
            try {
                const parsed = JSON.parse(value)
                const filtered = filterXSSRPayload(parsed, blockedPostIds)
                if (filtered.changed) {
                    return { changed: true, value: { ...node, result: { ...node.result, value: JSON.stringify(filtered.value) } } }
                }
            } catch (_) { /* Leave non-JSON string payloads untouched. */ }
        }
    }
    return { changed: false, value: node }
}

function escapeInlineScriptJSON(text) {
    return text
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
}

function findDoubleQuotedStrings(text) {
    const ranges = []
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]
        if (ch === '/' && text[i + 1] === '/') {
            const end = text.indexOf('\n', i + 2)
            if (end < 0) break
            i = end
        } else if (ch === '/' && text[i + 1] === '*') {
            const end = text.indexOf('*/', i + 2)
            if (end < 0) break
            i = end + 1
        } else if (ch === "'") {
            for (i++; i < text.length; i++) {
                if (text[i] === '\\') i++
                else if (text[i] === "'" || text[i] === '\n' || text[i] === '\r') break
            }
        } else if (ch === '"') {
            const start = i
            for (i++; i < text.length; i++) {
                if (text[i] === '\\') i++
                else if (text[i] === '\n' || text[i] === '\r') break
                else if (text[i] === '"') {
                    ranges.push([start, i + 1])
                    break
                }
            }
        }
    }
    return ranges
}

function hasXSSRAdCandidate(text) {
    return text.includes('instructions') && X_SSR_AD_MARKERS.some(marker => text.includes(marker))
}

function cleanXSSRScripts(document) {
    const blockedPostIds = new Set()
    for (const script of document.querySelectorAll('script')) {
        if (script.hasAttribute('src') || script.matches('[data-stash-x-video], [data-stash-x-layout], [data-layout-config]')) continue
        const text = script.textContent || ''
        if (!text || text.length > 4 * 1024 * 1024 || !hasXSSRAdCandidate(text)) continue
        const trimmed = text.trim()
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                const parsed = JSON.parse(trimmed)
                const filtered = filterXSSRPayload(parsed, blockedPostIds)
                if (filtered.changed) script.textContent = escapeInlineScriptJSON(JSON.stringify(filtered.value))
                continue
            } catch (_) { /* Serialized SSR hydration wraps JSON inside JS statements. */ }
        }
        const replacements = []
        for (const [start, end] of findDoubleQuotedStrings(text)) {
            const raw = text.slice(start, end)
            if (!hasXSSRAdCandidate(raw)) continue
            try {
                const decoded = JSON.parse(raw)
                const decodedTrimmed = typeof decoded === 'string' ? decoded.trim() : ''
                if (!decodedTrimmed.startsWith('{') && !decodedTrimmed.startsWith('[')) continue
                const parsed = JSON.parse(decodedTrimmed)
                const filtered = filterXSSRPayload(parsed, blockedPostIds)
                if (filtered.changed) {
                    replacements.push([start, end, escapeInlineScriptJSON(JSON.stringify(JSON.stringify(filtered.value)))])
                }
            } catch (_) { /* Leave unrelated or malformed string literals untouched. */ }
        }
        if (replacements.length) {
            let output = ''
            let cursor = 0
            for (const [start, end, next] of replacements) {
                output += text.slice(cursor, start) + next
                cursor = end
            }
            script.textContent = output + text.slice(cursor)
        }
    }
    return Array.from(blockedPostIds).slice(0, 100)
}

async function loadLayoutDiagnosticsSource() {
    try {
        const result = await get({ url: LAYOUT_DIAGNOSTICS_URL, timeout: 5 })
        const status = result.response?.status ?? result.response?.statusCode
        if (status >= 200 && status < 300 && typeof result.data === 'string' && result.data.includes('function startLayoutDiagnostics')) {
            return result.data
        }
        echo('[Warn] 布局诊断响应无效')
    } catch (_) {
        echo('[Warn] 布局诊断下载失败')
    }
    return null
}

function addDiagnosticFailureNotice(document, container) {
    const notice = document.createElement('script')
    notice.textContent = "(function(){var b=document.createElement('button');b.textContent='诊断工具加载失败（点击关闭）';b.style.cssText='position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom) + 76px);z-index:2147483647;background:#b33;color:white;padding:8px';b.onclick=function(){b.remove()};document.body.appendChild(b)})();"
    container.appendChild(notice)
}

function splitXOptions(options) {
    const { enable_layout_diagnostics, enable_video_tools, close_video_panel_on_safari_open, enable_share_menu_download,
        video_save_method, enable_image_tools, image_save_method, ...layout } = options
    const media = { enable_video_tools, close_video_panel_on_safari_open, enable_share_menu_download,
        video_save_method, enable_image_tools, image_save_method }
    // Keep the existing Stash keys while sharing each control across both layouts.
    layout.hide_bottom_grok ??= layout.hide_nav_grok
    layout.hide_desktop_sidebar ??= layout.hide_bottom_bar
    layout.hide_desktop_sidebar_on_scroll ??= layout.hide_bottom_bar_on_scroll
    layout.hide_desktop_post_button ??= layout.hide_floating_post_button
    const useLayout = Object.values(layout).includes(true)
    const useMedia = enable_video_tools || enable_share_menu_download || enable_image_tools
    if (!useLayout && !useMedia && !enable_layout_diagnostics) return null
    return {
        layout: useLayout ? layout : null,
        media: useMedia ? media : null,
        diagnostics: enable_layout_diagnostics ? Object.fromEntries(Object.entries(options)
            .filter(([, value]) => typeof value === 'boolean' || Number.isFinite(value))) : null,
    }
}

// Page functions cannot close over Stash globals. Only pass validated data and
// explicit helpers, keeping the delivered script self-contained.
function pageCall(entrypoint, settings, helpers) {
    const dependencies = Object.entries(helpers).map(([name, fn]) => `${name}: ${fn.toString()}`)
    return `(${entrypoint.toString()})(${JSON.stringify(settings)}, {${dependencies.join(', ')}});`.replace(/<\/script/gi, '<\\/script')
}

function injectMedia(document, media) {
    const video = document.createElement('script')
    video.setAttribute('data-stash-x-video', 'bootstrap')
    const bootstrap = pageCall(startVideoTools, media, {
        subscribeXRoute, createXMediaStore, observeXMediaResponses, createXMediaContext, watchXMedia, createXMediaSaver,
    })
    video.textContent = `window.__stashXVideoStatus={version:"${X_SCRIPT_VERSION}",phase:"starting"};
        try { ${bootstrap} window.__stashXVideoStatus.phase="ready" }
        catch(e) { window.__stashXVideoStatus.phase="error"; window.__stashXVideoStatus.errorName=e.name }`
    const head = document.head || document.documentElement
    const firstScript = head.querySelector('script')
    if (firstScript) firstScript.before(video)
    else head.appendChild(video)
}

function removeAds(document, features, diagnosticSource = null) {
    if (!features) return false
    const container = document.body || document.documentElement
    const navigation = getXNavigationSelectors()
    const blockedPostIds = features.layout?.block_ads_and_recommendations ? cleanXSSRScripts(document) : []
    if (features.media) injectMedia(document, features.media)
    if (features.diagnostics && !diagnosticSource) {
        addDiagnosticFailureNotice(document, container)
    } else if (features.diagnostics) {
        const diagnostic = document.createElement('script')
        diagnostic.textContent = diagnosticSource.replace(/<\/script/gi, '<\\/script')
        diagnostic.setAttribute('data-layout-config', JSON.stringify({
            site: 'x',
            scriptVersion: X_SCRIPT_VERSION,
            hiddenClass: 'x-ad-hidden',
            publicRoutes: ['/home', '/explore'],
            targets: {
                topNav: navigation.topNav,
                timelineTabs: navigation.timelineTabs,
                classicTabs: navigation.classicTabs,
                classicComposer: navigation.classicComposer,
                banner: "header[role='banner']",
                primaryColumn: navigation.primaryColumn,
                sidebarColumn: navigation.sidebarColumn,
                bottomBar: navigation.bottomBar,
                bottomCurrent: navigation.mobileBottomBar + " a[aria-current='page']",
                bottomHighlight: navigation.mobileBottomBar + " > span[aria-hidden='true'].absolute.inset-1 > span",
                bottomGrok: "nav a[href='/i/grok']:not(header a), [data-testid='BottomBar'] a[href='/i/grok']",
                navNotifications: "a[data-testid='AppTabBar_Notifications_Link'], :is(nav, [data-testid='BottomBar']) a[href='/notifications']",
                navMessages: "a[data-testid='AppTabBar_DirectMessage_Link'], :is(nav, [data-testid='BottomBar']) a[href='/messages'], :is(nav, [data-testid='BottomBar']) a[href^='/i/chat']",
            },
            settings: features.diagnostics,
        }))
        container.appendChild(diagnostic)
    }
    if (features.layout) {
        const script = document.createElement('script')
        script.setAttribute('data-stash-x-layout', X_SCRIPT_VERSION)
        script.textContent = pageCall(removeAdsCode, { options: features.layout, navigation, blockedPostIds }, { subscribeXRoute, nextScrollState })
        container.appendChild(script)
    }
    return true
}

function serializeDocument(document) {
    // outerHTML alone drops the doctype and can switch the page into quirks mode.
    const doctype = document.doctype
    const declaration = doctype ? `<!DOCTYPE ${doctype.name}${doctype.publicId ? ` PUBLIC "${doctype.publicId}"` : ''}${doctype.systemId ? `${doctype.publicId ? '' : ' SYSTEM'} "${doctype.systemId}"` : ''}>` : ''
    return declaration + document.documentElement.outerHTML
}

async function main() {
    if (!/^https:\/\/x\.com\//.test($request.url)) return {}
    const type = Object.entries($response.headers || {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1]
    if (typeof type !== 'string' || !/^\s*text\/html\s*(?:;|$)/i.test(type)) return {}
    const features = splitXOptions(getXOptions(typeof $argument === 'undefined' ? undefined : $argument))
    if (!features) return {}
    const body = getScriptResponseBody()
    if (!body) return {}
    const document = new DOMParser().parseFromString(body, 'text/html')
    const diagnosticSource = features.diagnostics ? await loadLayoutDiagnosticsSource() : null
    removeAds(document, features, diagnosticSource)
    return { body: serializeDocument(document) }
}

// A failure in $done itself must never trigger another completion.
if (getScriptType() === 'response') {
    return main().then(result => $done(result), error => {
        echo('[Error] HTML 处理失败', error instanceof TypeError ? 'TypeError' : 'Error')
        $done({})
    })
}
$done({})
