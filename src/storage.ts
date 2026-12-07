import {
  dayKey,
  type FocusLog,
  type Goal,
  type Habit,
  type Mission,
  type Reward,
} from "./operations";
import type { Redemption } from "./OperationPages";
import type { AttributeEvent, Profile } from "./PlayerSystems";
import { groups, makeNotice, type Group, type SystemNotice } from "./SystemWindows";
import {
  defaultPrivacySettings,
  normalizeHandle,
  normalizePlayerName,
  rankFromLevel,
  type ActivePeer,
  type ChatMessage,
  type CommunityReport,
  type PrivacySettings,
  type RankCode,
} from "./community";

export const SCHEMA_VERSION = 1;
export const META_STORAGE_KEY = "ascend.meta.v1";
export const COLLECTIONS_FALLBACK_KEY = "ascend.collections.v1";
export const ACTIVE_TABS_KEY = "ascend.activeTabs.v1";
export const SHARED_CHAT_KEY = "ascend.chat.v1";
const TAB_ID_SESSION_KEY = "ascend.tabId";
const TAB_IDENTITY_SESSION_KEY = "ascend.tabIdentity";
export const DB_NAME = "ascend-db";
export const DB_VERSION = 1;
export const STORE_NAME = "collections";
const COLLECTION_RECORD_KEY = "user-data";

const metaStorageKey = (accountId?: string) =>
  accountId ? `${META_STORAGE_KEY}.${accountId}` : META_STORAGE_KEY;
const collectionsFallbackKey = (accountId?: string) =>
  accountId ? `${COLLECTIONS_FALLBACK_KEY}.${accountId}` : COLLECTIONS_FALLBACK_KEY;
const collectionsRecordKey = (accountId?: string) =>
  accountId ? `${COLLECTION_RECORD_KEY}:${accountId}` : COLLECTION_RECORD_KEY;

export type LocalMeta = {
  version: number;
  updatedAt: string;
  onboardingCompleted: boolean;
  firstSeenAt: string;
  profile: Omit<Profile, "avatar">;
  privacy: PrivacySettings;
  title: string;
};

export type CommunityLocalState = {
  friendIds: string[];
  blockedIds: string[];
  reports: CommunityReport[];
};

export type LocalCollections = {
  version: number;
  updatedAt: string;
  avatarData: string;
  missions: Mission[];
  goals: Goal[];
  habits: Habit[];
  rewards: Reward[];
  focus: FocusLog[];
  events: AttributeEvent[];
  redemptions: Redemption[];
  achievementHistory: Record<string, string>;
  messages: SystemNotice[];
  chatMessages: ChatMessage[];
  community: CommunityLocalState;
};

export type AscendBackupFile = {
  app: "ASCEND";
  schemaVersion: number;
  exportedAt: string;
  meta: LocalMeta;
  collections: LocalCollections;
};

export const defaultProfileMeta: Omit<Profile, "avatar"> = {
  name: "Jogador",
  username: "@jogador",
  alerts: true,
  reminder: "",
  motion: true,
};

export function createDefaultMeta(now = new Date()): LocalMeta {
  const iso = now.toISOString();
  return {
    version: SCHEMA_VERSION,
    updatedAt: iso,
    onboardingCompleted: false,
    firstSeenAt: dayKey(now),
    profile: { ...defaultProfileMeta },
    privacy: { ...defaultPrivacySettings },
    title: "Iniciante",
  };
}

export function createDefaultCollections(now = new Date()): LocalCollections {
  return {
    version: SCHEMA_VERSION,
    updatedAt: now.toISOString(),
    avatarData: "",
    missions: [],
    goals: [],
    habits: [],
    rewards: [],
    focus: [],
    events: [],
    redemptions: [],
    achievementHistory: {},
    messages: [
      makeNotice("Terminal local iniciado.", "Sistema", {
        detail: "Os dados são salvos automaticamente neste navegador.",
      }),
    ],
    chatMessages: [],
    community: {
      friendIds: [],
      blockedIds: [],
      reports: [],
    },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, fallback = "", max = 500): string =>
  typeof v === "string" ? v.slice(0, max) : fallback;

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

const num = (v: unknown, fallback = 0, min = 0, max = 1_000_000): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
};

