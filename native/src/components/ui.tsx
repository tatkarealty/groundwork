// Shared look: Groundwork's blue and near-black, iOS system grays, SF Symbols.
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle, type TextStyle } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { STAGE_TONE } from '@shared/lib.js';

export const C = {
  blue: '#0099d7', blueDark: '#0072a8', blueWash: '#e3f3fb',
  ink: '#0b0d10', text: '#151a20', muted: '#5b6670', dim: '#8a939c',
  bg: '#f2f3f6', card: '#ffffff', line: '#e3e6ea', line2: '#cfd5db',
  good: '#1f9d5c', goodWash: '#e3f5ec', warn: '#b7791f', warnWash: '#fbf1df', bad: '#d6453d', badWash: '#fbe8e6',
};

const ICONS: Record<string, [string, string]> = {
  phone: ['phone.fill', 'call'], text: ['message.fill', 'chat'], mail: ['envelope.fill', 'mail'], note: ['square.and.pencil', 'edit_note'],
  inbox: ['tray.fill', 'inbox'], people: ['person.2.fill', 'group'], tasks: ['checklist', 'checklist'], cal: ['calendar', 'calendar_month'],
  more: ['ellipsis.circle.fill', 'more_horiz'], plus: ['plus', 'add'], search: ['magnifyingglass', 'search'], check: ['checkmark', 'check'],
  chevron: ['chevron.right', 'chevron_right'], user: ['person.crop.circle', 'person'], clock: ['clock', 'schedule'], home: ['house', 'home'],
  tag: ['tag', 'sell'], copy: ['doc.on.doc', 'content_copy'], edit: ['pencil', 'edit'], out: ['rectangle.portrait.and.arrow.right', 'logout'],
  safari: ['safari', 'open_in_browser'], up: ['arrow.up', 'arrow_upward'], lead: ['sparkles', 'auto_awesome'], money: ['dollarsign.circle', 'paid'],
  stage: ['flag', 'flag'], appt: ['calendar.badge.clock', 'event'], deal: ['briefcase', 'work'], plan: ['list.bullet.rectangle', 'list_alt'],
  folder: ['folder', 'folder'], chart: ['chart.bar', 'bar_chart'], gear: ['gearshape', 'settings'], dash: ['square.grid.2x2', 'dashboard'], sign: ['signature', 'draw'],
  x: ['xmark', 'close'], camera: ['camera.fill', 'photo_camera'], photo: ['photo.on.rectangle', 'image'], doc: ['doc.text', 'description'],
  bell: ['bell', 'notifications'], trend: ['chart.line.uptrend.xyaxis', 'trending_up'], link: ['link', 'link'], key: ['key', 'key'],
};
export const sf = (k: string) => (ICONS[k] || ICONS.note)[0];

export function Icon({ name, size = 18, color = C.text }: { name: string; size?: number; color?: string }) {
  const [ios, web] = ICONS[name] || ICONS.note;
  return <SymbolView name={{ ios: ios as any, android: web as any, web: web as any }} size={size} tintColor={color} resizeMode="scaleAspectFit" style={{ width: size, height: size }} fallback={<Text style={{ fontSize: size * 0.8, color, width: size, textAlign: 'center' }}>•</Text>} />;
}

const AV = ['#e8774a', '#4eaddd', '#8b7cf6', '#3fb97a', '#e3a33b', '#ec5f56', '#2fb3a6', '#c56cd6'];
export const colorFor = (id = '') => AV[[...id].reduce((t, ch) => t + ch.charCodeAt(0), 0) % AV.length];
export function Avatar({ c, size = 42 }: { c: any; size?: number }) {
  const ini = ((c?.first || c?.name || '?')[0] + ((c?.last || '')[0] || '')).toUpperCase();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(c?.id), alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{ini}</Text></View>;
}

const TONES: Record<string, [string, string]> = { good: [C.goodWash, C.good], blue: [C.blueWash, C.blueDark], warn: [C.warnWash, C.warn], solid: [C.text, '#fff'], dim: ['#eef0f2', C.dim], '': ['#eef0f2', C.muted] };
export const stageColors = (stage: string) => TONES[STAGE_TONE[stage] || ''] || TONES[''];
export function StagePill({ stage, big }: { stage: string; big?: boolean }) {
  const [bg, fg] = stageColors(stage);
  return <View style={[s.pill, { backgroundColor: bg }, big && { paddingHorizontal: 12, paddingVertical: 5 }]}><Text style={[s.pillT, { color: fg }, big && { fontSize: 14 }]}>{stage}</Text></View>;
}

