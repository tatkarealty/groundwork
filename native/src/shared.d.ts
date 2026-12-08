// Groundwork's shared web logic lives in ../src as plain JavaScript.
declare module '@shared/store.js' { export const reducer: (s: any, a: any) => any; export const act: (contactId: string, type: string, body: string, x?: any) => any; }
declare module '@shared/seed.js' { export const emptyState: () => any; export const makeSeed: () => any; }
declare module '@shared/records.js' { export const fromRecords: (rows: any[]) => any; export const toRecords: (s: any) => any[]; export const diff: (a: any, b: any) => { upserts: any[]; deletes: any[] }; }
declare module '@shared/lib.js' {
  export const STAGES: string[]; export const STAGE_TONE: Record<string, string>; export const CALL_OUTCOMES: string[]; export const TASK_TYPES: string[]; export const SOURCES: string[];
  export const DAY: number; export const iso: (t: any) => string; export const uid: (p: string) => string; export const fill: (t: string, c: any, agent: any) => string;
  export const fullName: (c: any) => string; export const phoneFmt: (p: string) => string; export const primaryPhone: (c: any) => string; export const primaryEmail: (c: any) => string;
  export const ago: (t: string | null) => string; export const due: (t: string) => string; export const stamp: (t: string) => string; export const time: (t: string) => string; export const shortDate: (t: string) => string;
  export const PIPELINES: Record<string, { name: string; stages: string[] }>; export const money: (n: any) => string; export const moneyFull: (n: any) => string; export const daysSince: (t: any) => number; export const dateInput: (d: any) => string;
  export const dayDiff: (t: any) => number; export const sameDay: (a: any, b: any) => boolean; export const startOfDay: (t?: any) => number;
  export const num: (v: any) => number | null; export const fromInputs: (date: string, t?: string) => string;
}
declare module '@shared/ctx.js' { export const SMART: any[]; export const listTest: (s: any, id: string) => (c: any) => boolean; export const lastActivity: (s: any, id: string) => string | null; export const userName: (s: any, id: string) => string; export const contactOf: (s: any, id: string) => any;
  export const allDeals: (s: any, o?: { commercial?: boolean }) => any[]; export const gciOf: (d: any) => number; export const canReview: (account: any) => boolean; export const reviewQueue: (s: any, account: any, external?: string[]) => any[]; }
declare module '@shared/comm.js' { export const optedOut: (s: any, phone: string) => boolean; export const TEXT_STATUS: Record<string, string>; export const isEscrowEmail: (a: any) => boolean; }
declare module '@shared/txdata.js' {
  export const TX_TYPES: Record<string, { name: string; side: 'res' | 'com'; items: { key: string; name: string; required: boolean; hint: string }[]; dates: string[] }>;
  export const DATE_LABELS: Record<string, string>; export const PARTY_ROLES: string[]; export const DOC_STATUS: Record<string, { label: string; tone: string }>;
  export const reviewDaysLeft: (submittedAt: string, now?: number) => number;
}
declare module '@shared/esigndata.js' { export const ENV_STATUS: Record<string, { label: string; tone: string }>; export const SIGNER_STATUS: Record<string, string>; }
