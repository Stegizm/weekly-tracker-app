/* =========================================================
   theme.js — Açık/koyu/sistem tema ve mantar dokusu arka planı
   ========================================================= */
window.DT = window.DT || {};

(function () {
    'use strict';

    const mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function resolve() {
        const mode = (DT.state.settings && DT.state.settings.theme) || 'system';
        if (mode === 'light' || mode === 'dark') return mode;
        return (mql && mql.matches) ? 'dark' : 'light';
    }

    function apply() {
        const theme = resolve();
        document.documentElement.setAttribute('data-theme', theme);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', theme === 'dark' ? '#141218' : '#6750A4');
    }

    function toggleLightDark() {
        const current = resolve();
        const next = current === 'dark' ? 'light' : 'dark';
        DT.state.settings.theme = next;
        apply();
        if (DT.Store) DT.changed();
    }

    if (mql) {
        const handler = function () {
            if ((DT.state.settings.theme || 'system') === 'system') apply();
        };
        if (mql.addEventListener) mql.addEventListener('change', handler);
        else if (mql.addListener) mql.addListener(handler);
    }

    /* --------------------------- Mantar dokusu (SVG, çevrimdışı) --------------------------- */
    let corkCache = null;
    const CORK_TILE = 900;

    function corkTextureURL() {
        if (corkCache) return corkCache;
        const s = CORK_TILE;
        function filter(id, freq, oct, seed, matrix) {
            return '<filter id="' + id + '" filterUnits="userSpaceOnUse" x="0" y="0" width="' + s + '" height="' + s + '" color-interpolation-filters="sRGB">' +
                '<feTurbulence type="fractalNoise" baseFrequency="' + freq + '" numOctaves="' + oct + '" seed="' + seed + '" stitchTiles="stitch"/>' +
                '<feColorMatrix type="matrix" values="' + matrix + '"/></filter>';
        }
        function layer(id) { return '<rect width="' + s + '" height="' + s + '" filter="url(#' + id + ')"/>'; }
        const svg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '">' +
            '<defs>' +
            filter('m1', '0.004 0.006', 3, 11, '0 0 0 0 0.72  0 0 0 0 0.56  0 0 0 0 0.36  0.45 0 0 0 -0.18') +
            filter('g1', '0.320 0.320', 2, 5, '0 0 0 0 0.66  0 0 0 0 0.50  0 0 0 0 0.32  2.8 0 0 0 -1.52') +
            filter('g2', '0.280 0.280', 2, 9, '0 0 0 0 0.99  0 0 0 0 0.91  0 0 0 0 0.76  2.8 0 0 0 -1.52') +
            filter('g3', '0.900 0.900', 2, 3, '0 0 0 0 0.62  0 0 0 0 0.46  0 0 0 0 0.28  0.8 0 0 0 -0.34') +
            '</defs>' +
            '<rect width="' + s + '" height="' + s + '" fill="#dec6a0"/>' +
            layer('m1') + layer('g1') + layer('g2') + layer('g3') +
            '</svg>';
        corkCache = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
        return corkCache;
    }

    function applyBackground(el) {
        if (!el) return;
        const custom = DT.state.settings.background;
        if (custom) {
            el.style.backgroundImage = 'url("' + custom + '")';
            el.style.backgroundSize = 'cover';
            el.style.backgroundPosition = 'center';
            el.style.backgroundRepeat = 'no-repeat';
            el.style.backgroundColor = '#dec6a0';
        } else {
            el.style.backgroundImage = corkTextureURL();
            el.style.backgroundSize = CORK_TILE + 'px ' + CORK_TILE + 'px';
            el.style.backgroundPosition = '0 0';
            el.style.backgroundRepeat = 'repeat';
            el.style.backgroundColor = '#dec6a0';
        }
    }

    DT.Theme = {
        apply: apply,
        resolve: resolve,
        toggleLightDark: toggleLightDark,
        corkTextureURL: corkTextureURL,
        applyBackground: applyBackground
    };
})();
