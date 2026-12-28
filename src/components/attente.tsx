// Écran ouvert par un lien direct (ou rechargé) sur une fiche : on attend que les données du téléphone soient là
// avant de construire le formulaire, sinon il partirait d'une fiche vide.
import React from 'react';
import { Stack, router, type Href } from 'expo-router';
import { STYLE_ENTETE } from './entete';
import { useData } from '../lib/store';
import { Bouton, Carte, Ecran, EtatVide } from './ui';

export function AttendreFiche({ attendu, trouve, titre, retour, children }: {
  attendu: boolean; trouve: boolean; titre: string; retour: Href; children: React.ReactNode;
}) {
  const { pret, synchro, derniereSynchro } = useData();
  if (!attendu || trouve) return <>{children}</>;
  const charge = !pret || synchro || !derniereSynchro;
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: titre, headerBackTitle: 'Retour', ...STYLE_ENTETE }} />
      <Ecran>
        <Carte>
          <EtatVide icone={charge ? 'sync-outline' : 'help-circle-outline'} titre={charge ? 'Chargement…' : 'Introuvable'}
            texte={charge ? undefined : "Cet élément n'existe pas (ou plus), ou la synchronisation n'est pas terminée."}
            action={<Bouton titre="Retour" icone="arrow-back" onPress={() => router.replace(retour)} />} />
        </Carte>
      </Ecran>
    </>
  );
}
