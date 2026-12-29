// Système visuel de l'application : couleurs RBTP65, typographie (Archivo pour les titres, Inter pour le reste),
// composants de base. Tous les écrans passent par ici : changer un style ici change toute l'application.
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  Animated, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput,
  useWindowDimensions, View, type KeyboardTypeOptions, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { pad, ymd, fmtDate } from '../lib/calc';
import { useData } from '../lib/store';

export type NomIcone = React.ComponentProps<typeof Ionicons>['name'];

export const C = {
  // Anthracite et orange du logo. L'orange signale l'action principale ; vert et rouge sont réservés aux statuts.
  bg: '#f4f4f2', ink: '#1f2226', mute: '#6b6761', faible: '#a19b93', panel: '#ffffff', line: '#ebe8e3',
  acc: '#f08700', accFonce: '#c46e00', accTxt: '#1d1d1d', accDoux: '#fff3e3', soft: '#f3f1ee', champ: '#f5f4f1', gris: '#eeece8', brun: '#6b5d4f',
  err: '#c8371e', errDoux: '#fdecea', ok: '#2e7d32', okDoux: '#e8f4ea', info: '#2f5f8a', infoDoux: '#eaf1f8', nuit: '#2b2b2b',
};
export const F = {
  r: 'Inter_400Regular', m: 'Inter_500Medium', sb: 'Inter_600SemiBold', b: 'Inter_700Bold',
  titre: 'Archivo_700Bold', titreSb: 'Archivo_600SemiBold', chiffre: 'Archivo_800ExtraBold',
};
const OMBRE: ViewStyle = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(20,20,20,0.04), 0 6px 20px rgba(20,20,20,0.05)' } as ViewStyle,
  default: { shadowColor: '#1a1a1a', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
}) as ViewStyle;

/** Largeur d'écran « bureau » (ordinateur, tablette en paysage). */
export const useLarge = () => useWindowDimensions().width >= 900;

export function Ecran({ children, pied }: { children: React.ReactNode; pied?: React.ReactNode }) {
  const large = useLarge();
  // Tirer vers le bas pour synchroniser (téléphone).
  const { synchro, synchroniser, session } = useData();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: large ? 28 : 14, paddingBottom: pied ? 24 : 48 }} keyboardShouldPersistTaps="handled"
        refreshControl={session && Platform.OS !== 'web' ? <RefreshControl refreshing={synchro} onRefresh={synchroniser} tintColor={C.acc} colors={[C.acc]} /> : undefined}>
        <View style={{ width: '100%', maxWidth: 1080, alignSelf: 'center', gap: large ? 18 : 14 }}>{children}</View>
      </ScrollView>
      {pied ? <BarreAction>{pied}</BarreAction> : null}
    </KeyboardAvoidingView>
  );
}

/** Barre fixée en bas de l'écran pour l'action principale (Enregistrer…), toujours visible. */
export function BarreAction({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: C.panel, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10 + insets.bottom * 0 }}>
      <View style={{ width: '100%', maxWidth: 1080, alignSelf: 'center', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>{children}</View>
    </View>
  );
}

export const Carte = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.carte, style]}>{children}</View>
);
export const Titre = ({ children, style }: { children: React.ReactNode; style?: TextStyle }) => <Text style={[s.titre, style]}>{children}</Text>;
export const Note = ({ children, style }: { children: React.ReactNode; style?: TextStyle }) => <Text style={[s.note, style]}>{children}</Text>;
export const Info = ({ children, ton = 'alerte' }: { children: React.ReactNode; ton?: Ton }) => (
  <View style={[s.info, { backgroundColor: TONS[ton].fond, borderColor: TONS[ton].bord }]}>{children}</View>
);
export const Ligne = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }, style]}>{children}</View>
);

/** Petit titre de section en capitales, avec une action à droite facultative. */
export function SectionTitre({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
      <Text style={s.section}>{children}</Text>{action}
    </View>
  );
}

