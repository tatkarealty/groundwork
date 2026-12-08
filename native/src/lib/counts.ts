import { dayDiff } from '@shared/lib.js';
export const unreadCount = (s: any) => s.contacts.filter((c: any) => c.unread).length;
export const dueCount = (s: any) => s.tasks.filter((t: any) => !t.done && t.agentId === s.me && dayDiff(t.due) <= 0).length;
