const {
  withAndroidManifest,
  withStringsXml,
  withDangerousMod,
  withMainApplication,
  withGradleProperties,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const withAppBlocker = (config) => {
  // 0. Alinha Kotlin 1.9.25 para compatibilidade com Compose Compiler 1.5.15 (Expo SDK 52)
  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    const idx = props.findIndex(
      (p) => p.type === 'property' && p.key === 'android.kotlinVersion'
    );
    if (idx >= 0) {
      props[idx].value = '1.9.25';
    } else {
      props.push({
        type: 'property',
        key: 'android.kotlinVersion',
        value: '1.9.25',
      });
    }
    return cfg;
  });

  // 1. Permissões e componentes no AndroidManifest.xml
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const requiredPermissions = [
      { name: 'android.permission.SYSTEM_ALERT_WINDOW' },
      { name: 'android.permission.PACKAGE_USAGE_STATS', toolsIgnore: 'ProtectedPermissions' },
      { name: 'android.permission.QUERY_ALL_PACKAGES', toolsIgnore: 'QueryAllPackagesPermission' },
    ];

    for (const perm of requiredPermissions) {
      const exists = manifest['uses-permission'].some(
        (p) => p.$?.['android:name'] === perm.name
      );
      if (!exists) {
        const entry = { $: { 'android:name': perm.name } };
        if (perm.toolsIgnore) {
          entry.$['tools:ignore'] = perm.toolsIgnore;
        }
        manifest['uses-permission'].push(entry);
      }
    }

    const app = manifest.application?.[0];
    if (!app) return cfg;

    // Activity da tela de bloqueio (Overlay)
    app.activity = app.activity || [];
    const overlayName = '.blocker.BlockOverlayActivity';
    if (!app.activity.some((a) => a.$?.['android:name'] === overlayName)) {
      app.activity.push({
        $: {
          'android:name': overlayName,
          'android:exported': 'false',
          'android:excludeFromRecents': 'true',
          'android:launchMode': 'singleTop',
          'android:theme': '@android:style/Theme.DeviceDefault.NoActionBar',
        },
      });
    }

    // Serviço de Acessibilidade
    app.service = app.service || [];
    const serviceName = '.blocker.AppBlockerAccessibilityService';
    if (!app.service.some((s) => s.$?.['android:name'] === serviceName)) {
      app.service.push({
        $: {
          'android:name': serviceName,
          'android:exported': 'false',
          'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } },
            ],
          },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.accessibilityservice',
              'android:resource': '@xml/accessibility_service_config',
            },
          },
        ],
      });
    }

    // Receiver de Administrador do Dispositivo (Anti-desinstalação)
    app.receiver = app.receiver || [];
    const receiverName = '.blocker.BlockerDeviceAdminReceiver';
    if (!app.receiver.some((r) => r.$?.['android:name'] === receiverName)) {
      app.receiver.push({
        $: {
          'android:name': receiverName,
          'android:exported': 'false',
          'android:permission': 'android.permission.BIND_DEVICE_ADMIN',
        },
        'meta-data': [
          {
            $: {
              'android:name': 'android.app.device_admin',
              'android:resource': '@xml/device_admin_policies',
            },
          },
        ],
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.app.action.DEVICE_ADMIN_ENABLED' } },
            ],
          },
        ],
      });
    }

    return cfg;
  });

  // 2. String de descrição do Serviço de Acessibilidade
  config = withStringsXml(config, (cfg) => {
    const strings = cfg.modResults.resources.string || [];
    const key = 'accessibility_service_description';
    if (!strings.some((s) => s.$?.name === key)) {
      strings.push({
        $: { name: key },
        _: 'Monitora a abertura de aplicativos bloqueados para aplicar suas metas diárias e cotas de tempo do Meu Dia.',
      });
    }
    cfg.modResults.resources.string = strings;
    return cfg;
  });

  // 3. Registra AppBlockerPackage() no MainApplication.kt
  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('com.meudia.app.blocker.AppBlockerPackage')) {
      contents = contents.replace(
        'package com.meudia.app',
        'package com.meudia.app\n\nimport com.meudia.app.blocker.AppBlockerPackage'
      );
      contents = contents.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n              add(AppBlockerPackage())'
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  // 4. Copia os arquivos Kotlin e XML nativos para o projeto Android gerado
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const androidRoot = cfg.modRequest.platformProjectRoot;

      const kotlinSrc = path.join(projectRoot, 'native-android', 'blocker');
      const kotlinDest = path.join(
        androidRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'meudia',
        'app',
        'blocker'
      );
      copyDirRecursive(kotlinSrc, kotlinDest);

      const xmlSrc = path.join(projectRoot, 'native-android', 'res', 'xml');
      const xmlDest = path.join(androidRoot, 'app', 'src', 'main', 'res', 'xml');
      copyDirRecursive(xmlSrc, xmlDest);

      return cfg;
    },
  ]);

  return config;
};

module.exports = withAppBlocker;