type Ton = 'ok' | 'alerte' | 'danger' | 'neutre' | 'info';
export const TONS: Record<Ton, { fond: string; texte: string; bord: string }> = {
  ok: { fond: C.okDoux, texte: C.ok, bord: '#cfe6d3' },
  alerte: { fond: C.accDoux, texte: C.accFonce, bord: '#fbdcb4' },
  danger: { fond: C.errDoux, texte: C.err, bord: '#f6cdc6' },
  neutre: { fond: C.soft, texte: C.mute, bord: C.line },
  info: { fond: C.infoDoux, texte: C.info, bord: '#cfdeec' },
};

/** Pastille de statut (validé, à valider, livrée, panne…), identique partout. */
export function Badge({ texte, ton = 'neutre', icone }: { texte: string; ton?: Ton; icone?: NomIcone }) {
  const t = TONS[ton];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.fond, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' }}>
      {icone ? <Ionicons name={icone} size={12} color={t.texte} /> : null}
      <Text style={{ fontFamily: F.sb, fontSize: 12, color: t.texte }}>{texte}</Text>
    </View>
  );
}

/** Chiffre clé : titre, grande valeur, détail ; touchable pour ouvrir l'écran concerné. */
export function Tuile({ titre, valeur, detail, ton = 'neutre', icone, onPress, style, compact }: {
  titre: string; valeur: string; detail?: string; ton?: Ton; icone?: NomIcone; onPress?: () => void; style?: ViewStyle; compact?: boolean;
}) {
  const t = TONS[ton];
  if (compact) {
    // Version resserrée (accueil) : icône + chiffre sur une ligne, titre dessous, détail seulement s'il y a quelque chose à voir.
    return (
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
        style={({ pressed }) => [s.carte, { padding: 14, gap: 4, flexGrow: 1, flexBasis: 150, minWidth: 140, opacity: pressed ? 0.75 : 1 }, style]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: F.chiffre, fontSize: 26, letterSpacing: -0.5, color: ton === 'danger' ? C.err : ton === 'alerte' ? C.accFonce : C.ink }} numberOfLines={1}>{valeur}</Text>
          {icone ? <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: ton === 'neutre' ? C.gris : t.fond, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icone} size={17} color={ton === 'neutre' ? C.ink : t.texte} />
          </View> : null}
        </View>
        <Text style={{ fontFamily: F.sb, fontSize: 13.5, color: C.ink }} numberOfLines={1}>{titre}</Text>
        {detail ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: ton === 'ok' || ton === 'neutre' ? C.faible : C.mute }} numberOfLines={1}>{detail}</Text> : null}
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [s.carte, { padding: 14, gap: 6, flexGrow: 1, flexBasis: 150, minWidth: 150, opacity: pressed ? 0.75 : 1 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icone ? <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: ton === 'neutre' ? C.gris : t.fond, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icone} size={16} color={ton === 'neutre' ? C.ink : t.texte} />
        </View> : null}
        <Text style={{ fontFamily: F.m, fontSize: 13, color: C.mute, flexShrink: 1 }} numberOfLines={2}>{titre}</Text>
      </View>
      <Text style={{ fontFamily: F.chiffre, fontSize: 28, letterSpacing: -0.5, color: ton === 'danger' ? C.err : ton === 'ok' ? C.ok : C.ink }} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {detail ? <Text style={{ fontFamily: F.r, fontSize: 13, color: C.mute }} numberOfLines={2}>{detail}</Text> : null}
    </Pressable>
  );
}

/** Ligne de liste : icône, titre, sous-titre, valeur à droite, chevron si touchable. */
export function LigneListe({ icone, titre, sousTitre, droite, onPress, ton = 'neutre', derniere }: {
  icone?: NomIcone; titre: string; sousTitre?: string; droite?: React.ReactNode; onPress?: () => void; ton?: Ton; derniere?: boolean;
}) {
  const t = TONS[ton];
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: derniere ? 0 : 1, borderBottomColor: C.line, opacity: pressed ? 0.6 : 1 })}>
      {icone ? <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: ton === 'neutre' ? C.gris : t.fond, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={19} color={ton === 'neutre' ? C.ink : t.texte} />
      </View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.sb, fontSize: 15.5, color: C.ink }}>{titre}</Text>
        {sousTitre ? <Text style={{ fontFamily: F.r, fontSize: 13.5, color: C.mute }}>{sousTitre}</Text> : null}
      </View>
      {typeof droite === 'string' ? <Text style={{ fontFamily: F.sb, fontSize: 15, color: C.ink }}>{droite}</Text> : droite}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={C.faible} /> : null}
    </Pressable>
  );
}

