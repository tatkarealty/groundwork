import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { C } from './ui';

export function Field({ label, ...p }: { label: string } & TextInputProps) {
  return (
    <View style={f.row}>
      <Text style={f.lab}>{label}</Text>
      <TextInput style={f.in} placeholderTextColor={C.dim} {...p} />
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
  lab: { width: 96, fontSize: 16, color: C.text },
  in: { flex: 1, fontSize: 16, color: C.text, paddingVertical: 12 },
});
export const formStyles = f;
