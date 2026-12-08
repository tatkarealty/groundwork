// Groundwork's shared web logic lives in ../src as plain JavaScript.
declare module '@shared/store.js' { export const reducer: (s: any, a: any) => any; export const act: (contactId: string, type: string, body: string, x?: any) => any; }
declare module '@shared/seed.js' { export const emptyState: () => any; export const makeSeed: () => any; }
declare module '@shared/records.js' { export const fromRecords: (rows: any[]) => any; export const toRecords: (s: any) => any[]; export const diff: (a: any, b: any) => { upserts: any[]; deletes: any[] }; }
declare module '@shared/lib.js' {
  export const STAGES: string[]; export const STAGE_TONE: Record<string, string>; export const CALL_OUTCOMES: string[]; export const TASK_TYPES: string[]; export const SOURCES: string[];
  export const DAY: number; export const iso: (t: any) => string; export const uid: (p: string) => string; export const fill: (t: string, c: any, agent: any) => string;
  export const fullName: (c: any) => string; export const phoneFmt: (p: string) => string; export const primaryPhone: (c: any) => string; export const primaryEmail: (c: any) => string;
  export const ago: (t: string | null) => string; export const due: (t: string) => string; export const stamp: (t: string) => string; export const time: (t: string) => string; export const shortDate: (t: string) => string;
  export const dayDiff: (t: any) => number; export const sameDay: (a: any, b: any) => boolean; export const startOfDay: (t?: any) => number;
}
declare module '@shared/ctx.js' { export const SMART: any[]; export const listTest: (s: any, id: string) => (c: any) => boolean; export const lastActivity: (s: any, id: string) => string | null; export const userName: (s: any, id: string) => string; export const contactOf: (s: any, id: string) => any; }
declare module '@shared/comm.js' { export const optedOut: (s: any, phone: string) => boolean; export const TEXT_STATUS: Record<string, string>; export const isEscrowEmail: (a: any) => boolean; }
