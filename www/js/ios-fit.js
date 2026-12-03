//=============================================================================
// ios-fit.js —— iPhone / iPad 等比适配
// 游戏逻辑分辨率固定为 816×624，这里按窗口等比缩放并居中；
// GameCanvas、UpperCanvas、GameVideo 三层使用同一 CSS 尺寸和偏移量，
// 避免 RPGMV 自身居中逻辑在 WKWebView 中造成层级错位或比例失真。
//=============================================================================
(function () {
    'use strict';

    var FALLBACK_WIDTH = 816;
    var FALLBACK_HEIGHT = 624;

    function logicalSize() {
        var width = FALLBACK_WIDTH;
        var height = FALLBACK_HEIGHT;
        if (typeof Graphics !== 'undefined' && Graphics.boxWidth && Graphics.boxHeight) {
            width = Graphics.boxWidth;
            height = Graphics.boxHeight;
        }
        return { width: width, height: height };
    }

    function layers() {
        return [
            document.getElementById('GameCanvas'),
            document.getElementById('UpperCanvas'),
            document.getElementById('GameVideo')
        ].filter(Boolean);
    }

    function fit() {
        var logical = logicalSize();
        var viewWidth = window.innerWidth || document.documentElement.clientWidth;
        var viewHeight = window.innerHeight || document.documentElement.clientHeight;
        var scale = Math.min(viewWidth / logical.width, viewHeight / logical.height);
        var cssWidth = Math.round(logical.width * scale);
        var cssHeight = Math.round(logical.height * scale);
        var left = Math.max(0, Math.round((viewWidth - cssWidth) / 2));
        var top = Math.max(0, Math.round((viewHeight - cssHeight) / 2));

        if (typeof Graphics !== 'undefined') {
            Graphics._realScale = scale;
        }

        layers().forEach(function (element) {
            element.style.position = 'absolute';
            element.style.margin = '0';
            element.style.left = left + 'px';
            element.style.top = top + 'px';
            element.style.width = cssWidth + 'px';
            element.style.height = cssHeight + 'px';
        });

        document.body.style.margin = '0';
        document.body.style.overflow = 'hidden';
        document.body.style.background = '#000';
    }

    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);

    function hook() {
        if (typeof Graphics === 'undefined') return false;
        if (Graphics._updateCanvasFitHooked) return true;

        var originalUpdateCanvas = Graphics._updateCanvas;
        Graphics._updateCanvas = function () {
            originalUpdateCanvas.apply(this, arguments);
            fit();
        };
        Graphics._updateCanvasFitHooked = true;

        fit();
        setTimeout(fit, 300);
        setTimeout(fit, 1000);
        return true;
    }

    if (!hook()) {
        var timer = setInterval(function () {
            if (hook()) clearInterval(timer);
        }, 100);
    }
})();