const stringArray = (v: unknown, maxItemLen = 100): string[] =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, maxItemLen))
    : [];

const dayRegex = /^\d{4}-\d{2}-\d{2}$/;
const validRanks = new Set<string>(["S", "A", "B", "C", "D", "E"]);

function sanitizeMissions(raw: unknown): Mission[] {
  if (!Array.isArray(raw)) return [];
  const out: Mission[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") continue;
    const name = item.name.trim().slice(0, 80);
    if (!name) continue;
    out.push({
      id: item.id.slice(0, 80),
      name,
      category: str(item.category, "Pessoal", 40),
      difficulty: str(item.difficulty, "Fácil", 40),
      period: item.period === "Semanal" ? "Semanal" : "Diária",
      deadline:
        typeof item.deadline === "string" && dayRegex.test(item.deadline)
          ? item.deadline
          : dayKey(),
      xp: Math.round(num(item.xp, 50, 0, 50_000)),
      points: Math.round(num(item.points, 0, 0, 100)),
      repeat: bool(item.repeat, false),
      icon: str(item.icon, "target", 30),
      logs: stringArray(item.logs, 20).filter((d) => dayRegex.test(d)),
    });
  }
  return out;
}

function sanitizeGoals(raw: unknown): Goal[] {
  if (!Array.isArray(raw)) return [];
  const out: Goal[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") continue;
    const name = item.name.trim().slice(0, 80);
    if (!name) continue;
    out.push({
      id: item.id.slice(0, 80),
      name,
      description: str(item.description, "", 400),
      deadline:
        typeof item.deadline === "string" && dayRegex.test(item.deadline)
          ? item.deadline
          : dayKey(),
      links: stringArray(item.links, 80),
    });
  }
  return out;
}

function sanitizeHabits(raw: unknown): Habit[] {
  if (!Array.isArray(raw)) return [];
  const out: Habit[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") continue;
    const name = item.name.trim().slice(0, 80);
    if (!name) continue;
    const days = Array.isArray(item.days)
      ? item.days.filter(
          (d): d is number => typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
        )
      : [0, 1, 2, 3, 4, 5, 6];
    out.push({
      id: item.id.slice(0, 80),
      name,
      time: typeof item.time === "string" && /^\d{2}:\d{2}$/.test(item.time) ? item.time : "07:00",
      days: days.length ? Array.from(new Set(days)) : [0, 1, 2, 3, 4, 5, 6],
      since: typeof item.since === "string" && dayRegex.test(item.since) ? item.since : dayKey(),
      logs: stringArray(item.logs, 20).filter((d) => dayRegex.test(d)),
    });
  }
  return out;
}

function sanitizeRewards(raw: unknown): Reward[] {
  if (!Array.isArray(raw)) return [];
  const out: Reward[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") continue;
    const name = item.name.trim().slice(0, 80);
    if (!name) continue;
    out.push({
      id: item.id.slice(0, 80),
      name,
      description: str(item.description, "", 300),
      cost: Math.max(1, Math.round(num(item.cost, 1, 1, 9999))),
    });
  }
  return out;
}

function sanitizeFocus(raw: unknown): FocusLog[] {
  if (!Array.isArray(raw)) return [];
  const out: FocusLog[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    out.push({
      id: item.id.slice(0, 80),
      category: str(item.category, "Produtividade", 40),
      mode: str(item.mode, "Cronômetro", 40),
      seconds: Math.round(num(item.seconds, 0, 1, 86_400)),
      date: typeof item.date === "string" && dayRegex.test(item.date) ? item.date : dayKey(),
    });
  }
  return out;
}

function sanitizeEvents(raw: unknown): AttributeEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: AttributeEvent[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.code !== "string") continue;
    out.push({
      code: item.code.slice(0, 12),
      date: typeof item.date === "string" && dayRegex.test(item.date) ? item.date : dayKey(),
    });
  }
  return out;
}

