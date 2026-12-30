import { Linking } from 'react-native';

export const URL_CONFIDENTIALITE = 'https://kranesia.github.io/rbtp65-chantiers-app/confidentialite.html';
export const ouvrirConfidentialite = () => { Linking.openURL(URL_CONFIDENTIALITE).catch(() => {}); };

export const URL_TUTO = 'https://kranesia.github.io/rbtp65-chantiers-app/tuto.html';
export const ouvrirTuto = () => { Linking.openURL(URL_TUTO).catch(() => {}); };