export function Pill({ children, tone = '' }: { children: React.ReactNode; tone?: string }) {
  const [bg, fg] = TONES[tone] || TONES[''];
  return <View style={[s.pill, { backgroundColor: bg }]}><Text style={[s.pillT, { color: fg }]}>{children}</Text></View>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function SectionTitle({ children, right, tone }: { children: React.ReactNode; right?: React.ReactNode; tone?: 'bad' }) {
  return <View style={s.secH}><Text style={[s.secT, tone === 'bad' && { color: C.bad }]}>{children}</Text>{right}</View>;
}
export function Empty({ children, small }: { children: React.ReactNode; small?: boolean }) {
  return <Text style={[s.empty, small && { paddingVertical: 16, fontSize: 14 }]}>{children}</Text>;
}

export function Chip({ label, on, count, onPress }: { label: string; on?: boolean; count?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text style={[s.chipT, on && { color: '#fff' }]}>{label}</Text>
      {!!count && <View style={[s.chipN, on && { backgroundColor: 'rgba(255,255,255,.25)' }]}><Text style={[s.chipNT, on && { color: '#fff' }]}>{count}</Text></View>}
    </Pressable>
  );
}

export function Segmented({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <View style={s.seg}>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={[s.segB, value === k && s.segOn]} accessibilityRole="tab" accessibilityState={{ selected: value === k }}>
          <Text style={[s.segT, value === k && { color: C.text }]}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Button({ title, onPress, disabled, kind = 'primary', icon, style }: { title: string; onPress: () => void; disabled?: boolean; kind?: 'primary' | 'secondary' | 'good' | 'danger'; icon?: string; style?: ViewStyle }) {
  const bg = { primary: C.blue, secondary: C.card, good: C.good, danger: C.card }[kind];
  const fg = { primary: '#fff', secondary: C.blue, good: '#fff', danger: C.bad }[kind];
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, kind !== 'primary' && kind !== 'good' && { borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 }, style]}>
      {icon && <Icon name={icon} size={17} color={fg} />}<Text style={[s.btnT, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <View pointerEvents="none" style={s.toastWrap}><View style={s.toast}><Text style={s.toastT}>{msg}</Text></View></View>;
}

export const text = StyleSheet.create({
  name: { fontSize: 16.5, fontWeight: '600', color: C.text },
  sub: { fontSize: 13.5, color: C.muted },
  dim: { fontSize: 13, color: C.dim },
  body: { fontSize: 15.5, color: C.text, lineHeight: 21 },
}) as Record<string, TextStyle>;

const s = StyleSheet.create({
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, alignSelf: 'flex-start' },
  pillT: { fontSize: 11.5, fontWeight: '600' },
  card: { backgroundColor: C.card, borderRadius: 14, overflow: 'hidden', marginBottom: 12 },
  secH: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8, marginHorizontal: 4 },
  secT: { fontSize: 13, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  empty: { textAlign: 'center', color: C.dim, paddingVertical: 36, paddingHorizontal: 20, fontSize: 15 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: C.card, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line2 },
  chipOn: { backgroundColor: C.blue, borderColor: C.blue },
  chipT: { fontSize: 14, fontWeight: '500', color: C.text },
  chipN: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 9, backgroundColor: C.blueWash },
  chipNT: { fontSize: 12, fontWeight: '700', color: C.blueDark },
  seg: { flexDirection: 'row', padding: 2, borderRadius: 9, backgroundColor: '#e4e6ea' },
  segB: { flex: 1, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', ...Platform.select({ ios: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }, default: { elevation: 1 } }) },
  segT: { fontSize: 14, fontWeight: '600', color: C.muted },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 12, paddingHorizontal: 18 },
  btnT: { fontSize: 16.5, fontWeight: '600' },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center' },
  toast: { backgroundColor: 'rgba(20,24,30,.94)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, maxWidth: '86%' },
  toastT: { color: '#fff', fontWeight: '600', fontSize: 14.5, textAlign: 'center' },
});