function sanitizeRedemptions(raw: unknown): Redemption[] {
  if (!Array.isArray(raw)) return [];
  const out: Redemption[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.name !== "string") continue;
    out.push({
      id: item.id.slice(0, 80),
      name: item.name.slice(0, 80),
      cost: Math.max(1, Math.round(num(item.cost, 1, 1, 9999))),
      date: typeof item.date === "string" && dayRegex.test(item.date) ? item.date : dayKey(),
    });
  }
  return out;
}

function sanitizeAchievementHistory(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" && dayRegex.test(v)) out[k.slice(0, 40)] = v;
  }
  return out;
}

function sanitizeMessages(raw: unknown): SystemNotice[] {
  if (!Array.isArray(raw)) return [];
  const allowedGroups = new Set<string>(groups);
  const out: SystemNotice[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") continue;
    const g: Group =
      typeof item.group === "string" && allowedGroups.has(item.group)
        ? (item.group as Group)
        : "Sistema";
    out.push({
      id: item.id.slice(0, 80),
      title: item.title.slice(0, 160),
      detail: typeof item.detail === "string" ? item.detail.slice(0, 240) : undefined,
      group: g,
      time: num(item.time, Date.now(), 0, Number.MAX_SAFE_INTEGER),
      read: bool(item.read, false),
      xp: typeof item.xp === "number" && Number.isFinite(item.xp) ? item.xp : undefined,
      points:
        typeof item.points === "number" && Number.isFinite(item.points) ? item.points : undefined,
    });
  }
  return out;
}

export function sanitizeChatMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessage[] = [];
  for (const item of raw.slice(-200)) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.text !== "string" ||
      typeof item.senderName !== "string"
    )
      continue;
    const text = item.text.trim().slice(0, 400);
    if (!text) continue;
    const level = Math.max(1, Math.round(num(item.senderLevel, 1, 1, 999_999)));
    const rank: RankCode =
      typeof item.senderRank === "string" && validRanks.has(item.senderRank)
        ? (item.senderRank as RankCode)
        : rankFromLevel(level);
    out.push({
      id: item.id.slice(0, 80),
      channelId: str(item.channelId, "geral", 80) || "geral",
      senderTabId: str(item.senderTabId, "local", 80),
      senderAccountId:
        typeof item.senderAccountId === "string" ? item.senderAccountId.slice(0, 80) : undefined,
      senderName: item.senderName.trim().slice(0, 42) || "Jogador",
      senderUsername: normalizeHandle(str(item.senderUsername, "@jogador", 25), "@jogador"),
      senderRank: rank,
      senderLevel: level,
      senderAccent: str(item.senderAccent, "#37ceff", 20),
      text,
      sentAt: num(item.sentAt, Date.now(), 0, Number.MAX_SAFE_INTEGER),
    });
  }
  return out;
}

function sanitizeCommunity(raw: unknown): CommunityLocalState {
  if (!isRecord(raw)) return { friendIds: [], blockedIds: [], reports: [] };
  const reports: CommunityReport[] = [];
  if (Array.isArray(raw.reports)) {
    for (const item of raw.reports) {
      if (!isRecord(item) || typeof item.id !== "string" || typeof item.playerId !== "string")
        continue;
      reports.push({
        id: item.id.slice(0, 80),
        playerId: item.playerId.slice(0, 80),
        reason: str(item.reason, "Outro", 120),
        details: str(item.details, "", 320),
        createdAt:
          typeof item.createdAt === "string" && dayRegex.test(item.createdAt)
            ? item.createdAt
            : dayKey(),
      });
    }
  }
  return {
    friendIds: stringArray(raw.friendIds, 80),
    blockedIds: stringArray(raw.blockedIds, 80),
    reports,
  };
}

