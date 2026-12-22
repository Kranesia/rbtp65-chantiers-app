// Rappel de 16 h 30 sur l'application iOS/Android : notification locale programmée du lundi au vendredi.
// (La version du site installé, avec envoi par le serveur, est dans rappel.web.ts.)
import * as Notifications from 'expo-notifications';
import Storage from './kv';

const CLE = 'rappel-1630';
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export function rappelPossible(): { ok: boolean; raison?: string } { return { ok: true }; }

export async function rappelActif(): Promise<boolean> {
  return (await Storage.getItem(CLE)) === '1';
}

export async function activerRappel(): Promise<void> {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) throw new Error('Notifications refusées : autorisez-les dans les réglages du téléphone.');
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const weekday of [2, 3, 4, 5, 6]) { // lundi à vendredi (1 = dimanche)
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Chantiers RBTP65', body: 'Pense à saisir les heures du jour et le rapport de chantier.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour: 16, minute: 30 },
    });
  }
  await Storage.setItem(CLE, '1');
}

export async function desactiverRappel(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Storage.setItem(CLE, '0');
}

export const RAPPEL_TEXTE = 'Notification à 16 h 30 du lundi au vendredi pour saisir les heures et le rapport de chantier.';
export const RAPPEL_TEXTE_ADMIN = RAPPEL_TEXTE + ' Vous y recevez aussi les échéances de la flotte : 30, 15, 7, 3 et 1 jour(s) avant, le jour même, les pannes signalées dans la journée, et chaque lundi un récapitulatif de ce qui est en retard.';
