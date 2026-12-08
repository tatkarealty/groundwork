// Simple grouped-list rows and stat tiles used by the dashboard, deals, signings and reporting.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, Icon } from './ui';

export function Row({ title, sub, right, left, onPress, first, chevron, tone }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; left?: React.ReactNode; onPress?: () => void; first?: boolean; chevron?: boolean; tone?: 'bad' | 'blue' }) {
  const body = (
    <>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[l.t, tone === 'blue' && { color: C.blue }, tone === 'bad' && { color: C.bad }]} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={l.s} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {typeof right === 'string' ? <Text style={l.r}>{right}</Text> : right}
      {chevron && <Icon name="chevron" size={13} color={C.dim} />}
    </>
  );
  if (!onPress) return <View style={[l.row, !first && l.sep]}>{body}</View>;
  return <Pressable onPress={onPress} style={({ pressed }) => [l.row, !first && l.sep, pressed && { backgroundColor: '#f4f5f7' }]}>{body}</Pressable>;
}

export function Tiles({ items }: { items: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'bad' | 'good' | 'blue' | 'warn'; onPress?: () => void }[] }) {
  return (
    <View style={l.tiles}>
      {items.map((t, i) => (
        <Pressable key={i} onPress={t.onPress} disabled={!t.onPress} style={({ pressed }) => [l.tile, pressed && { opacity: 0.8 }]}>
          <Text style={l.tl} numberOfLines={1}>{t.label}</Text>
          <Text style={[l.tv, t.tone && { color: { bad: C.bad, good: C.good, blue: C.blue, warn: C.warn }[t.tone] }]} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text>
          {t.sub ? <Text style={l.ts} numberOfLines={2}>{t.sub}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

export const listStyles = StyleSheet.create({ sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line } });

const l = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 10 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  t: { fontSize: 15.5, color: C.text },
  s: { fontSize: 13, color: C.dim, marginTop: 1 },
  r: { fontSize: 13.5, color: C.muted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  tile: { width: '48.4%', flexGrow: 1, backgroundColor: C.card, borderRadius: 14, padding: 12, minHeight: 96 },
  tl: { fontSize: 12, fontWeight: '600', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.3 },
  tv: { fontSize: 26, fontWeight: '700', color: C.text, marginTop: 4 },
  ts: { fontSize: 12.5, color: C.dim, marginTop: 2 },
});