export function sanitizeMeta(raw: unknown): LocalMeta {
  const base = createDefaultMeta();
  if (!isRecord(raw)) return base;

  const p = isRecord(raw.profile) ? raw.profile : {};
  const priv = isRecord(raw.privacy) ? raw.privacy : {};
  const name = str(p.name, defaultProfileMeta.name, 42).trim() || defaultProfileMeta.name;
  const reminder =
    typeof p.reminder === "string" && /^\d{2}:\d{2}$/.test(p.reminder) ? p.reminder : "";

  return {
    version: SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
    onboardingCompleted: bool(raw.onboardingCompleted, false),
    firstSeenAt:
      typeof raw.firstSeenAt === "string" && dayRegex.test(raw.firstSeenAt)
        ? raw.firstSeenAt
        : base.firstSeenAt,
    profile: {
      name,
      username: normalizeHandle(
        str(p.username, defaultProfileMeta.username, 25),
        defaultProfileMeta.username,
      ),
      alerts: bool(p.alerts, true),
      reminder,
      motion: bool(p.motion, true),
    },
    privacy: {
      hideFromPublicRankings: bool(
        priv.hideFromPublicRankings,
        defaultPrivacySettings.hideFromPublicRankings,
      ),
      hideFromDirectory: bool(priv.hideFromDirectory, defaultPrivacySettings.hideFromDirectory),
      showXpProgress: bool(priv.showXpProgress, defaultPrivacySettings.showXpProgress),
      showAchievements: bool(priv.showAchievements, defaultPrivacySettings.showAchievements),
      showTitles: bool(priv.showTitles, defaultPrivacySettings.showTitles),
      showStats: bool(priv.showStats, defaultPrivacySettings.showStats),
      allowFriendRequests: bool(
        priv.allowFriendRequests,
        defaultPrivacySettings.allowFriendRequests,
      ),
    },
    title: str(raw.title, base.title, 48) || base.title,
  };
}

export function sanitizeCollections(raw: unknown): LocalCollections {
  const base = createDefaultCollections();
  if (!isRecord(raw)) return base;

  const avatarRaw =
    typeof raw.avatarData === "string" && raw.avatarData.startsWith("data:image/")
      ? raw.avatarData
      : "";
  const sanitizedMessages = sanitizeMessages(raw.messages);

  return {
    version: SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
    avatarData: avatarRaw.length <= 3_000_000 ? avatarRaw : "",
    missions: sanitizeMissions(raw.missions),
    goals: sanitizeGoals(raw.goals),
    habits: sanitizeHabits(raw.habits),
    rewards: sanitizeRewards(raw.rewards),
    focus: sanitizeFocus(raw.focus),
    events: sanitizeEvents(raw.events),
    redemptions: sanitizeRedemptions(raw.redemptions),
    achievementHistory: sanitizeAchievementHistory(raw.achievementHistory),
    messages: sanitizedMessages.length ? sanitizedMessages : base.messages,
    chatMessages: sanitizeChatMessages(raw.chatMessages),
    community: sanitizeCommunity(raw.community),
  };
}

export function loadMetaSync(accountId?: string): {
  meta: LocalMeta;
  recovered: boolean;
  hasStoredData: boolean;
} {
  try {
    const raw = localStorage.getItem(metaStorageKey(accountId));
    if (!raw) return { meta: createDefaultMeta(), recovered: false, hasStoredData: false };
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return { meta: createDefaultMeta(), recovered: true, hasStoredData: false };
    }
    return { meta: sanitizeMeta(parsed), recovered: false, hasStoredData: true };
  } catch {
    return { meta: createDefaultMeta(), recovered: true, hasStoredData: false };
  }
}

export function saveMetaSync(meta: LocalMeta, accountId?: string): boolean {
  try {
    localStorage.setItem(
      metaStorageKey(accountId),
      JSON.stringify({ ...meta, version: SCHEMA_VERSION, updatedAt: new Date().toISOString() }),
    );
    return true;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB indisponível"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Erro ao abrir IndexedDB"));
  });
}

async function idbGet(key: string): Promise<unknown> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Erro ao ler IndexedDB"));
    });
  } finally {
    db.close();
  }
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Erro ao gravar IndexedDB"));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Erro ao remover do IndexedDB"));
    });
  } finally {
    db.close();
  }
}

