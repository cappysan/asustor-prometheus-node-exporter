/* Copyright (c) 2026 Cappysan. All rights reserved. */

Ext.define('AS.ARC.apps.node_exporter.core', {
    extend: 'Ext.util.Observable',

    apiUrl: AS.ARC.util.getUserAppsPath() + 'cappysan-prometheus-node-exporter/' + 'node_exporter.cgi',

    // Settings of each tab. Apply restarts Node Exporter: TLS on or off and the
    // rate limit are only read when it starts.
    SETTINGS_TABS: [
        { keys: ['listen_address', 'cmdline_append'], act: 'restart' },
        { keys: ['tls', 'rl_interval', 'rl_burst'], act: 'restart' }
    ],

    constructor: function (config) {
        Ext.apply(this, config);
        this.callParent();
        this.init(config);
    },

    init: function () {
        var fn = this;

        fn.win = fn.desktop.createWindow({
            app:       fn.app,
            id:        fn.id,
            itemId:    fn.id,
            title:     '<div class="as-header" style="background-image:url(' + AS.ARC.util.fixDc('/apps/cappysan-prometheus-node-exporter/images/icon-app-task.png') + ');background-position:50%;background-repeat:no-repeat;"></div><div class="as-header-text">Node Exporter</div>',

            width:     700,
            height:    420,
            minWidth:  700,
            minHeight: 420,
            resizable: true,
            border:    false,
            layout:    'fit',
            items:     [{ xtype: 'panel', itemId: 'cardPanel', border: false, layout: 'fit' }],
            listeners: {
                afterrender: function (win) {
                    win.header.items.items[1].hide();
                    fn.load(0);
                },
                // Changes not applied: ask before closing
                beforeclose: function (win) {
                    if (fn._closeConfirmed || !fn.settingsChanged(fn.settingsTabIndex())) { return true; }
                    fn.confirmLeave(function () { fn._closeConfirmed = true; win.close(); });
                    return false;
                },
                close: function () {
                    fn.stopStatus();
                }
            }
        });
    },

    // The error message of the CGI, or else the ADM message of the error code
    showError: function (json) {
        var fn = this;
        if (json && json.error_msg) {
            AS.ARC.msgWindow.show({
                parentWin: fn.win,
                title:     _S('COMMON', 'WARNING'),
                width:     500,
                height:    200,
                iconType:  'warn',
                asItems:   [{ xtype: 'displayfield', value: Ext.String.htmlEncode(json.error_msg) }],
                fbar:      [{ text: _S('COMMON', 'OK'), handler: function () { this.up('window').close(); } }]
            });
            return;
        }
        AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
    },

    load: function (active) {
        var fn        = this,
            cardPanel = fn.win.down('#cardPanel');

        fn.stopStatus();
        fn.win.el.mask(_S('COMMON', 'LOADING'));

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'get' }),
            method: 'post',
            success: function (json) {
                fn.win.el.unmask();
                cardPanel.removeAll();
                fn._json = json;
                fn.renderSettings(cardPanel, json, active);
                fn.startStatus();
                if (fn._pendingTip) {
                    var tip = fn._pendingTip;
                    fn._pendingTip = null;
                    Ext.defer(function () { fn.showStatusTip(tip); }, 100);
                }
            },
            failure: function (json) {
                fn.win.el.unmask();
                fn.showError(json);
            }
        });
    },

    footerConfig: function (handler) {
        return {
            xtype: 'toolbar',
            dock:  'bottom',
            ui:    'footer',
            items: [
                { xtype: 'displayfield', itemId: 'statusTip', width: 350, hidden: true, value: '' },
                { xtype: 'component', flex: 1 },
                {
                    xtype:   'button',
                    text:    _S('COMMON', 'APPLY'),
                    handler: handler
                }
            ]
        };
    },

    // The default value, shown in grey in an empty field. A HTML placeholder, not an
    // emptyText: a field with an emptyText loses a typed value equal to it.
    placeholder: function (value) {
        return {
            afterrender: function (c) {
                if (value && c.inputEl) { c.inputEl.dom.setAttribute('placeholder', value); }
            }
        };
    },

    /* ── Settings ───────────────────────────────────────────────────────── */
    // Horizontal tabs: General, Web Configuration. Each tab has its own Apply.
    renderSettings: function (cardPanel, json, active) {
        var fn         = this,
            labelWidth = 160,
            defaults   = json.defaults || {},
            set        = json.set || {},
            page       = function (index, title, items) {
                return {
                    title:       title,
                    cls:         'as-page-panel app-cappysan-node-exporter',
                    border:      false,
                    layout:      'anchor',
                    autoScroll:  true,
                    defaults:    { anchor: '100%' },
                    items:       items,
                    dockedItems: [fn.footerConfig(function () { fn.saveSettingsTab(index); })]
                };
            };

        var general = page(0, _S('NODE_EXPORTER', 'TAB_GENERAL'), [fn.statusBoxConfig(json.uptime), {
            xtype:    'fieldset',
            title:    _S('NODE_EXPORTER', 'SECTION_CONFIGURATION'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_LISTEN_ADDRESS')),
                labelWidth: labelWidth,
                itemId:     'settingsListenAddress',
                listeners:  fn.placeholder(defaults.listen_address),
                value:      set.listen_address || ''
            }, {
                xtype:      'textfield',
                fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_CMDLINE_APPEND')),
                labelWidth: labelWidth,
                itemId:     'settingsCmdlineAppend',
                listeners:  fn.placeholder(defaults.cmdline_append),
                value:      set.cmdline_append || ''
            }]
        }]);

        var webLabelWidth = 200,
            number = function (value) { return value === '' || value === undefined || value === null ? null : parseInt(value, 10); };
        var web = page(1, _S('NODE_EXPORTER', 'TAB_WEB_CONFIGURATION'), [{
            xtype:    'fieldset',
            title:    _S('NODE_EXPORTER', 'SECTION_TLS'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                xtype:      'checkbox',
                fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_ENABLE_TLS')),
                labelWidth: webLabelWidth,
                itemId:     'webTlsEnabled',
                checked:    json.tls !== 'false'
            }]
        }, {
            xtype:    'fieldset',
            title:    _S('NODE_EXPORTER', 'SECTION_RATE_LIMIT'),
            defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
            items: [{
                // Empty: unset
                xtype:         'numberfield',
                fieldLabel:    AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_RL_INTERVAL')),
                labelWidth:    webLabelWidth,
                itemId:        'webRlInterval',
                value:         number(set.rl_interval),
                allowBlank:    true,
                minValue:      0,
                maxValue:      60,
                allowDecimals: false
            }, {
                xtype:  'displayfield',
                value:  _S('NODE_EXPORTER', 'HELP_RL_INTERVAL'),
                margin: '0 0 6 ' + (webLabelWidth + 5)
            }, {
                xtype:         'numberfield',
                fieldLabel:    AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_RL_BURST')),
                labelWidth:    webLabelWidth,
                itemId:        'webRlBurst',
                value:         number(set.rl_burst),
                allowBlank:    true,
                minValue:      0,
                maxValue:      999,
                allowDecimals: false
            }, {
                xtype:  'displayfield',
                value:  _S('NODE_EXPORTER', 'HELP_RL_BURST'),
                margin: '0 0 6 ' + (webLabelWidth + 5)
            }]
        }]);

        cardPanel.add({
            xtype:          'tabpanel',
            itemId:         'settingsTabs',
            cls:            'as-tab-panel',
            border:         false,
            minButtonWidth: 90,
            activeTab:      active || 0,
            items:          [general, web],
            listeners: {
                // Changes not applied: ask, then load the settings again
                beforetabchange: function (panel, newTab) {
                    if (!fn.settingsChanged(fn.settingsTabIndex())) { return true; }
                    fn.confirmLeave(function () { fn.load(panel.items.indexOf(newTab)); });
                    return false;
                }
            }
        });
    },

    settingsTabIndex: function () {
        var tabs = (this.win && !this.win.isDestroyed) ? this.win.down('#settingsTabs') : null;
        return tabs ? tabs.items.indexOf(tabs.getActiveTab()) : -1;
    },

    // Empty values are unset
    settingsValues: function () {
        var fn  = this,
            get = function (id) { var c = fn.win.down('#' + id); return c ? c.getValue() : ''; },
            str = function (id) { return Ext.String.trim(String(get(id) || '')); },
            num = function (id) { var v = get(id); return (v === null || v === '' || isNaN(v)) ? '' : String(parseInt(v, 10)); };
        return {
            listen_address: str('settingsListenAddress'),
            cmdline_append: str('settingsCmdlineAppend'),
            tls:            get('webTlsEnabled') ? '1' : '0',
            rl_interval:    num('webRlInterval'),
            rl_burst:       num('webRlBurst')
        };
    },

    settingsTabValues: function (index) {
        var all    = this.settingsValues(),
            values = {};
        Ext.each((this.SETTINGS_TABS[index] || { keys: [] }).keys, function (key) { values[key] = all[key]; });
        return values;
    },

    settingsChanged: function (index) {
        var json    = this._json || {},
            set     = json.set || {},
            changed = false;
        if (index < 0) { return false; }
        Ext.Object.each(this.settingsTabValues(index), function (key, value) {
            var old = key === 'tls' ? (json.tls === 'false' ? '0' : '1') : String(set[key] === undefined ? '' : set[key]);
            if (value !== old) { changed = true; return false; }
        });
        return changed;
    },

    saveSettingsTab: function (index) {
        var fn = this;

        if (!fn.settingsChanged(index)) {
            fn.showStatusTip('unchanged');
            return;
        }

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set' }),
            method: 'post',
            params: fn.settingsTabValues(index),
            success: function () {
                var act = fn.SETTINGS_TABS[index].act;
                AS.ARC.ajax({
                    url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: act }),
                    method: 'post',
                    success: function () {
                        fn.win.el.unmask();
                        fn._pendingTip = 'applied';
                        fn.load(index);
                        if (act === 'restart') { fn.markRestarting(); }
                    },
                    failure: function (json) {
                        fn.win.el.unmask();
                        fn.showError(json);
                    }
                });
            },
            failure: function (json) {
                fn.win.el.unmask();
                fn.showError(json);
            }
        });
    },

    /* ── Status tip ─────────────────────────────────────────────────────── */
    // Same field, icons, texts and animation as the ADM applications, cf: AS.ARC.statusTip
    showStatusTip: function (kind) {
        var fn    = this,
            tabs  = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#settingsTabs') : null,
            page  = tabs ? tabs.getActiveTab() : fn.win,
            field = page ? page.down('#statusTip') : null,
            icon, text;

        if (!field || !field.el) { return; }
        if (kind === 'unchanged') {
            icon = '<img style="margin-right:8px;" src="resources/images/icons/' + AS.ARC.util.fixDc('alert.png') + '" alt="" >';
            text = '<span>' + _S('COMMON', 'SETTING_NO_CHANGE') + '</span>';
        } else {
            icon = '<img style="margin-right:8px;" src="resources/images/icons/common_16x16/' + AS.ARC.util.fixDc('common-icon_16X16_status_tip_ok.png') + '" alt="" >';
            text = '<span>' + _S('COMMON', 'APPLY_CHANGE') + '</span>';
        }
        if (fn._tipTimer) { clearTimeout(fn._tipTimer); }
        field.hide();
        field.setValue(icon + ' ' + text);
        field.el.fadeIn({ useDisplay: true });
        field.show();
        fn._tipTimer = setTimeout(function () {
            if (field.el && !field.isDestroyed) { field.el.fadeOut({ useDisplay: false }); }
            fn._tipTimer = null;
        }, 5000);
    },

    // Same confirmation as the ADM applications, cf: AS.ARC.fnTabPanel.onDataConfirm
    confirmLeave: function (onYes) {
        var fn = this,
            popup;

        popup = Ext.create('AS.ARC.msgWindow', {
            parentWin: fn.win,
            title:     _S('COMMON', 'CONFIRMATION'),
            width:     400,
            height:    200,
            iconType:  'question',
            asItems:   [{ xtype: 'displayfield', value: _S('COMMON', 'CONFIRM_SETTING_MODIFY') }],
            fbar: [{
                text:    _S('COMMON', 'YES'),
                handler: function () { popup.close(); onYes(); }
            }, {
                text:    _S('COMMON', 'NO'),
                handler: function () { popup.close(); }
            }]
        });
        popup.show();
    },

    // Same confirmation as the ADM applications, cf: AS.ARC.fnTabPanel.onDataConfirm
    /* ── Uptime ─────────────────────────────────────────────────────────── */
    statusBoxConfig: function (uptime) {
        return {
            xtype:  'box',
            itemId: 'statusBox',
            style:  'margin: 0 0 10px 0;',
            html:   this.statusHtml(uptime)
        };
    },

    isRestarting: function (uptime) {
        var fn  = this,
            now = Date.now();

        if (!fn._restartAt || now >= fn._restartUntil) { return false; }
        // Restart is over once the daemon runs and was started after the click
        if (typeof uptime === 'number' && uptime >= 0 && uptime * 1000 <= (now - fn._restartAt) + 2000) {
            fn._restartAt = null;
            return false;
        }
        return true;
    },

    statusHtml: function (uptime) {
        var label = AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_UPTIME')) + ' ';

        if (this.isRestarting(uptime)) {
            return label + '<span style="color:#ef6c00;font-weight:bold;">' + _S('NODE_EXPORTER', 'STATUS_RESTARTING') + '</span>';
        }
        if (typeof uptime === 'number' && uptime >= 0) {
            return label + '<span style="color:#2e7d32;font-weight:bold;">' + this.formatDuration(uptime) + '</span>';
        }
        return label + '<span style="color:#c62828;font-weight:bold;">' + _S('NODE_EXPORTER', 'STATUS_DOWN') + '</span>';
    },

    formatDuration: function (seconds) {
        var units = [['day', 86400], ['hour', 3600], ['minute', 60]],
            parts = [];

        Ext.each(units, function (u) {
            var n = Math.floor(seconds / u[1]);
            seconds -= n * u[1];
            if (n > 0) { parts.push(n + ' ' + u[0] + (n > 1 ? 's' : '')); }
        });
        if (parts.length === 0) {
            parts.push(seconds + ' second' + (seconds === 1 ? '' : 's'));
        }
        return parts.join(', ');
    },

    markRestarting: function () {
        var fn = this;
        fn._restartAt    = Date.now();
        fn._restartUntil = fn._restartAt + 30000;
        fn.updateStatus(null);
    },

    updateStatus: function (uptime) {
        var fn  = this,
            box = (fn.win && !fn.win.isDestroyed) ? fn.win.down('#statusBox') : null;
        if (box) { box.update(fn.statusHtml(uptime)); }
    },

    startStatus: function () {
        var fn = this;
        fn.stopStatus();
        fn._statusTimer = setInterval(function () { fn.pollStatus(); }, 3000);
    },

    stopStatus: function () {
        var fn = this;
        if (fn._statusTimer) {
            clearInterval(fn._statusTimer);
            fn._statusTimer = null;
        }
    },

    pollStatus: function () {
        var fn = this;

        // Tab changed or window closed
        if (!fn.win || fn.win.isDestroyed || !fn.win.down('#statusBox')) { fn.stopStatus(); return; }

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'status' }),
            method: 'post',
            success: function (json) { fn.updateStatus(json.uptime); },
            failure: function () {}
        });
    }
});

Ext.define('AS.ARC.apps.node_exporter.main', {
    extend:     'AS.ARC._appBase',
    appTag:     'cappysan-prometheus-node-exporter',
    title:      'Node Exporter',
    appMaxNum:  1,
    appOpenNum: 0,
    appIsReady: true,
    appWins:    [],

    createWindow: function () {
        var desktop = this.core.getDesktop(),
            app     = this;

        if ((this.appOpenNum === this.appMaxNum) || !this.appIsReady) {
            this.appWins[0].show();
            return;
        }

        this.appIsReady = false;

        var node_exporter = Ext.create('AS.ARC.apps.node_exporter.core', {
            app:     this,
            desktop: desktop,
            id:      this.id + '-' + Ext.id()
        });

        node_exporter.win.on('render', function () {
            app.appOpenNum++;
            app.appIsReady = true;
        });

        node_exporter.win.on('beforeclose', function () {
            app.appOpenNum--;
            app.appIsReady = true;
            app.appWins.pop();
        });

        node_exporter.win.show();
        this.appWins.push(node_exporter.win);
        return node_exporter.win;
    }
});
