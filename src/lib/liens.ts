import { Linking } from 'react-native';

export const URL_CONFIDENTIALITE = 'https://kranesia.github.io/rbtp65-chantiers-app/confidentialite.html';
export const ouvrirConfidentialite = () => { Linking.openURL(URL_CONFIDENTIALITE).catch(() => {}); };
