/* Copyright (c) 2026 Cappysan. All rights reserved. */

Ext.define('AS.ARC.apps.node_exporter.core', {
    extend: 'Ext.util.Observable',

    apiUrl: AS.ARC.util.getUserAppsPath() + 'cappysan-prometheus-node-exporter/' + 'node_exporter.cgi',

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
            height:    400,
            minWidth:  700,
            minHeight: 400,
            resizable: true,
            border:    false,
            layout:    'fit',
            items:     [fn.getMainPanel()],
            listeners: {
                afterrender: function (win) {
                    win.header.items.items[1].hide();
                    fn.navGrid.getSelectionModel().select(0);
                }
            }
        });
    },

    getNavGrid: function () {
        var fn = this;

        fn.navGrid = Ext.create('Ext.grid.Panel', {
            itemId: 'navGrid',
            store: Ext.create('Ext.data.ArrayStore', {
                fields: ['title', 'tabId'],
                data: [
                    [_S('NODE_EXPORTER', 'TAB_SETTINGS'),       'settings'],
                    [_S('NODE_EXPORTER', 'TAB_WEB_CONFIGURATION'),  'configuration']
                ]
            }),
            hideHeaders: true,
            height:      '100%',
            border:      false,
            columns: [{
                flex:     1,
                renderer: function (v, metadata, record) {
                    var icons = {
                        settings:      AS.ARC.util.fixDc('/apps/cappysan-apache/images/icon-fn-settings.png'),
                        configuration: AS.ARC.util.fixDc('/apps/cappysan-prometheus-node-exporter/images/icon-fn-configuration.png')
                    };
                    var iconUrl = icons[record.data.tabId] || icons.settings;
                    return '<div class="fn-block">' +
                           '<div class="fn-icon" style="background-image:url(' + iconUrl + ');background-repeat:no-repeat;background-position:center center;background-size:contain;"></div>' +
                           '<div class="fn-title" style="width:150px;opacity:1;">' + record.data.title + '</div>' +
                           '<div class="x-clear"></div>' +
                           '</div>';
                }
            }],
            listeners: {
                selectionchange: function (model, selections) {
                    if (selections.length > 0) {
                        fn.switchTab(selections[0].get('tabId'));
                    }
                }
            }
        });

        return fn.navGrid;
    },

    switchTab: function (tabId) {
        var fn        = this,
            cardPanel = fn.win.down('#cardPanel');

        fn.win.el.mask(_S('COMMON', 'LOADING'));

        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'get', tab: tabId }),
            method: 'post',
            success: function (json) {
                fn.win.el.unmask();
                cardPanel.removeAll();
                if (tabId === 'settings')       { fn.renderSettingsTab(cardPanel, json); }
                if (tabId === 'configuration')  { fn.renderWebConfigurationTab(cardPanel, json); }
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Settings tab ───────────────────────────────────────────────────── */
    renderSettingsTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 160;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-node-exporter',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('NODE_EXPORTER', 'SECTION_CONFIGURATION'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_LISTEN_ADDRESS')),
                    labelWidth: labelWidth,
                    itemId:     'settingsListenAddress',
                    anchor:     '100%',
                    emptyText:  '0.0.0.0:9100',
                    value:      json.listen_address || '0.0.0.0:9100'
                }, {
                    xtype:      'textfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_CMDLINE_APPEND')),
                    labelWidth: labelWidth,
                    itemId:     'settingsCmdlineAppend',
                    anchor:     '100%',
                    emptyText:  '--no-collector.infiniband --no-collector.wifi --log.level=warn --runtime.gomaxprocs=2',
                    value:      json.cmdline_append || '--no-collector.infiniband --no-collector.wifi --log.level=warn --runtime.gomaxprocs=2'
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('NODE_EXPORTER', 'BTN_RESTART'),
                        cls:     'node-exporter-btn-white',
                        handler: function () { fn.restartDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveSettingsTab(); }
                    }
                ]
            }]
        }));
    },

    saveSettingsTab: function () {
        var fn         = this,
            listenAddr = fn.win.down('#settingsListenAddress'),
            cmdline    = fn.win.down('#settingsCmdlineAppend');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'settings' }),
            method: 'post',
            params: {
                listen_address: listenAddr ? (listenAddr.getValue() || '0.0.0.0:9100') : '0.0.0.0:9100',
                cmdline_append: cmdline    ? cmdline.getValue()    : '--no-collector.infiniband --no-collector.wifi --log.level=warn --runtime.gomaxprocs=2'
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('settings');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    restartDaemon: function () {
        var fn = this;

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'restart' }),
            method: 'post',
            success: function () { fn.win.el.unmask(); },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Web Configuration tab ──────────────────────────────────────────── */
    renderWebConfigurationTab: function (cardPanel, json) {
        var fn         = this,
            labelWidth = 200;

        cardPanel.add(Ext.create('Ext.panel.Panel', {
            cls:        'as-page-panel app-cappysan-node-exporter',
            border:     false,
            layout:     'anchor',
            autoScroll: true,
            defaults:   { anchor: '100%' },
            items: [{
                xtype:    'fieldset',
                title:    _S('NODE_EXPORTER', 'SECTION_TLS'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'checkbox',
                    fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_ENABLE_TLS')),
                    labelWidth: labelWidth,
                    itemId:     'webTlsEnabled',
                    checked:    (json.tls_enabled === true || json.tls_enabled === 'true')
                }]
            }, {
                xtype:    'fieldset',
                title:    _S('NODE_EXPORTER', 'SECTION_RATE_LIMIT'),
                defaults: { anchor: '100%', msgTarget: AS.ARC.config.msgTarget },
                items: [{
                    xtype:      'numberfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_RL_INTERVAL')),
                    labelWidth: labelWidth,
                    itemId:     'webRlInterval',
                    value:      (json.rl_interval !== undefined && json.rl_interval !== null) ? json.rl_interval : 1,
                    minValue:   0,
                    maxValue:   60,
                    allowDecimals: false
                }, {
                    xtype:  'displayfield',
                    value:  _S('NODE_EXPORTER', 'HELP_RL_INTERVAL'),
                    margin: '0 0 6 ' + (labelWidth + 5)
                }, {
                    xtype:      'numberfield',
                    fieldLabel: AS.ARC.util.fontToBold(_S('NODE_EXPORTER', 'LABEL_RL_BURST')),
                    labelWidth: labelWidth,
                    itemId:     'webRlBurst',
                    value:      (json.rl_burst !== undefined && json.rl_burst !== null) ? json.rl_burst : 10,
                    minValue:   0,
                    maxValue:   999,
                    allowDecimals: false
                }, {
                    xtype:  'displayfield',
                    value:  _S('NODE_EXPORTER', 'HELP_RL_BURST'),
                    margin: '0 0 6 ' + (labelWidth + 5)
                }]
            }],
            dockedItems: [{
                xtype: 'toolbar',
                dock:  'bottom',
                ui:    'footer',
                items: [
                    { xtype: 'component', flex: 1 },
                    {
                        xtype:   'button',
                        text:    _S('NODE_EXPORTER', 'BTN_RESTART'),
                        cls:     'node-exporter-btn-white',
                        handler: function () { fn.restartDaemon(); }
                    },
                    {
                        xtype:   'button',
                        text:    _S('COMMON', 'APPLY'),
                        handler: function () { fn.saveWebConfigurationTab(); }
                    }
                ]
            }]
        }));
    },

    saveWebConfigurationTab: function () {
        var fn       = this,
            tlsChk   = fn.win.down('#webTlsEnabled'),
            interval = fn.win.down('#webRlInterval'),
            burst    = fn.win.down('#webRlBurst');

        fn.win.el.mask(_S('COMMON', 'APPLYING'));
        AS.ARC.ajax({
            url:    AS.ARC.util.getApiUrlWithSid(fn.apiUrl, { act: 'set', tab: 'configuration' }),
            method: 'post',
            params: {
                tls_enabled: tlsChk   ? (tlsChk.getValue() ? '1' : '0') : '0',
                rl_interval: interval ? String(interval.getValue())      : '1',
                rl_burst:    burst    ? String(burst.getValue())         : '10'
            },
            success: function () {
                fn.win.el.unmask();
                fn.switchTab('configuration');
            },
            failure: function (json) {
                fn.win.el.unmask();
                AS.ARC.util.showMsgWindow({ 5000: _S('COMMON', 'SESSION_TIMEOUT') }, json, fn.win);
            }
        });
    },

    /* ── Layout ─────────────────────────────────────────────────────────── */
    getMainPanel: function () {
        var fn = this;

        return Ext.create('Ext.panel.Panel', {
            itemId: 'main',
            border: false,
            layout: 'border',
            items: [{
                region: 'west',
                itemId: 'westPanel',
                cls:    'as-selector-panel',
                border: false,
                width:  190,
                layout: 'fit',
                items:  [fn.getNavGrid()]
            }, {
                region: 'center',
                xtype:  'panel',
                itemId: 'cardPanel',
                border: false,
                layout: 'fit'
            }]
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
