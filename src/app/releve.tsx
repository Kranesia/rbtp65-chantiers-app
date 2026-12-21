// Relevé d'heures hebdomadaire des intérimaires, un PDF par agence.
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { STYLE_ENTETE } from '../components/entete';
import { Stack } from 'expo-router';
import { useData } from '../lib/store';
import { fmtNum, today } from '../lib/calc';
import { dateFr } from '../lib/commande';
import { cleSignature, genererPdfReleve, lundiDe, messageReleve, nomFichierReleve, numeroSemaine, relevesSemaine, semaine } from '../lib/releve';
import { ApercuSignature, PadSignature } from '../components/signature';
import { partagerPdf } from '../lib/partage';
import { Bouton, C, Carte, ChampDate, Ecran, Note, Segments, Titre } from '../components/ui';

const decaler = (ymd: string, jours: number) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + jours); return d.toISOString().slice(0, 10); };

export default function Releve() {
  const { saisies, chantiers, reglages, signatures, enregistrerSignature } = useData();
  const [aSigner, setASigner] = useState<{ agence: string; nom: string; heures: number }>();
  const cetteSemaine = lundiDe(today());
  const [jour, setJour] = useState(decaler(cetteSemaine, -7)); // par défaut : la semaine écoulée
  const [msg, setMsg] = useState<string>();
  const [envoi, setEnvoi] = useState<string>();
  const { debut, fin } = semaine(jour);
  const releves = relevesSemaine(saisies, chantiers, jour);
  const choix = debut === cetteSemaine ? 'cette' : debut === decaler(cetteSemaine, -7) ? 'derniere' : 'autre';
  const email = (agence: string) => reglages.agences.find(a => a.nom.trim().toLowerCase() === agence.trim().toLowerCase())?.email;

  const envoyer = async (i: number) => {
    const r = releves[i];
    setEnvoi(r.agence); setMsg(undefined);
    try {
      const sigs = Object.fromEntries(r.interimaires.map(p => { const k = cleSignature(r.debut, r.agence, p.nom); return [k, signatures[k]]; }));
      const pdf = await genererPdfReleve(r, sigs);
      const res = await partagerPdf(pdf, nomFichierReleve(r), messageReleve(r));
      setMsg(res === 'telecharge' ? `PDF ${r.agence} téléchargé.` : `Relevé ${r.agence} prêt à envoyer.`);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setMsg('Le PDF n\'a pas pu être créé.');
    } finally { setEnvoi(undefined); }
  };

  return (
    <>
      <Stack.Screen options={{
        headerShown: true, title: 'Relevé intérimaires', headerBackTitle: 'Retour',
        ...STYLE_ENTETE,
      }} />
      <Ecran>
        <Carte>
          <Titre>Semaine {numeroSemaine(debut)}</Titre>
          <Note>Du lundi {dateFr(debut)} au dimanche {dateFr(fin)}</Note>
          <Segments value={choix} onChange={v => { if (v === 'cette') setJour(cetteSemaine); if (v === 'derniere') setJour(decaler(cetteSemaine, -7)); }}
            options={[{ value: 'derniere', label: 'Semaine dernière' }, { value: 'cette', label: 'Cette semaine' }, { value: 'autre', label: 'Autre' }]} />
          <ChampDate label="Ou choisir un jour de la semaine voulue" value={jour} onChange={setJour} />
        </Carte>

        {!releves.length ? <Carte><Note>Aucune heure d'intérimaire saisie cette semaine.</Note></Carte> : null}
        {releves.map((r, i) => {
          const mail = email(r.agence);
          return (
            <Carte key={r.agence}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Titre>{r.agence}</Titre>
                <Text style={{ fontSize: 19, fontWeight: '700', color: C.acc }}>{fmtNum(r.heures)} h</Text>
              </View>
              {r.interimaires.map(p => (
                <View key={p.nom} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, gap: 2 }}>
                  <Text style={{ fontSize: 16, fontWeight: '700' }}>{p.nom} · {fmtNum(p.heures)} h{p.heures > 35 ? <Text style={{ color: C.err }}> (dont {fmtNum(p.heures - 35)} h au-delà de 35 h)</Text> : null}</Text>
                  <Note>{p.jours.map(j => `${dateFr(j.date).slice(0, 5)} ${fmtNum(j.heures)} h`).join(' · ')}</Note>
                  <Note>{p.paniers} panier{p.paniers > 1 ? 's' : ''}{Object.keys(p.zones).length ? ' · ' + Object.entries(p.zones).map(([z, n]) => `${n} j zone ${z}`).join(', ') : ''}</Note>
                  {(() => {
                    const sig = signatures[cleSignature(r.debut, r.agence, p.nom)];
                    const aJour = sig && Math.abs(sig.heures - p.heures) < 0.01;
                    return (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
                        {sig ? (
                          <View style={{ gap: 2, flexShrink: 1 }}>
                            <ApercuSignature trace={sig} hauteur={44} />
                            <Text style={{ fontSize: 13, color: aJour ? '#2e7d32' : C.err }}>
                              {aJour ? `Signé le ${new Date(sig.signe_le).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : `Signé pour ${fmtNum(sig.heures)} h : heures modifiées, à refaire signer`}
                            </Text>
                          </View>
                        ) : <Text style={{ fontSize: 14, color: C.mute }}>Pas encore signé</Text>}
                        <Bouton petit type={aJour ? 'normal' : 'principal'} titre={sig ? 'Refaire signer' : 'Faire signer'} onPress={() => setASigner({ agence: r.agence, nom: p.nom, heures: p.heures })} />
                      </View>
                    );
                  })()}
                </View>
              ))}
              <Bouton type="principal" titre={envoi === r.agence ? 'Création du PDF…' : `PDF : envoyer à ${r.agence}`} onPress={() => envoyer(i)} disabled={Boolean(envoi)} />
              {mail ? (
                <Pressable onPress={() => Linking.openURL(`mailto:${mail}`)}>
                  <Note>E-mail de l'agence : <Text style={{ color: '#b86400', textDecorationLine: 'underline' }}>{mail}</Text></Note>
                </Pressable>
              ) : <Note>Ajoutez l'e-mail de l'agence dans Réglages → Agences d'intérim pour l'avoir sous la main.</Note>}
            </Carte>
          );
        })}
        {msg ? <Text style={{ fontSize: 15, color: /pas pu/.test(msg) ? C.err : C.ink }}>{msg}</Text> : null}
      </Ecran>
      <PadSignature visible={Boolean(aSigner)} titre={`Signature de ${aSigner?.nom ?? ''}`}
        texte={aSigner ? `Je certifie avoir travaillé ${fmtNum(aSigner.heures)} h pour RBTP65 la semaine ${numeroSemaine(debut)} (du ${dateFr(debut)} au ${dateFr(fin)}), agence ${aSigner.agence}.` : ''}
        onFermer={() => setASigner(undefined)}
        onValider={t => {
          if (!aSigner) return;
          enregistrerSignature({ id: cleSignature(debut, aSigner.agence, aSigner.nom), nom: aSigner.nom, agence: aSigner.agence, semaine: debut, heures: aSigner.heures, signe_le: new Date().toISOString(), ...t });
          setMsg(`Signature de ${aSigner.nom} enregistrée.`); setASigner(undefined);
        }} />
    </>
  );
}
