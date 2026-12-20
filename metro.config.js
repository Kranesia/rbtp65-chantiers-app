// Ajoute le format .wasm, utilisé par expo-sqlite en version web.
// Force la version ES de tslib (dépendance de pdf-lib) : la version « modules » casse avec Metro.
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
const tslib = require.resolve('tslib/tslib.es6.js');
const resoudre = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'tslib') return { type: 'sourceFile', filePath: tslib };
  return resoudre ? resoudre(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};
module.exports = config;
