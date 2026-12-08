import React from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { C } from './ui';

export function Field({ label, ...p }: { label: string } & TextInputProps) {
  return (
    <View style={f.row}>
      <Text style={f.lab}>{label}</Text>
      <TextInput style={f.in} placeholderTextColor={C.dim} {...p} />
    </View>
  );
}
// A date row: value is 'YYYY-MM-DD' or ''. Tap to pick; "Clear" removes it.
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const ymd = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const asDate = (v: string) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  return (
    <View style={f.row}>
      <Text style={f.lab}>{label}</Text>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 }}>
        {Platform.OS === 'web'
          ? React.createElement('input', { type: 'date', value, onChange: (e: any) => onChange(e.target.value), style: { fontSize: 16, border: 0, padding: 8 } })
          : value ? <DateTimePicker value={asDate(value)} mode="date" display="compact" onChange={(_, d) => d && onChange(ymd(d))} accentColor={C.blue} />
          : <Pressable onPress={() => onChange(ymd(new Date()))} hitSlop={8}><Text style={{ color: C.blue, fontSize: 16 }}>Add date</Text></Pressable>}
        {!!value && <Pressable onPress={() => onChange('')} hitSlop={8}><Text style={{ color: C.dim, fontSize: 15 }}>Clear</Text></Pressable>}
      </View>
    </View>
  );
}
export function Group({ children, title }: { children: React.ReactNode; title?: string }) {
  return <>{title && <Text style={f.gt}>{title}</Text>}<View style={f.group}>{children}</View></>;
}
const f = StyleSheet.create({
  group: { backgroundColor: C.card, borderRadius: 12, overflow: 'hidden', marginBottom: 18 },
  gt: { fontSize: 13, color: C.muted, marginLeft: 16, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  lab: { width: 112, fontSize: 16, color: C.text },
  in: { flex: 1, fontSize: 16, color: C.text, paddingVertical: 12 },
});
export const formStyles = f;