export async function loadCollectionsAsync(accountId?: string): Promise<{
  collections: LocalCollections;
  backend: "indexeddb" | "localstorage" | "default";
  recovered: boolean;
}> {
  try {
    const data = await idbGet(collectionsRecordKey(accountId));
    if (data !== undefined) {
      if (!isRecord(data)) {
        return { collections: createDefaultCollections(), backend: "indexeddb", recovered: true };
      }
      return { collections: sanitizeCollections(data), backend: "indexeddb", recovered: false };
    }
  } catch {
    /* fallback to localStorage below */
  }

  try {
    const raw = localStorage.getItem(collectionsFallbackKey(accountId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!isRecord(parsed)) {
        return {
          collections: createDefaultCollections(),
          backend: "localstorage",
          recovered: true,
        };
      }
      return {
        collections: sanitizeCollections(parsed),
        backend: "localstorage",
        recovered: false,
      };
    }
  } catch {
    return { collections: createDefaultCollections(), backend: "default", recovered: true };
  }

  return {
    collections: createDefaultCollections(),
    backend: typeof indexedDB !== "undefined" ? "indexeddb" : "localstorage",
    recovered: false,
  };
}

export async function saveCollectionsAsync(
  collections: LocalCollections,
  accountId?: string,
): Promise<"indexeddb" | "localstorage" | "failed"> {
  const payload: LocalCollections = {
    ...collections,
    version: SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };

  try {
    await idbSet(collectionsRecordKey(accountId), payload);
    return "indexeddb";
  } catch {
    try {
      localStorage.setItem(collectionsFallbackKey(accountId), JSON.stringify(payload));
      return "localstorage";
    } catch {
      return "failed";
    }
  }
}

export function loadSharedChatMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(SHARED_CHAT_KEY);
    if (!raw) return [];
    return sanitizeChatMessages(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSharedChatMessages(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(SHARED_CHAT_KEY, JSON.stringify(messages.slice(-200)));
  } catch {
    /* ignore */
  }
}

export function buildBackupPayload(meta: LocalMeta, collections: LocalCollections): string {
  const backup: AscendBackupFile = {
    app: "ASCEND",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    meta: sanitizeMeta(meta),
    collections: sanitizeCollections(collections),
  };
  return JSON.stringify(backup, null, 2);
}

export type BackupParseResult =
  | {
      ok: true;
      meta: LocalMeta;
      collections: LocalCollections;
      summary: {
        exportedAt: string;
        missions: number;
        goals: number;
        habits: number;
        rewards: number;
        focus: number;
      };
    }
  | { ok: false; error: string };

