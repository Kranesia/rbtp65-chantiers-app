import React, { useMemo, useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type KeyboardTypeOptions, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { pad, ymd, fmtDate } from '../lib/calc';

export const C = {
  // Couleurs RBTP65 : anthracite et orange du logo. Le rouge est réservé aux erreurs et suppressions.
  bg: '#ebe9e6', ink: '#333333', mute: '#5f5a53', panel: '#ffffff', line: '#d6d1c9',
  acc: '#f08700', accTxt: '#1d1d1d', soft: '#f4f2ef', brun: '#6b5d4f', err: '#c8371e',
};

export function Ecran({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export const Carte = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[s.carte, style]}>{children}</View>
);
export const Titre = ({ children }: { children: React.ReactNode }) => <Text style={s.titre}>{children}</Text>;
export const Note = ({ children }: { children: React.ReactNode }) => <Text style={s.note}>{children}</Text>;
export const Info = ({ children }: { children: React.ReactNode }) => <View style={s.info}>{children}</View>;
export const Ligne = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => (
  <View style={[{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }, style]}>{children}</View>
);

export function Bouton({ titre, onPress, type = 'normal', disabled, petit }: {
  titre: string; onPress: () => void; type?: 'principal' | 'normal' | 'danger'; disabled?: boolean; petit?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.bouton, petit && s.boutonPetit,
        type === 'principal' && { backgroundColor: C.acc, borderColor: C.acc },
        type === 'danger' && { borderColor: C.err },
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      <Text style={[s.boutonTxt, petit && { fontSize: 14 }, type === 'principal' && { color: C.accTxt }, type === 'danger' && { color: C.err }]}>{titre}</Text>
    </Pressable>
  );
}

export function Champ({ label, value, onChangeText, clavier, placeholder, requis, multiline, style, onBlur, secret, sansMajuscule }: {
  label: string; value: string; onChangeText: (v: string) => void; clavier?: KeyboardTypeOptions;
  placeholder?: string; requis?: boolean; multiline?: boolean; style?: ViewStyle; onBlur?: () => void;
  secret?: boolean; sansMajuscule?: boolean;
}) {
  return (
    <View style={[{ minWidth: 150, flexGrow: 1, flexShrink: 1 }, style]}>
      <Text style={s.label}>{label}{requis ? ' *' : ''}</Text>
      <TextInput
        style={[s.input, multiline && { minHeight: 70, textAlignVertical: 'top' }]}
        value={value} onChangeText={onChangeText} keyboardType={clavier} placeholder={placeholder}
        placeholderTextColor="#9a948c" multiline={multiline} onBlur={onBlur}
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
        style={s.input} value={props.value} onChangeText={props.onChangeText} placeholder={props.placeholder}
        placeholderTextColor="#9a948c" onFocus={() => setFocus(true)}
        onBlur={() => { setTimeout(() => setFocus(false), 150); props.onBlur?.(); }}
      />
      {focus && liste.length > 0 && (
        <View style={s.suggestions}>
          {liste.map(x => (
            <Pressable key={x} onPress={() => { props.onChangeText(x); setFocus(false); props.onBlur?.(); }} style={s.suggestion}>
              <Text style={{ fontSize: 15 }}>{x}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function Segments<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={s.segments}>
      {options.map((o, i) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)}
          style={[s.segment, i > 0 && { borderLeftWidth: 1, borderLeftColor: C.ink }, value === o.value && { backgroundColor: C.acc }]}>
          <Text style={[s.segmentTxt, value === o.value && { color: C.accTxt }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Case({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={s.case}>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.acc, false: C.line }} thumbColor="#fff" {...({ activeThumbColor: '#fff' } as object)} />
      <Text style={{ fontSize: 16, color: C.ink }}>{label}</Text>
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
      <Pressable style={[s.input, { justifyContent: 'center' }]} onPress={() => setOuvert(true)} accessibilityRole="button">
        <Text style={{ fontSize: 16, color: courant ? C.ink : '#9a948c' }} numberOfLines={1}>{courant?.label ?? placeholder}</Text>
      </Pressable>
      <Modal visible={ouvert} animationType="slide" onRequestClose={() => setOuvert(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ padding: 14, gap: 10 }}>
            <Ligne style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={s.titre}>{label}</Text>
              <Bouton titre="Fermer" petit onPress={() => setOuvert(false)} />
            </Ligne>
            {recherche && (
              <TextInput style={s.input} value={q} onChangeText={setQ} placeholder="Rechercher…" placeholderTextColor="#9a948c" autoFocus />
            )}
          </View>
          <FlatList
            data={filtrees}
            keyExtractor={o => o.value}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 40 }}
            renderItem={({ item, index }) => (
              <View>
                {item.groupe && item.groupe !== filtrees[index - 1]?.groupe && <Text style={s.groupe}>{item.groupe}</Text>}
                <Pressable
                  onPress={() => { onChange(item.value); setOuvert(false); setQ(''); }}
                  style={[s.option, item.value === value && { borderColor: C.acc, borderWidth: 2 }]}>
                  <Text style={{ fontSize: 16, color: C.ink }}>{item.label}</Text>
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
    <View style={[{ minWidth: 140, flexGrow: 1, flexShrink: 1 }, style]}>
      <Text style={s.label}>{label}</Text>
      {Platform.OS === 'web' ? (
        <View style={[s.input, { justifyContent: 'center' }]}>
          <input type={mode} value={value} step={mode === 'time' ? 300 : undefined}
            onChange={(e) => e.currentTarget.value && onChange(e.currentTarget.value)}
            style={{ border: 'none', background: 'transparent', fontSize: 16, color: C.ink, width: '100%', fontFamily: 'inherit', padding: 0 }} />
        </View>
      ) : Platform.OS === 'ios' ? (
        <View style={[s.input, { alignItems: 'flex-start', justifyContent: 'center' }]}>
          <DateTimePicker value={d} mode={mode} display="compact" locale="fr-FR" minuteInterval={5}
            onValueChange={(_e, x) => choisi(x)} />
        </View>
      ) : (
        <>
          <Pressable style={[s.input, { justifyContent: 'center' }]} onPress={() => setOuvert(true)}>
            <Text style={{ fontSize: 16 }}>{mode === 'date' ? fmtDate(value) : value || '--:--'}</Text>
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

export const s = StyleSheet.create({
  carte: { backgroundColor: C.panel, borderRadius: 8, borderWidth: 1, borderColor: C.line, padding: 14, gap: 12 },
  titre: { fontSize: 21, fontWeight: '700', color: C.ink },
  note: { fontSize: 14, color: C.mute },
  info: { backgroundColor: C.soft, borderLeftWidth: 4, borderLeftColor: C.acc, borderRadius: 4, padding: 10, gap: 2 },
  label: { fontSize: 14, fontWeight: '500', color: C.mute, marginBottom: 4 },
  input: { minHeight: 46, borderWidth: 1, borderColor: C.line, borderRadius: 5, paddingHorizontal: 11, paddingVertical: 9, fontSize: 16, color: C.ink, backgroundColor: C.panel },
  bouton: { minHeight: 46, paddingHorizontal: 16, borderRadius: 5, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, alignItems: 'center', justifyContent: 'center' },
  boutonPetit: { minHeight: 38, paddingHorizontal: 10 },
  boutonTxt: { fontSize: 16, fontWeight: '600', color: C.ink },
  segments: { flexDirection: 'row', borderWidth: 1, borderColor: C.ink, borderRadius: 7, overflow: 'hidden' },
  segment: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel },
  segmentTxt: { fontSize: 16, fontWeight: '700', color: C.ink },
  case: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, minWidth: 150, flexGrow: 1, flexShrink: 1 },
  suggestions: { borderWidth: 1, borderColor: C.line, borderRadius: 5, backgroundColor: C.panel, marginTop: 2 },
  suggestion: { paddingVertical: 11, paddingHorizontal: 11, borderBottomWidth: 1, borderBottomColor: C.soft },
  groupe: { fontSize: 13, fontWeight: '700', color: C.mute, marginTop: 14, marginBottom: 6 },
  option: { backgroundColor: C.panel, borderRadius: 6, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 6 },
  tag: { fontSize: 12, fontWeight: '700', color: '#fff', paddingHorizontal: 7, paddingVertical: 1, borderRadius: 3, overflow: 'hidden', alignSelf: 'flex-start' },
});
