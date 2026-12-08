import React from 'react';
import { Tabs } from 'expo-router';
import { useData } from '@/lib/data';
import { dueCount, unreadCount } from '@/lib/counts';
import { C, Icon } from '@/components/ui';

// Web preview only (the iPhone app uses the native tab bar in _layout.tsx).
export default function TabsLayout() {
  const { s } = useData();
  const unread = unreadCount(s), dueNow = dueCount(s);
  const icon = (n: string) => ({ color }: { color: any }) => <Icon name={n} size={22} color={String(color)} />;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.blue }}>
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', tabBarIcon: icon('inbox'), tabBarBadge: unread || undefined }} />
      <Tabs.Screen name="people" options={{ title: 'People', tabBarIcon: icon('people') }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks', tabBarIcon: icon('tasks'), tabBarBadge: dueNow || undefined }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: icon('cal') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('more') }} />
    </Tabs>
  );
}