/** Écran ou liste vide : une phrase d'aide et l'action pour commencer. */
export function EtatVide({ icone = 'file-tray-outline', titre, texte, action }: { icone?: NomIcone; titre: string; texte?: string; action?: React.ReactNode }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 22, paddingHorizontal: 10 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icone} size={26} color={C.faible} />
      </View>
      <Text style={{ fontFamily: F.sb, fontSize: 16, color: C.ink, textAlign: 'center' }}>{titre}</Text>
      {texte ? <Text style={{ fontFamily: F.r, fontSize: 14, color: C.mute, textAlign: 'center', maxWidth: 420 }}>{texte}</Text> : null}
      {action}
    </View>
  );
}

/** Barre de progression (budget consommé, avancement…). */
export function Jauge({ part, ton }: { part: number; ton?: Ton }) {
  const p = Math.max(0, Math.min(1, part));
  const couleur = ton ? TONS[ton].texte : part > 1 ? C.err : part > 0.8 ? C.acc : C.ok;
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.soft, overflow: 'hidden' }}>
      <View style={{ width: `${p * 100}%`, height: 8, borderRadius: 4, backgroundColor: couleur }} />
    </View>
  );
}

export type Action = { titre: string; icone: NomIcone; onPress: () => void; ton?: Ton; principal?: boolean; detail?: string; masque?: boolean };

/** Grille d'actions à icônes (remplace les rangées de boutons) : 2 par ligne au téléphone, 4 sur ordinateur. */
export function Actions({ actions }: { actions: Action[] }) {
  const large = useLarge();
  const liste = actions.filter(a => !a.masque);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {liste.map(a => {
        const t = TONS[a.ton ?? 'neutre'];
        const fondIcone = a.principal ? 'rgba(0,0,0,0.12)' : a.ton ? t.fond : C.gris;
        const couleurIcone = a.principal ? C.accTxt : a.ton ? t.texte : C.ink;
        return (
          <Pressable key={a.titre} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.titre}
            style={({ pressed }) => [s.carte, { padding: 14, gap: 10, flexBasis: large ? '23%' : liste.length === 3 ? '30%' : '46%', flexGrow: 1, minHeight: 96, justifyContent: 'space-between' },
              a.principal && { backgroundColor: C.acc }, pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] }]}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: fondIcone, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={a.icone} size={21} color={couleurIcone} />
            </View>
            <View style={{ gap: 2 }}>
              <Text style={{ fontFamily: F.sb, fontSize: 15, color: a.principal ? C.accTxt : C.ink }} numberOfLines={2}>{a.titre}</Text>
              {a.detail ? <Text style={{ fontFamily: F.r, fontSize: 12.5, color: a.principal ? 'rgba(0,0,0,0.6)' : C.mute }} numberOfLines={1}>{a.detail}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Bouton({ titre, onPress, type = 'normal', disabled, petit, icone }: {
  titre: string; onPress: () => void; type?: 'principal' | 'normal' | 'danger' | 'discret'; disabled?: boolean; petit?: boolean; icone?: NomIcone;
}) {
  const couleurTxt = type === 'principal' ? C.accTxt : type === 'danger' ? C.err : type === 'discret' ? C.accFonce : C.ink;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.bouton, petit && s.boutonPetit,
        type === 'principal' && { backgroundColor: C.acc, borderColor: C.acc },
        type === 'danger' && { backgroundColor: C.errDoux },
        type === 'discret' && { borderColor: 'transparent', backgroundColor: 'transparent', paddingHorizontal: 6 },
        pressed && { opacity: 0.75, transform: [{ scale: 0.99 }] }, disabled && { opacity: 0.5 },
      ]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {icone ? <Ionicons name={icone} size={petit ? 16 : 19} color={couleurTxt} /> : null}
        <Text style={[s.boutonTxt, petit && { fontSize: 14 }, { color: couleurTxt }]}>{titre}</Text>
      </View>
    </Pressable>
  );
}

export function Champ({ label, value, onChangeText, clavier, placeholder, requis, multiline, style, onBlur, secret, sansMajuscule }: {
  label: string; value: string; onChangeText: (v: string) => void; clavier?: KeyboardTypeOptions;
  placeholder?: string; requis?: boolean; multiline?: boolean; style?: ViewStyle; onBlur?: () => void;
  secret?: boolean; sansMajuscule?: boolean;
}) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[{ minWidth: 150, flexGrow: 1, flexShrink: 1 }, style]}>
      <Text style={s.label}>{label}{requis ? ' *' : ''}</Text>
      <TextInput
        style={[s.input, multiline && { minHeight: 84, textAlignVertical: 'top' }, focus && s.inputFocus]}
        value={value} onChangeText={onChangeText} keyboardType={clavier} placeholder={placeholder}
        placeholderTextColor={C.faible} multiline={multiline} onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); onBlur?.(); }}
        secureTextEntry={secret} autoCapitalize={sansMajuscule || secret ? 'none' : undefined} autoCorrect={sansMajuscule || secret ? false : undefined}
      />
    </View>
  );
}