export function parseBackupFile(rawText: string): BackupParseResult {
  if (!rawText.trim()) {
    return { ok: false, error: "O arquivo selecionado está vazio." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "Arquivo JSON inválido ou corrompido." };
  }

  if (!isRecord(parsed) || parsed.app !== "ASCEND") {
    return {
      ok: false,
      error: "Este arquivo não corresponde a um backup válido do sistema ASCEND.",
    };
  }

  const version = typeof parsed.schemaVersion === "number" ? parsed.schemaVersion : 0;
  if (version < 1 || version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de backup incompatível (v${version || "?"}). Versão suportada: v${SCHEMA_VERSION}.`,
    };
  }

  if (!isRecord(parsed.meta) || !isRecord(parsed.collections)) {
    return { ok: false, error: "Estrutura de backup incompleta (meta ou collections ausentes)." };
  }

  const meta = sanitizeMeta(parsed.meta);
  const collections = sanitizeCollections(parsed.collections);
  meta.onboardingCompleted = true;

  return {
    ok: true,
    meta,
    collections,
    summary: {
      exportedAt:
        typeof parsed.exportedAt === "string" ? parsed.exportedAt : new Date().toISOString(),
      missions: collections.missions.length,
      goals: collections.goals.length,
      habits: collections.habits.length,
      rewards: collections.rewards.length,
      focus: collections.focus.length,
    },
  };
}

export async function clearAllLocalData(accountId?: string): Promise<void> {
  if (accountId) {
    try {
      localStorage.removeItem(metaStorageKey(accountId));
      localStorage.removeItem(collectionsFallbackKey(accountId));
    } catch {
      /* ignore */
    }
    try {
      await idbDelete(collectionsRecordKey(accountId));
    } catch {
      /* ignore */
    }
    return;
  }

  try {
    localStorage.removeItem(META_STORAGE_KEY);
    localStorage.removeItem(COLLECTIONS_FALLBACK_KEY);
    localStorage.removeItem(ACTIVE_TABS_KEY);
    localStorage.removeItem(SHARED_CHAT_KEY);
  } catch {
    /* ignore */
  }
  try {
    sessionStorage.removeItem("ascend-awake");
    sessionStorage.removeItem(TAB_IDENTITY_SESSION_KEY);
  } catch {
    /* ignore */
  }
  if (typeof indexedDB !== "undefined") {
    await new Promise<void>((resolve) => {
      try {
        const req = indexedDB.deleteDatabase(DB_NAME);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export function getOrCreateTabId(): string {
  try {
    const existing = sessionStorage.getItem(TAB_ID_SESSION_KEY);
    if (existing) return existing;
    const created = `tab-${crypto.randomUUID()}`;
    sessionStorage.setItem(TAB_ID_SESSION_KEY, created);
    return created;
  } catch {
    return `tab-${crypto.randomUUID()}`;
  }
}

export function readSessionIdentityOverride(): { name: string; username: string } | null {
  try {
    const raw = sessionStorage.getItem(TAB_IDENTITY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      isRecord(parsed) &&
      typeof parsed.name === "string" &&
      typeof parsed.username === "string"
    ) {
      return {
        name: parsed.name.slice(0, 42),
        username: normalizeHandle(parsed.username, "@jogador"),
      };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveSessionIdentityOverride(name: string, username: string) {
  try {
    sessionStorage.setItem(TAB_IDENTITY_SESSION_KEY, JSON.stringify({ name, username }));
  } catch {
    /* ignore */
  }
}

export function readActivePeersMap(): Record<string, ActivePeer> {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(ACTIVE_TABS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const fresh: Record<string, ActivePeer> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!isRecord(v) || typeof v.tabId !== "string" || typeof v.displayName !== "string")
        continue;
      const lastSeen = typeof v.lastSeen === "number" ? v.lastSeen : 0;
      if (now - lastSeen <= 10_000) {
        fresh[k] = v as unknown as ActivePeer;
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

export function getOtherActivePeers(selfTabId: string): ActivePeer[] {
  return Object.values(readActivePeersMap()).filter((p) => p.tabId !== selfTabId);
}

export function announceActiveTab(peer: ActivePeer): void {
  try {
    const map = readActivePeersMap();
    map[peer.tabId] = { ...peer, lastSeen: Date.now() };
    localStorage.setItem(ACTIVE_TABS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function removeActiveTab(tabId: string): void {
  try {
    const map = readActivePeersMap();
    delete map[tabId];
    localStorage.setItem(ACTIVE_TABS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function resolveUniqueInitialIdentity(
  desiredName: string,
  desiredUsername: string,
  selfTabId: string,
): { name: string; username: string; adjusted: boolean } {
  const override = readSessionIdentityOverride();
  const peers = getOtherActivePeers(selfTabId);

  const takenNames = new Set(peers.map((p) => normalizePlayerName(p.displayName)));
  const takenHandles = new Set(peers.map((p) => p.username.toLowerCase()));

  if (
    override &&
    !takenNames.has(normalizePlayerName(override.name)) &&
    !takenHandles.has(override.username.toLowerCase())
  ) {
    return { name: override.name, username: override.username, adjusted: false };
  }

  if (
    !takenNames.has(normalizePlayerName(desiredName)) &&
    !takenHandles.has(desiredUsername.toLowerCase())
  ) {
    return { name: desiredName, username: desiredUsername, adjusted: false };
  }

  let index = 2;
  while (index < 1000) {
    const candidateName = `${desiredName.replace(/\s+\d+$/, "")} ${index}`;
    const candidateHandle = normalizeHandle(`${desiredUsername}_${index}`, `@jogador_${index}`);
    if (
      !takenNames.has(normalizePlayerName(candidateName)) &&
      !takenHandles.has(candidateHandle.toLowerCase())
    ) {
      saveSessionIdentityOverride(candidateName, candidateHandle);
      return { name: candidateName, username: candidateHandle, adjusted: true };
    }
    index++;
  }

  return { name: `${desiredName} ${Date.now() % 100}`, username: desiredUsername, adjusted: true };
}
