//=============================================================================
// ios-buttons.js —— 《四叶苜蓿-第二章》iOS 虚拟按键覆盖层
// 规格：素材资源/虚拟按键布局规格/虚拟按键布局规格.md、按键布局_816x624.json
//
// 实现要点：
// 1. 按钮 position: fixed，相对 WebView 视口（innerWidth/innerHeight）定位，不绑定画布。
// 2. 尺寸 / 缩放：bw = floor(图片宽 × 100/100 × 0.8)，bh 同理；opacity = 200/255；
//    边距 24。iPhone 横屏额外避开安全区（刘海 / 圆角 / Home 指示条）。
// 3. 与 RPG Maker MV 触摸操作共存：
//    - 按钮上的 touch / pointer / mouse 事件在按钮层被 swallow，不冒泡到 document 的 TouchInput；
//    - 同时给 TouchInput 加一层过滤：按钮上的手指不计入「多指取消 / 双指取消」判断，
//      因此可以一只手按方向，另一只手正常点按 / 拖动游戏画面与菜单。
// 4. 多点触控：每个触点按 identifier 独立跟踪，可同时按住方向 + A 等组合。
// 5. 方向盘：4 方向 + 中心 3×3 区域按住 / 拖动时按角度吸附到 45° 的倍数（八方向），
//    TZ6 跟随底盘在拖动期间显示在手指下方。
// 6. TZ1 切换 window.TZButtonVisible；其余 12 键在 TZButtonVisible 为真时隐藏。
//=============================================================================
(function () {
    'use strict';

    var IMG_DIR = 'img/virtual_buttons/';
    var ZOOM = 0.8;                 // 插件 mobile = 80
    var MARGIN = 24;                // 插件公式中的 24px 边距
    var STRAIGHT_DEGREE = 45;       // 八方向吸附步长
    var DEAD_ZONE = 12;             // 方向盘中心死区（避免中心微小抖动误触方向）
    var KNOB_SIZE = 48;             // TZ6: 60 × 0.8

    // 方向扇区：角度以正上方为 0°，顺时针；索引 = round(角度 / 45) % 8
    var DIR_SECTORS = [
        ['up'],
        ['up', 'right'],
        ['right'],
        ['right', 'down'],
        ['down'],
        ['down', 'left'],
        ['left'],
        ['left', 'up']
    ];

    // 按键定义：iw/ih 为切图原始像素；pos 返回 [x, y]，s 为安全区 {top,right,bottom,left}
    var DEFS = [
        {
            id: 'Button_Visible_Control', img: 'TZ1.png', iw: 120, ih: 30, type: 'toggle',
            pos: function (w, h, bw, bh, s) { return [s.left, s.top]; }
        },
        {
            id: 'A', img: 'TZ3.png', iw: 120, ih: 30, type: 'key', keys: ['A', 'ok'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw - MARGIN, s.top + bh * 1.4]; }
        },
        {
            id: 'pageup', img: 'TZ4.png', iw: 120, ih: 30, type: 'key', keys: ['pageup'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw - MARGIN, s.top + bh * 2 * 1.4]; }
        },
        {
            id: 'pagedown', img: 'TZ5.png', iw: 120, ih: 30, type: 'key', keys: ['pagedown'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw - MARGIN, s.top + bh * 3 * 1.4]; }
        },
        {
            id: 'move4', img: 'TZ-Left.png', iw: 76, ih: 76, type: 'pad',
            pos: function (w, h, bw, bh, s) { return [s.left, h - s.bottom - bh * 2]; }
        },
        {
            id: 'move5', img: 'TZ-Center.png', iw: 76, ih: 76, type: 'pad',
            pos: function (w, h, bw, bh, s) { return [s.left + bw, h - s.bottom - bh * 2]; }
        },
        {
            id: 'move6', img: 'TZ-Right.png', iw: 76, ih: 76, type: 'pad',
            pos: function (w, h, bw, bh, s) { return [s.left + bw * 2, h - s.bottom - bh * 2]; }
        },
        {
            id: 'move8', img: 'TZ-Up.png', iw: 76, ih: 76, type: 'pad',
            pos: function (w, h, bw, bh, s) { return [s.left + bw, h - s.bottom - bh * 3]; }
        },
        {
            id: 'move2', img: 'TZ-Down.png', iw: 76, ih: 76, type: 'pad',
            pos: function (w, h, bw, bh, s) { return [s.left + bw, h - s.bottom - bh]; }
        },
        {
            id: 'ctrl', img: 'TZ7.png', iw: 76, ih: 76, type: 'key', keys: ['control'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw * 2 - MARGIN, h - s.bottom - bh * 3]; }
        },
        {
            id: 'shift', img: 'TZ8.png', iw: 76, ih: 76, type: 'key', keys: ['shift'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw * 3 - MARGIN, h - s.bottom - bh * 2]; }
        },
        {
            id: 'ok', img: 'TZ9.png', iw: 76, ih: 76, type: 'key', keys: ['ok'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw * 2 - MARGIN, h - s.bottom - bh]; }
        },
        {
            id: 'cancel', img: 'TZ10.png', iw: 76, ih: 76, type: 'key', keys: ['escape'],
            pos: function (w, h, bw, bh, s) { return [w - s.right - bw - MARGIN, h - s.bottom - bh * 2]; }
        }
    ];

    var items = [];
    var knob = null;
    var padCenter = { x: 0, y: 0 };
    var padTouchId = null;
    var padMouseActive = false;
    var padCurrentDirs = [];
    var resetters = [];
    var keyCounts = Object.create(null);
    var lastTouchTime = 0;

    // 按钮上正在按住的触点（用于 TouchInput 过滤，避免按钮手指被当成第二指）
    var buttonTouchIds = Object.create(null);
    var buttonTouchCount = 0;

    //-------------------------------------------------------------------------
    // 工具函数
    //-------------------------------------------------------------------------
    function roundPx(value) {
        return Math.round(value * 1000) / 1000;
    }

    function swallow(event) {
        if (event.cancelable !== false && event.preventDefault) {
            event.preventDefault();
        }
        if (event.stopPropagation) {
            event.stopPropagation();
        }
    }

    function on(el, type, handler, options) {
        el.addEventListener(type, handler, options === undefined ? false : options);
    }

    function markButtonTouch(touch) {
        if (!touch) return;
        var id = touch.identifier;
        if (buttonTouchIds[id] !== true) {
            buttonTouchIds[id] = true;
            buttonTouchCount++;
        }
    }

    function unmarkButtonTouch(touch) {
        if (!touch) return;
        var id = touch.identifier;
        if (buttonTouchIds[id] === true) {
            delete buttonTouchIds[id];
            buttonTouchCount--;
        }
    }

    function clearButtonTouches() {
        buttonTouchIds = Object.create(null);
        buttonTouchCount = 0;
        padTouchId = null;
    }

    function filterTouchList(list) {
        var out = [];
        if (!list) return out;
        for (var i = 0; i < list.length; i++) {
            var touch = list[i];
            if (buttonTouchIds[touch.identifier] !== true) {
                out.push(touch);
            }
        }
        return out;
    }

    //-------------------------------------------------------------------------
    // RPG Maker MV Input 状态管理（与 QJ-Button 插件一致：直接写 Input._currentState）
    //-------------------------------------------------------------------------
    function inputState() {
        if (typeof Input === 'undefined') return null;
        if (!Input._currentState) Input._currentState = {};
        return Input._currentState;
    }

    function pressKeys(keys) {
        var state = inputState();
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            keyCounts[key] = (keyCounts[key] || 0) + 1;
            if (state) state[key] = true;
        }
    }

    function releaseKeys(keys) {
        var state = inputState();
        for (var i = 0; i < keys.length; i++) {
            var key = keys[i];
            if (!keyCounts[key]) continue;
            keyCounts[key]--;
            if (keyCounts[key] <= 0) {
                delete keyCounts[key];
                if (state) state[key] = false;
            }
        }
    }

    function releaseAllKeys() {
        var state = inputState();
        if (state) {
            for (var key in keyCounts) {
                if (Object.prototype.hasOwnProperty.call(keyCounts, key)) {
                    state[key] = false;
                }
            }
        }
        keyCounts = Object.create(null);
        padCurrentDirs = [];
    }

    function releaseEverything() {
        for (var i = 0; i < resetters.length; i++) {
            resetters[i]();
        }
        releaseAllKeys();
        clearButtonTouches();
        padMouseActive = false;
        hideKnob();
    }

    //-------------------------------------------------------------------------
    // 安全区测量（iPhone 横屏刘海 / 圆角 / Home 指示条；iPad 通常为 0 或底部 20）
    //-------------------------------------------------------------------------
    var safeArea = { top: 0, right: 0, bottom: 0, left: 0 };

    function measureSafeArea() {
        var probe = document.createElement('div');
        probe.style.cssText =
            'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
            'padding-top:env(safe-area-inset-top);' +
            'padding-right:env(safe-area-inset-right);' +
            'padding-bottom:env(safe-area-inset-bottom);' +
            'padding-left:env(safe-area-inset-left);';
        document.body.appendChild(probe);
        var computed = window.getComputedStyle(probe);
        safeArea.top = parseFloat(computed.paddingTop) || 0;
        safeArea.right = parseFloat(computed.paddingRight) || 0;
        safeArea.bottom = parseFloat(computed.paddingBottom) || 0;
        safeArea.left = parseFloat(computed.paddingLeft) || 0;
        document.body.removeChild(probe);
    }

    //-------------------------------------------------------------------------
    // 布局：严格按规格公式 + 安全区偏移
    //-------------------------------------------------------------------------
    function layout() {
        var viewWidth = window.innerWidth || document.documentElement.clientWidth || 0;
        var viewHeight = window.innerHeight || document.documentElement.clientHeight || 0;
        if (viewWidth <= 0 || viewHeight <= 0) return;

        measureSafeArea();

        var centerItem = null;
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var def = item.def;
            var bw = Math.floor(def.iw * ZOOM);
            var bh = Math.floor(def.ih * ZOOM);
            var xy = def.pos(viewWidth, viewHeight, bw, bh, safeArea);
            var x = roundPx(xy[0]);
            var y = roundPx(xy[1]);
            item.bw = bw;
            item.bh = bh;
            item.x = x;
            item.y = y;
            var st = item.el.style;
            st.left = x + 'px';
            st.top = y + 'px';
            st.width = bw + 'px';
            st.height = bh + 'px';
            if (def.id === 'move5') centerItem = item;
        }

        if (centerItem) {
            padCenter.x = centerItem.x + centerItem.bw / 2;
            padCenter.y = centerItem.y + centerItem.bh / 2;
        }
    }

    //-------------------------------------------------------------------------
    // 显隐总开关
    //-------------------------------------------------------------------------
    function applyVisibility() {
        // 规格：其余 12 键 switchScript = "!window['TZButtonVisible']"
        var othersVisible = !window.TZButtonVisible;
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            if (item.def.type === 'toggle') continue;
            if (othersVisible) {
                item.el.classList.remove('tzv-hidden');
            } else {
                item.el.classList.add('tzv-hidden');
            }
        }
        if (!othersVisible) {
            releaseEverything();
        }
    }

    function toggleVisibility() {
        window.TZButtonVisible = !window.TZButtonVisible;
        applyVisibility();
        if (!window.TZButtonVisible) {
            layout();
        }
    }

    //-------------------------------------------------------------------------
    // TZ6 跟随底盘
    //-------------------------------------------------------------------------
    function showKnobAt(clientX, clientY) {
        if (!knob) return;
        knob.style.left = roundPx(clientX - KNOB_SIZE / 2) + 'px';
        knob.style.top = roundPx(clientY - KNOB_SIZE / 2) + 'px';
        knob.style.display = 'block';
    }

    function hideKnob() {
        if (knob) knob.style.display = 'none';
    }

    //-------------------------------------------------------------------------
    // 方向盘：按下 / 拖动按角度吸附 8 方向
    //-------------------------------------------------------------------------
    function setPadDirs(nextDirs) {
        var i;
        for (i = 0; i < padCurrentDirs.length; i++) {
            if (nextDirs.indexOf(padCurrentDirs[i]) < 0) {
                releaseKeys([padCurrentDirs[i]]);
            }
        }
        for (i = 0; i < nextDirs.length; i++) {
            if (padCurrentDirs.indexOf(nextDirs[i]) < 0) {
                pressKeys([nextDirs[i]]);
            }
        }
        padCurrentDirs = nextDirs.slice();
    }

    function handlePadPoint(clientX, clientY) {
        var dx = clientX - padCenter.x;
        var dy = clientY - padCenter.y;
        var distance = Math.sqrt(dx * dx + dy * dy);
        var dirs = [];
        if (distance >= DEAD_ZONE) {
            // 0° = 正上方，顺时针 0..360
            var degrees = Math.atan2(dx, -dy) * 180 / Math.PI;
            if (degrees < 0) degrees += 360;
            var sector = Math.round(degrees / STRAIGHT_DEGREE) % 8;
            dirs = DIR_SECTORS[sector];
        }
        setPadDirs(dirs);
        showKnobAt(clientX, clientY);
    }

    function endPadTouch() {
        padTouchId = null;
        padMouseActive = false;
        setPadDirs([]);
        hideKnob();
    }

    function bindPad(item) {
        var el = item.el;

        on(el, 'touchstart', function (e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                markButtonTouch(touch);
                if (padTouchId === null) {
                    padTouchId = touch.identifier;
                    handlePadPoint(touch.clientX, touch.clientY);
                }
            }
        }, { passive: false });

        on(el, 'touchmove', function (e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                if (touch.identifier === padTouchId) {
                    handlePadPoint(touch.clientX, touch.clientY);
                }
            }
        }, { passive: false });

        function padTouchEnd(e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                unmarkButtonTouch(touch);
                if (touch.identifier === padTouchId) {
                    endPadTouch();
                }
            }
        }
        on(el, 'touchend', padTouchEnd, { passive: false });
        on(el, 'touchcancel', padTouchEnd, { passive: false });

        // 拖出按钮后仍继续接收 touchmove（touch 事件天然保持原目标，这里无需额外捕获）

        // 触屏之外的指针事件只拦截冒泡，避免触发 TouchInput 的 pointerdown
        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
            on(el, type, function (e) { e.stopPropagation(); }, false);
        });

        // 桌面鼠标兜底（方便在电脑浏览器里预览；iOS 上 preventDefault 后不会走到这里）
        on(el, 'mousedown', function (e) {
            if (e.button !== 0) return;
            swallow(e);
            if (Date.now() - lastTouchTime < 800) return;
            padMouseActive = true;
            handlePadPoint(e.clientX, e.clientY);
        }, false);

        resetters.push(function () {
            if (padTouchId !== null) {
                padTouchId = null;
            }
            padMouseActive = false;
            hideKnob();
        });
    }

    // 方向盘鼠标拖动（全局只挂一次监听）
    function bindPadMouseMove() {
        on(window, 'mousemove', function (e) {
            if (!padMouseActive) return;
            if (Date.now() - lastTouchTime < 800) return;
            if (e.cancelable) e.preventDefault();
            handlePadPoint(e.clientX, e.clientY);
        }, false);
        on(window, 'mouseup', function () {
            if (!padMouseActive) return;
            endPadTouch();
        }, false);
    }

    //-------------------------------------------------------------------------
    // 普通按键（A / PAGEUP / PAGEDOWN / CTRL / SHIFT / OK / CANCEL）
    //-------------------------------------------------------------------------
    function bindKey(item) {
        var el = item.el;
        var keys = item.def.keys;
        var activeTouches = Object.create(null);
        var mouseDown = false;
        var isDown = false;

        function update() {
            var shouldDown = mouseDown || Object.keys(activeTouches).length > 0;
            if (shouldDown && !isDown) {
                isDown = true;
                pressKeys(keys);
            } else if (!shouldDown && isDown) {
                isDown = false;
                releaseKeys(keys);
            }
        }

        on(el, 'touchstart', function (e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                markButtonTouch(touch);
                activeTouches[touch.identifier] = true;
            }
            update();
        }, { passive: false });

        function touchEnd(e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                unmarkButtonTouch(touch);
                delete activeTouches[touch.identifier];
            }
            update();
        }
        on(el, 'touchend', touchEnd, { passive: false });
        on(el, 'touchcancel', touchEnd, { passive: false });

        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
            on(el, type, function (e) { e.stopPropagation(); }, false);
        });

        on(el, 'mousedown', function (e) {
            if (e.button !== 0) return;
            swallow(e);
            if (Date.now() - lastTouchTime < 800) return;
            mouseDown = true;
            update();
            var onUp = function () {
                window.removeEventListener('mouseup', onUp);
                mouseDown = false;
                update();
            };
            window.addEventListener('mouseup', onUp);
        }, false);

        resetters.push(function () {
            activeTouches = Object.create(null);
            mouseDown = false;
            isDown = false;
        });
    }

    //-------------------------------------------------------------------------
    // TZ1：显示 / 隐藏其余按键
    //-------------------------------------------------------------------------
    function bindToggle(item) {
        var el = item.el;
        var touchActive = Object.create(null);

        on(el, 'touchstart', function (e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                markButtonTouch(touch);
                if (touchActive[touch.identifier]) continue;
                touchActive[touch.identifier] = true;
                toggleVisibility();
            }
        }, { passive: false });

        function touchEnd(e) {
            lastTouchTime = Date.now();
            swallow(e);
            var touches = e.changedTouches;
            for (var i = 0; i < touches.length; i++) {
                var touch = touches[i];
                unmarkButtonTouch(touch);
                delete touchActive[touch.identifier];
            }
        }
        on(el, 'touchend', touchEnd, { passive: false });
        on(el, 'touchcancel', touchEnd, { passive: false });

        ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
            on(el, type, function (e) { e.stopPropagation(); }, false);
        });

        on(el, 'mousedown', function (e) {
            if (e.button !== 0) return;
            swallow(e);
            if (Date.now() - lastTouchTime < 800) return;
            toggleVisibility();
        }, false);

        resetters.push(function () {
            touchActive = Object.create(null);
        });
    }

    //-------------------------------------------------------------------------
    // 与 RPG Maker MV TouchInput 共存：过滤按钮触点
    // 按钮上的 touchstart 已在按钮层 stopPropagation，正常不会到达 document；
    // 但 event.touches 仍会包含按钮上的手指，所以需要让 TouchInput 只统计画面上的手指。
    //-------------------------------------------------------------------------
    function patchTouchInput() {
        if (typeof TouchInput === 'undefined' || TouchInput._tzvPatched) return;
        TouchInput._tzvPatched = true;

        var origStart = TouchInput._onTouchStart;
        TouchInput._onTouchStart = function (event) {
            if (!event || !event.changedTouches) return;
            var changed = filterTouchList(event.changedTouches);
            if (changed.length === 0) return;
            var all = event.touches ? filterTouchList(event.touches) : changed;
            if (changed.length === event.changedTouches.length &&
                (!event.touches || all.length === event.touches.length)) {
                return origStart.call(this, event);
            }
            var fake = {
                changedTouches: changed,
                touches: all,
                target: event.target,
                preventDefault: function () {
                    if (event.cancelable !== false && event.preventDefault) event.preventDefault();
                }
            };
            return origStart.call(this, fake);
        };

        var origMove = TouchInput._onTouchMove;
        TouchInput._onTouchMove = function (event) {
            if (!event || !event.changedTouches) return;
            var changed = filterTouchList(event.changedTouches);
            if (changed.length === 0) return;
            if (changed.length === event.changedTouches.length) {
                return origMove.call(this, event);
            }
            return origMove.call(this, { changedTouches: changed });
        };

        var origEnd = TouchInput._onTouchEnd;
        TouchInput._onTouchEnd = function (event) {
            if (!event || !event.changedTouches) return;
            var changed = filterTouchList(event.changedTouches);
            if (changed.length === 0) return;
            if (changed.length === event.changedTouches.length) {
                return origEnd.call(this, event);
            }
            return origEnd.call(this, { changedTouches: changed });
        };

        var origCancel = TouchInput._onTouchCancel;
        TouchInput._onTouchCancel = function (event) {
            if (event && event.changedTouches) {
                var changed = filterTouchList(event.changedTouches);
                if (changed.length === 0) return;
            }
            return origCancel.call(this, event);
        };

        var origPointerDown = TouchInput._onPointerDown;
        TouchInput._onPointerDown = function (event) {
            // 按住虚拟按键时，另一只手在画面上的触点不应当被当成「第二指取消」
            if (event && event.pointerType === 'touch' && !event.isPrimary && buttonTouchCount > 0) {
                return;
            }
            return origPointerDown.call(this, event);
        };
    }

    //-------------------------------------------------------------------------
    // 初始化
    //-------------------------------------------------------------------------
    function build() {
        for (var i = 0; i < DEFS.length; i++) {
            (function (def) {
                var el = document.createElement('div');
                el.className = 'tzv-btn';
                el.setAttribute('data-tzv-id', def.id);
                el.style.backgroundImage = 'url("' + IMG_DIR + def.img + '")';

                // 触屏长按 / 右键菜单 / 选中文本一律屏蔽
                on(el, 'contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); }, false);
                on(el, 'selectstart', function (e) { e.preventDefault(); e.stopPropagation(); }, false);

                document.body.appendChild(el);
                var item = { def: def, el: el, bw: 0, bh: 0, x: 0, y: 0 };
                items.push(item);

                if (def.type === 'toggle') {
                    bindToggle(item);
                } else if (def.type === 'pad') {
                    bindPad(item);
                } else {
                    bindKey(item);
                }
            })(DEFS[i]);
        }

        knob = document.createElement('div');
        knob.id = 'tzv-knob';
        knob.style.backgroundImage = 'url("' + IMG_DIR + 'TZ6.png")';
        knob.style.width = KNOB_SIZE + 'px';
        knob.style.height = KNOB_SIZE + 'px';
        document.body.appendChild(knob);

        bindPadMouseMove();
        layout();

        // 窗口尺寸 / 旋转 / 安全区变化时重算（WebView 视口变化后边贴边按钮自动归位）
        on(window, 'resize', layout, false);
        on(window, 'orientationchange', function () {
            layout();
            setTimeout(layout, 100);
            setTimeout(layout, 300);
            setTimeout(layout, 800);
        }, false);
        if (window.visualViewport) {
            on(window.visualViewport, 'resize', layout, false);
        }
        on(window, 'load', function () {
            layout();
            setTimeout(layout, 300);
        }, false);

        // 切到后台 / 失焦时释放所有按键，防止状态卡住
        on(window, 'blur', releaseEverything, false);
        on(window, 'pagehide', releaseEverything, false);
        on(document, 'visibilitychange', function () {
            if (document.hidden) releaseEverything();
        }, false);

        window.TZButtonVisible = window.TZButtonVisible || false;
        applyVisibility();
    }

    function init() {
        if (typeof document === 'undefined' || !document.body) return;
        if (window.__tzvButtonsInstalled) return;
        window.__tzvButtonsInstalled = true;
        build();
        patchTouchInput();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, false);
    } else {
        init();
    }

    // 调试 / 后续扩展入口（不属游戏逻辑）
    window.TZVirtualButtons = {
        refresh: function () {
            layout();
            applyVisibility();
        },
        releaseAll: releaseEverything
    };
})();