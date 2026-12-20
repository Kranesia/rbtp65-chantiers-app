import { useMemo, useState } from 'react';
import { Platform, Share } from 'react-native';
import { useData, useSelection } from '../../lib/store';
import { cout, fmtDate, fmtEuro, type TypeSaisie } from '../../lib/calc';
import { Bouton, Carte, Champ, Ecran, Ligne, Note, Segments } from '../../components/ui';
import { EnTete, ListeSaisies, TYPES } from '../../components/commun';

export default function Journal() {
  const { saisies, chantiers } = useData();
  const { cur } = useSelection();
  const [t, setT] = useState<'' | TypeSaisie>('');
  const [q, setQ] = useState('');
  const nom = (id: string) => chantiers.find(c => c.id === id)?.nom ?? 'Chantier supprimé';
  const liste = useMemo(() => {
    const n = q.toLowerCase().trim();
    return saisies
      .filter(e => (!cur || e.chantier_id === cur) && (!t || e.type === t) && (!n || `${Object.values(e).join(' ')} ${nom(e.chantier_id)}`.toLowerCase().includes(n)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  }, [saisies, cur, t, q, chantiers]);
  const total = liste.reduce((s, e) => s + cout(e), 0);

  // Export au format CSV (séparateur ;) partagé par mail, WhatsApp, Drive…
  const exporter = () => {
    const c = (v: unknown) => { const x = String(v ?? ''); return /[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const d = (v: unknown) => (v == null || v === '' ? '' : String(v).replace('.', ','));
    const lignes = [
      ['Date', 'Chantier', 'Type', 'Désignation / Personne / Engin', 'Statut', 'Agence', 'Coef.', 'Début', 'Fin', 'Quantité', 'Unité', 'PU / taux HT', 'Montant HT', 'Fournisseur / Loueur', 'Tâche', 'Zone', 'Panier', 'N° bon', 'Remarque'].join(';'),
      ...liste.map(e => [fmtDate(e.date), nom(e.chantier_id), TYPES[e.type], e.designation ?? e.salarie ?? e.materiel, e.statut, e.agence, d(e.coef), e.debut, e.fin,
        d(e.qte ?? e.heures ?? e.duree), e.type === 'mo' ? 'h' : (e.unite ?? e.lunite), d(e.pu ?? e.taux), d(Math.round(cout(e) * 100) / 100),
        e.fournisseur ?? e.loueur, e.tache, e.zone, e.panier ? 'oui' : '', e.bon, e.note].map(c).join(';')),
    ];
    const csv = lignes.join('\n');
    if (Platform.OS === 'web') {
      // Site web : fichier CSV (partage natif sur iPhone, téléchargement sur ordinateur).
      const fichier = new File(['\ufeff' + csv], `journal-${new Date().toISOString().slice(0, 10)}.csv`, { type: 'text/csv' });
      const nav = navigator as Navigator & { canShare?: (d: object) => boolean };
      if (nav.canShare?.({ files: [fichier] })) { nav.share({ files: [fichier], title: 'Journal des saisies' }).catch(() => {}); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(fichier); a.download = fichier.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return;
    }
    Share.share({ title: 'Journal des saisies', message: csv }).catch(() => {});
  };

  return (
    <Ecran>
      <EnTete />
      <Carte>
        <Segments value={t} onChange={setT} options={[{ value: '', label: 'Tout' }, { value: 'mat', label: 'Mat.' }, { value: 'mo', label: 'Heures' }, { value: 'loc', label: 'Loc.' }]} />
        <Champ label="Recherche" value={q} onChangeText={setQ} placeholder="Nom, article, engin…" />
        <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Note>{liste.length} saisie{liste.length > 1 ? 's' : ''} · {fmtEuro(total)} HT</Note>
          <Bouton petit titre="Exporter (CSV)" onPress={exporter} disabled={!liste.length} />
        </Ligne>
        <ListeSaisies saisies={liste} nomChantier={cur ? undefined : nom} />
      </Carte>
    </Ecran>
  );
}
