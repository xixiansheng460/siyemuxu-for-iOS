//=============================================================================
// ios-fit.js —— iPhone / iPad 屏幕适配
// 把游戏画面按等比缩放后的尺寸水平垂直居中（多余区域留黑边）。
// RPGMV 的触控坐标换算使用 canvas.offsetLeft / offsetTop，
// 所以直接设置 style.left / style.top 即可保证点击位置仍然正确。
//=============================================================================
(function () {
    'use strict';

    function gameCanvas() {
        return document.getElementById('GameCanvas') || document.querySelector('canvas');
    }

    function centerElement(el, cssW, cssH) {
        if (!el) return;
        var left = Math.max(0, Math.round((window.innerWidth - cssW) / 2));
        var top = Math.max(0, Math.round((window.innerHeight - cssH) / 2));
        el.style.left = left + 'px';
        el.style.top = top + 'px';
    }

    function fit() {
        var canvas = gameCanvas();
        if (!canvas) return;
        var cssW = canvas.offsetWidth;
        var cssH = canvas.offsetHeight;
        if (!cssW || !cssH) return;

        centerElement(canvas, cssW, cssH);

        var video = document.getElementById('GameVideo');
        if (video) {
            video.style.width = cssW + 'px';
            video.style.height = cssH + 'px';
            centerElement(video, cssW, cssH);
        }
    }

    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);

    function hook() {
        if (typeof Graphics === 'undefined') return false;
        if (Graphics._updateCanvasFitHooked) return true;
        var orig = Graphics._updateCanvas;
        Graphics._updateCanvas = function () {
            orig.apply(this, arguments);
            fit();
        };
        Graphics._updateCanvasFitHooked = true;
        fit();
        setTimeout(fit, 300);
        return true;
    }

    if (!hook()) {
        var timer = setInterval(function () {
            if (hook()) clearInterval(timer);
        }, 100);
    }
})();
