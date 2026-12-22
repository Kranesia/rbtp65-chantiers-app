// Configuration dynamique : la version « store » (build EAS production, ou mise à jour avec RBTP65_STORE=1)
// suit la version de l'application ; les essais dans Expo Go gardent la version du SDK, pour continuer à marcher.
module.exports = ({ config }) => {
  const store = process.env.EAS_BUILD_PROFILE === 'production' || process.env.RBTP65_STORE === '1';
  return { ...config, runtimeVersion: store ? { policy: 'appVersion' } : config.runtimeVersion };
};