/** Champ texte avec suggestions tirées des saisies précédentes. */
export function ChampSuggere(props: Parameters<typeof Champ>[0] & { suggestions: string[] }) {
  const [focus, setFocus] = useState(false);
  const liste = useMemo(() => {
    const v = props.value.toLowerCase().trim();
    return props.suggestions.filter(x => x && x.toLowerCase() !== v && (!v || x.toLowerCase().includes(v))).slice(0, 6);
  }, [props.value, props.suggestions]);
  return (
    <View style={[{ minWidth: 150, flexGrow: 1, flexShrink: 1 }, props.style]}>
      <Text style={s.label}>{props.label}{props.requis ? ' *' : ''}</Text>
      <TextInput
        style={[s.input, focus && s.inputFocus]} value={props.value} onChangeText={props.onChangeText} placeholder={props.placeholder}
        placeholderTextColor={C.faible} onFocus={() => setFocus(true)}
        onBlur={() => { setTimeout(() => setFocus(false), 150); props.onBlur?.(); }}
      />
      {focus && liste.length > 0 && (
        <View style={s.suggestions}>
          {liste.map(x => (
            <Pressable key={x} onPress={() => { props.onChangeText(x); setFocus(false); props.onBlur?.(); }} style={s.suggestion}>
              <Text style={{ fontFamily: F.r, fontSize: 15, color: C.ink }}>{x}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Choix entre quelques options, en « pilule » (style iOS). */
export function Segments<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={s.segments}>
      {options.map(o => {
        const actif = value === o.value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: actif }}
            style={[s.segment, actif && s.segmentActif]}>
            <Text style={[s.segmentTxt, actif && { color: C.ink, fontFamily: F.b }]} numberOfLines={2}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Case({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={s.case}>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.acc, false: '#d9d4cd' }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
      <Text style={{ fontFamily: F.r, fontSize: 15.5, color: C.ink, flexShrink: 1 }}>{label}</Text>
    </View>
  );
}

export type Option = { value: string; label: string; groupe?: string; detail?: string };

/** Liste déroulante en plein écran, avec recherche. */
export function Choix({ label, value, options, onChange, placeholder = 'Choisir…', recherche, style }: {
  label: string; value: string; options: Option[]; onChange: (v: string) => void;
  placeholder?: string; recherche?: boolean; style?: ViewStyle;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState('');
  const courant = options.find(o => o.value === value);
  const filtrees = useMemo(() => {
    const n = q.toLowerCase().trim();
    return n ? options.filter(o => `${o.label} ${o.groupe ?? ''} ${o.detail ?? ''}`.toLowerCase().includes(n)) : options;
  }, [q, options]);
  return (
    <View style={[{ minWidth: 150, flexGrow: 1, flexShrink: 1 }, style]}>
      <Text style={s.label}>{label}</Text>
      <Pressable style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]} onPress={() => setOuvert(true)} accessibilityRole="button">
        <Text style={{ flex: 1, fontFamily: F.r, fontSize: 16, color: courant ? C.ink : C.faible }} numberOfLines={1}>{courant?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={C.faible} />
      </Pressable>
      <Modal visible={ouvert} animationType="slide" onRequestClose={() => setOuvert(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ padding: 16, gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={s.titre}>{label}</Text>
              <Bouton titre="Fermer" petit icone="close" onPress={() => setOuvert(false)} />
            </Ligne>
            {recherche && (
              <View style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                <Ionicons name="search" size={18} color={C.faible} />
                <TextInput style={{ flex: 1, fontFamily: F.r, fontSize: 16, color: C.ink, padding: 0 }} value={q} onChangeText={setQ} placeholder="Rechercher…" placeholderTextColor={C.faible} autoFocus />
              </View>
            )}
          </View>
          <FlatList
            data={filtrees}
            keyExtractor={o => o.value}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' }}
            renderItem={({ item, index }) => (
              <View>
                {item.groupe && item.groupe !== filtrees[index - 1]?.groupe && <Text style={s.groupe}>{item.groupe}</Text>}
                <Pressable
                  onPress={() => { onChange(item.value); setOuvert(false); setQ(''); }}
                  style={[s.option, item.value === value && { borderColor: C.acc, backgroundColor: C.accDoux }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, fontFamily: F.m, fontSize: 16, color: C.ink }}>{item.label}</Text>
                    {item.value === value ? <Ionicons name="checkmark-circle" size={20} color={C.acc} /> : null}
                  </View>
                  {item.detail ? <Text style={s.note}>{item.detail}</Text> : null}
                </Pressable>
              </View>
            )}
            ListEmptyComponent={<Text style={[s.note, { padding: 14 }]}>Aucun résultat.</Text>}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const dateDe = (v: string) => { const [y, m, d] = v.split('-').map(Number); return y ? new Date(y, m - 1, d) : new Date(); };
const heureDe = (v: string) => { const [h, m] = v.split(':').map(Number); const d = new Date(); d.setHours(h || 0, m || 0, 0, 0); return d; };

/** Date (AAAA-MM-JJ) ou heure (HH:MM) avec le sélecteur natif du téléphone. */
export function ChampDate({ label, value, onChange, mode = 'date', style }: {
  label: string; value: string; onChange: (v: string) => void; mode?: 'date' | 'time'; style?: ViewStyle;
}) {
  const [ouvert, setOuvert] = useState(false);
  const d = mode === 'date' ? dateDe(value) : heureDe(value);
  const choisi = (x: Date) => onChange(mode === 'date' ? ymd(x) : `${pad(x.getHours())}:${pad(x.getMinutes())}`);
  return (
    <View style={[{ minWidth: 130, flexGrow: 1, flexShrink: 1 }, style]}>
      <Text style={s.label}>{label}</Text>
      {Platform.OS === 'web' ? (
        <View style={[s.input, { justifyContent: 'center' }]}>
          <input type={mode} value={value} step={mode === 'time' ? 300 : undefined} lang="fr-FR"
            onChange={(e) => e.currentTarget.value && onChange(e.currentTarget.value)}
            style={{ border: 'none', background: 'transparent', fontSize: 16, color: C.ink, width: '100%', fontFamily: `${F.r}, system-ui, sans-serif`, padding: 0, outline: 'none' }} />
        </View>
      ) : Platform.OS === 'ios' ? (
        <View style={[s.input, { alignItems: 'flex-start', justifyContent: 'center' }]}>
          <DateTimePicker value={d} mode={mode} display="compact" locale="fr-FR" minuteInterval={5}
            onValueChange={(_e, x) => choisi(x)} />
        </View>
      ) : (
        <>
          <Pressable style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]} onPress={() => setOuvert(true)}>
            <Ionicons name={mode === 'date' ? 'calendar-outline' : 'time-outline'} size={18} color={C.faible} />
            <Text style={{ fontFamily: F.r, fontSize: 16, color: C.ink }}>{mode === 'date' ? fmtDate(value) : value || '--:--'}</Text>
          </Pressable>
          {ouvert && (
            <DateTimePicker value={d} mode={mode} is24Hour
              onValueChange={(_e, x) => { setOuvert(false); choisi(x); }}
              onDismiss={() => setOuvert(false)} />
          )}
        </>
      )}
    </View>
  );
}

// Messages brefs en bas de l'écran (« Saisie enregistrée »), à la place des encadrés de texte.
type Toast = { texte: string; ton: Ton };
const ToastContext = createContext<(texte: string, ton?: Ton) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<Toast | null>(null);
  const op = useRef(new Animated.Value(0)).current;
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const insets = useSafeAreaInsets();
  const montrer = useCallback((texte: string, ton: Ton = 'ok') => {
    setT({ texte, ton });
    clearTimeout(minuteur.current);
    Animated.timing(op, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
    minuteur.current = setTimeout(() => Animated.timing(op, { toValue: 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start(() => setT(null)), 2600);
  }, [op]);
  return (
    <ToastContext.Provider value={montrer}>
      {children}
      {t ? (
        <Animated.View pointerEvents="none" accessibilityLiveRegion="polite"
          style={{ position: 'absolute', left: 16, right: 16, bottom: 90 + insets.bottom, alignItems: 'center', opacity: op }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.nuit, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 520, ...OMBRE }}>
            <Ionicons name={t.ton === 'danger' ? 'alert-circle' : t.ton === 'alerte' ? 'information-circle' : 'checkmark-circle'} size={20}
              color={t.ton === 'danger' ? '#ff8a75' : t.ton === 'alerte' ? C.acc : '#7fd48a'} />
            <Text style={{ fontFamily: F.m, fontSize: 15, color: '#fff', flexShrink: 1 }}>{t.texte}</Text>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export const s = StyleSheet.create({
  carte: { backgroundColor: C.panel, borderRadius: 18, padding: 18, gap: 12, ...OMBRE },
  titre: { fontFamily: F.titre, fontSize: 20, color: C.ink, letterSpacing: -0.4 },
  section: { fontFamily: F.titre, fontSize: 17, color: C.ink, letterSpacing: -0.3 },
  note: { fontFamily: F.r, fontSize: 14, color: C.mute, lineHeight: 20 },
  info: { borderWidth: 0, borderRadius: 14, padding: 14, gap: 4 },
  label: { fontFamily: F.m, fontSize: 13.5, color: C.mute, marginBottom: 6 },
  input: { minHeight: 50, borderWidth: 1.5, borderColor: 'transparent', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, fontFamily: F.r, color: C.ink, backgroundColor: C.champ },
  inputFocus: { borderColor: C.acc, backgroundColor: C.panel, ...(Platform.OS === 'web' ? ({ boxShadow: '0 0 0 3px rgba(240,135,0,0.15)', outlineStyle: 'none' } as object) : {}) },
  bouton: { minHeight: 50, paddingHorizontal: 20, borderRadius: 14, borderWidth: 0, backgroundColor: C.gris, alignItems: 'center', justifyContent: 'center' },
  boutonPetit: { minHeight: 38, paddingHorizontal: 14, borderRadius: 11 },
  boutonTxt: { fontFamily: F.sb, fontSize: 15.5, color: C.ink },
  segments: { flexDirection: 'row', backgroundColor: C.gris, borderRadius: 13, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 6 },
  segmentActif: { backgroundColor: C.panel, ...OMBRE },
  segmentTxt: { fontFamily: F.sb, fontSize: 15, color: C.mute, textAlign: 'center' },
  case: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, minWidth: 150, flexGrow: 1, flexShrink: 1 },
  suggestions: { borderWidth: 0, borderColor: C.line, borderRadius: 14, backgroundColor: C.panel, marginTop: 4, overflow: 'hidden', ...OMBRE },
  suggestion: { paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: C.soft },
  groupe: { fontFamily: F.titreSb, fontSize: 15, color: C.mute, marginTop: 16, marginBottom: 8 },
  option: { backgroundColor: C.panel, borderRadius: 14, borderWidth: 0, borderColor: C.line, padding: 15, marginBottom: 8, gap: 2 },
  tag: { fontFamily: F.b, fontSize: 11.5, color: '#fff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden', alignSelf: 'flex-start', letterSpacing: 0.3 },
});
