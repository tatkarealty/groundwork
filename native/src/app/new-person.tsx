// Add a person, or edit name, phone, email and source (params.id).
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useData } from '@/lib/data';
import { SOURCES, uid, iso } from '@shared/lib.js';
import { C, Chip } from '@/components/ui';
import { Field, Group } from '@/components/form';

export default function NewPerson() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { s, dispatch, toast, account } = useData();
  const edit = id ? s.contacts.find((x: any) => x.id === id) : null;
  const [first, setFirst] = useState(edit?.first || '');
  const [last, setLast] = useState(edit?.last || '');
  const [phone, setPhone] = useState(edit?.phones?.[0]?.v || '');
  const [email, setEmail] = useState(edit?.emails?.[0]?.v || '');
  const [source, setSource] = useState(edit?.source || '');
  const ok = (first.trim() || last.trim()) && (phone.trim() || email.trim());
  const save = () => {
    if (!ok) return;
    const phones = phone.trim() ? [{ ...(edit?.phones?.[0] || { label: 'Mobile' }), v: phone.replace(/\D/g, '') }, ...(edit?.phones || []).slice(1)] : (edit?.phones || []).slice(1);
    const emails = email.trim() ? [{ ...(edit?.emails?.[0] || { label: 'Personal' }), v: email.trim() }, ...(edit?.emails || []).slice(1)] : (edit?.emails || []).slice(1);
    if (edit) {
      dispatch({ type: 'contact/update', id: edit.id, patch: { first: first.trim(), last: last.trim(), phones, emails, source: source || edit.source } });
      toast('Saved'); router.back(); return;
    }
    const src = source || 'Other';
    const rule = s.leadFlow.find((r: any) => r.source === src);
    const sides = account?.sides?.includes('res') || !account?.sides ? ['res'] : ['com'];
    const contact = {
      id: uid('c'), first: first.trim(), last: last.trim(), stage: 'Lead', source: src, agentId: rule?.agentId || s.me, phones, emails,
      address: '', lender: '', timeframe: '', priceMin: null, priceMax: null, tags: [], background: '', details: {}, sides, created: iso(Date.now()), lastComm: null,
    };
    dispatch({ type: 'contact/add', contact, planId: rule?.planId || null });
    toast(rule?.planId ? 'Added. Action plan started.' : 'Added');
    router.replace(`/person/${contact.id}`);
  };
  return (
    <>
      <Stack.Screen options={{ title: edit ? 'Edit person' : 'New person', headerLeft: () => <Pressable onPress={() => router.back()} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Cancel</Text></Pressable>, headerRight: () => <Pressable onPress={save} disabled={!ok} hitSlop={10}><Text style={{ color: ok ? C.blue : C.dim, fontSize: 17, fontWeight: '700' }}>{edit ? 'Save' : 'Add'}</Text></Pressable> }} />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Group>
          <Field label="First name" value={first} onChangeText={setFirst} autoFocus={!edit} autoCapitalize="words" textContentType="givenName" />
          <Field label="Last name" value={last} onChangeText={setLast} autoCapitalize="words" textContentType="familyName" />
        </Group>
        <Group>
          <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" />
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" />
        </Group>
        <Group title="Lead source">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>
            {[...SOURCES.filter((x: string) => x !== 'Import'), 'Other'].map((x: string) => <Chip key={x} label={x} on={source === x} onPress={() => setSource(x)} />)}
          </View>
        </Group>
      </ScrollView>
    </>
  );
}
