import { dayKey } from "./operations";
import {
  defaultPrivacySettings,
  normalizeHandle,
  rankFromLevel,
  validateUniquePlayerIdentity,
  type ActivePeer,
  type CommunityPlayer,
  type FriendRequestItem,
  type PrivacySettings,
  type PublicAchievement,
  type PublicStats,
  type RankCode,
} from "./community";
import { createDefaultMeta, getOtherActivePeers, saveMetaSync } from "./storage";

export const ACCOUNTS_STORAGE_KEY = "ascend.accounts.v1";
export const REMEMBERED_SESSION_KEY = "ascend.rememberedAccount.v1";
export const TAB_SESSION_ACCOUNT_KEY = "ascend.tabAccountId";
export const SOCIAL_GRAPH_KEY = "ascend.socialGraph.v1";

export type AccountPublicSnapshot = {
  avatar?: string;
  accentHue: string;
  totalXp: number;
  weeklyXp: number;
  monthlyXp: number;
  level: number;
  rank: RankCode;
  equippedTitle: string;
  titles: string[];
  achievements: PublicAchievement[];
  stats: PublicStats;
  privacy: CommunityPlayer["privacy"];
  hideFromDirectory: boolean;
  hideFromPublicRankings: boolean;
};

export type StoredAccount = {
  id: string;
  displayName: string;
  username: string;
  email: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
  publicProfile: AccountPublicSnapshot;
};

export type SocialEdgeState = {
  friendIds: string[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
};

const ACCOUNT_COLORS = ["#37ceff", "#49e7bf", "#7b9cff", "#b388ff", "#38bdf8"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return emailRegex.test(email.trim());
}

export function getPasswordChecks(password: string) {
  return {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
  };
}

export function isPasswordStrong(password: string): boolean {
  const c = getPasswordChecks(password);
  return c.minLength && c.hasUpper && c.hasLower && c.hasNumber;
}

function randomId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function fallbackHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((h1 >>> 0) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb-${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const material = `ascend.auth:${salt}:${password}`;
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(material);
      const digest = await crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    /* fallback below */
  }
  return fallbackHash(material);
}

function sanitizeAccountSnapshot(raw: unknown, createdDay: string): AccountPublicSnapshot {
  const p = isRecord(raw) ? raw : {};
  const priv = isRecord(p.privacy) ? p.privacy : {};
  const level = typeof p.level === "number" && p.level >= 1 ? Math.floor(p.level) : 1;
  const stats = isRecord(p.stats) ? p.stats : {};
  return {
    avatar:
      typeof p.avatar === "string" && p.avatar.startsWith("data:image/") ? p.avatar : undefined,
    accentHue: typeof p.accentHue === "string" ? p.accentHue.slice(0, 24) : "#37ceff",
    totalXp: typeof p.totalXp === "number" && p.totalXp >= 0 ? p.totalXp : 0,
    weeklyXp: typeof p.weeklyXp === "number" && p.weeklyXp >= 0 ? p.weeklyXp : 0,
    monthlyXp: typeof p.monthlyXp === "number" && p.monthlyXp >= 0 ? p.monthlyXp : 0,
    level,
    rank: rankFromLevel(level),
    equippedTitle: typeof p.equippedTitle === "string" ? p.equippedTitle.slice(0, 48) : "Iniciante",
    titles: Array.isArray(p.titles)
      ? p.titles.filter((x): x is string => typeof x === "string").slice(0, 20)
      : ["Iniciante"],
    achievements: Array.isArray(p.achievements) ? (p.achievements as PublicAchievement[]) : [],
    stats: {
      missionsCompleted:
        typeof stats.missionsCompleted === "number" ? Math.max(0, stats.missionsCompleted) : 0,
      focusMinutes: typeof stats.focusMinutes === "number" ? Math.max(0, stats.focusMinutes) : 0,
      longestStreak: typeof stats.longestStreak === "number" ? Math.max(0, stats.longestStreak) : 0,
      activeDays: typeof stats.activeDays === "number" ? Math.max(0, stats.activeDays) : 0,
      memberSince: typeof stats.memberSince === "string" ? stats.memberSince : createdDay,
    },
    privacy: {
      showXpProgress:
        typeof priv.showXpProgress === "boolean"
          ? priv.showXpProgress
          : defaultPrivacySettings.showXpProgress,
      showAchievements:
        typeof priv.showAchievements === "boolean"
          ? priv.showAchievements
          : defaultPrivacySettings.showAchievements,
      showTitles:
        typeof priv.showTitles === "boolean" ? priv.showTitles : defaultPrivacySettings.showTitles,
      showStats:
        typeof priv.showStats === "boolean" ? priv.showStats : defaultPrivacySettings.showStats,
      allowFriendRequests:
        typeof priv.allowFriendRequests === "boolean"
          ? priv.allowFriendRequests
          : defaultPrivacySettings.allowFriendRequests,
    },
    hideFromDirectory: typeof p.hideFromDirectory === "boolean" ? p.hideFromDirectory : false,
    hideFromPublicRankings:
      typeof p.hideFromPublicRankings === "boolean" ? p.hideFromPublicRankings : false,
  };
}

export function loadRegisteredAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: StoredAccount[] = [];
    for (const item of parsed) {
      if (
        !isRecord(item) ||
        typeof item.id !== "string" ||
        typeof item.displayName !== "string" ||
        typeof item.username !== "string" ||
        typeof item.email !== "string" ||
        typeof item.passwordHash !== "string" ||
        typeof item.salt !== "string"
      ) {
        continue;
      }
      const createdAt =
        typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString();
      out.push({
        id: item.id,
        displayName: item.displayName.slice(0, 42),
        username: normalizeHandle(item.username, "@jogador"),
        email: item.email.trim().toLowerCase(),
        passwordHash: item.passwordHash,
        salt: item.salt,
        createdAt,
        publicProfile: sanitizeAccountSnapshot(item.publicProfile, createdAt.slice(0, 10)),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveRegisteredAccounts(accounts: StoredAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    /* ignore */
  }
}

export function saveTabSessionAccountId(accountId: string | null): void {
  try {
    if (accountId) {
      sessionStorage.setItem(TAB_SESSION_ACCOUNT_KEY, accountId);
    } else {
      sessionStorage.removeItem(TAB_SESSION_ACCOUNT_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function readTabSessionAccountId(): string | null {
  try {
    return sessionStorage.getItem(TAB_SESSION_ACCOUNT_KEY);
  } catch {
    return null;
  }
}

export function saveRememberedAccountId(accountId: string | null): void {
  try {
    if (accountId) {
      localStorage.setItem(REMEMBERED_SESSION_KEY, accountId);
    } else {
      localStorage.removeItem(REMEMBERED_SESSION_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function resolveInitialAccountForTab(selfTabId: string): StoredAccount | null {
  const accounts = loadRegisteredAccounts();
  if (!accounts.length) return null;

  const tabAccId = readTabSessionAccountId();
  if (tabAccId) {
    const found = accounts.find((a) => a.id === tabAccId);
    if (found) return found;
  }

  try {
    const rememberedId = localStorage.getItem(REMEMBERED_SESSION_KEY);
    if (!rememberedId) return null;
    const found = accounts.find((a) => a.id === rememberedId);
    if (!found) return null;

    // If another open tab is already active on this exact account, start the new tab on the Login screen
    const otherPeers = getOtherActivePeers(selfTabId);
    if (otherPeers.some((p) => p.accountId === found.id)) {
      return null;
    }

    saveTabSessionAccountId(found.id);
    return found;
  } catch {
    return null;
  }
}

export async function registerLocalAccount({
  displayName,
  username,
  email,
  password,
  confirmPassword,
  acceptedTerms,
  remember = false,
  peers = [],
}: {
  displayName: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
  remember?: boolean;
  peers?: ActivePeer[];
}): Promise<{ ok: true; account: StoredAccount } | { ok: false; error: string }> {
  const accounts = loadRegisteredAccounts();
  const cleanEmail = email.trim().toLowerCase();
  const desiredHandle = normalizeHandle(username || displayName, "");

  if (!desiredHandle || desiredHandle.length < 3) {
    return {
      ok: false,
      error: "Informe um nome de usuário único com pelo menos 2 caracteres válidos.",
    };
  }

  const uniqueCheck = validateUniquePlayerIdentity({
    name: displayName,
    username: desiredHandle,
    selfTabId: "",
    peers,
    knownPlayers: accounts.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      username: a.username,
    })),
  });
  if (!uniqueCheck.ok) {
    return uniqueCheck;
  }

  if (!isValidEmail(cleanEmail)) {
    return { ok: false, error: "Informe um endereço de e-mail válido." };
  }

  if (accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: "Este e-mail já está vinculado a uma conta cadastrada." };
  }

  if (!isPasswordStrong(password)) {
    return {
      ok: false,
      error: "A senha deve conter no mínimo 8 caracteres, letra maiúscula, minúscula e número.",
    };
  }

  if (password !== confirmPassword) {
    return { ok: false, error: "As senhas informadas não coincidem." };
  }

  if (!acceptedTerms) {
    return {
      ok: false,
      error: "É necessário aceitar os Termos de Uso e a Política de Privacidade.",
    };
  }

  const accountId = randomId("acc");
  const salt = randomId("salt");
  const passwordHash = await hashPassword(password, salt);
  const now = new Date();
  const today = dayKey(now);
  const accentHue = ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length];

  const account: StoredAccount = {
    id: accountId,
    displayName: uniqueCheck.cleanName,
    username: uniqueCheck.cleanUsername,
    email: cleanEmail,
    passwordHash,
    salt,
    createdAt: now.toISOString(),
    publicProfile: {
      accentHue,
      totalXp: 0,
      weeklyXp: 0,
      monthlyXp: 0,
      level: 1,
      rank: "E",
      equippedTitle: "Iniciante",
      titles: ["Iniciante"],
      achievements: [],
      stats: {
        missionsCompleted: 0,
        focusMinutes: 0,
        longestStreak: 0,
        activeDays: 0,
        memberSince: today,
      },
      privacy: {
        showXpProgress: defaultPrivacySettings.showXpProgress,
        showAchievements: defaultPrivacySettings.showAchievements,
        showTitles: defaultPrivacySettings.showTitles,
        showStats: defaultPrivacySettings.showStats,
        allowFriendRequests: defaultPrivacySettings.allowFriendRequests,
      },
      hideFromDirectory: defaultPrivacySettings.hideFromDirectory,
      hideFromPublicRankings: defaultPrivacySettings.hideFromPublicRankings,
    },
  };

  const nextAccounts = [...accounts, account];
  saveRegisteredAccounts(nextAccounts);

  const initialMeta = createDefaultMeta(now);
  saveMetaSync(
    {
      ...initialMeta,
      onboardingCompleted: true,
      profile: {
        ...initialMeta.profile,
        name: account.displayName,
        username: account.username,
      },
    },
    account.id,
  );

  saveTabSessionAccountId(account.id);
  saveRememberedAccountId(remember ? account.id : null);

  return { ok: true, account };
}

export async function loginLocalAccount({
  identifier,
  password,
  remember,
}: {
  identifier: string;
  password: string;
  remember: boolean;
}): Promise<{ ok: true; account: StoredAccount } | { ok: false; error: string }> {
  const clean = identifier.trim().toLowerCase();
  if (!clean || !password) {
    return { ok: false, error: "Preencha seu e-mail ou nome de usuário e a senha." };
  }

  const accounts = loadRegisteredAccounts();
  if (!accounts.length) {
    return {
      ok: false,
      error: "Nenhuma conta encontrada neste navegador. Clique em Criar conta para começar.",
    };
  }

  const normalizedAsHandle = normalizeHandle(clean, "");
  const account = accounts.find(
    (a) =>
      a.email.toLowerCase() === clean ||
      a.username.toLowerCase() === clean ||
      (normalizedAsHandle && a.username.toLowerCase() === normalizedAsHandle),
  );

  if (!account) {
    return {
      ok: false,
      error: "Conta não encontrada. Confira seu e-mail/@usuário ou crie uma nova conta.",
    };
  }

  const hash = await hashPassword(password, account.salt);
  if (hash !== account.passwordHash) {
    return { ok: false, error: "Senha incorreta. Tente novamente ou use Esqueceu sua senha?." };
  }

  saveTabSessionAccountId(account.id);
  saveRememberedAccountId(remember ? account.id : null);

  return { ok: true, account };
}

export function logoutCurrentSession(): void {
  saveTabSessionAccountId(null);
  saveRememberedAccountId(null);
}

export function findAccountByEmail(email: string): StoredAccount | null {
  const clean = email.trim().toLowerCase();
  if (!isValidEmail(clean)) return null;
  return loadRegisteredAccounts().find((a) => a.email.toLowerCase() === clean) ?? null;
}

export async function resetLocalPassword(
  email: string,
  newPassword: string,
  confirmPassword: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isPasswordStrong(newPassword)) {
    return {
      ok: false,
      error: "A nova senha deve ter no mínimo 8 caracteres, letra maiúscula, minúscula e número.",
    };
  }
  if (newPassword !== confirmPassword) {
    return { ok: false, error: "As senhas informadas não coincidem." };
  }

  const accounts = loadRegisteredAccounts();
  const cleanEmail = email.trim().toLowerCase();
  const idx = accounts.findIndex((a) => a.email.toLowerCase() === cleanEmail);
  if (idx < 0) {
    return { ok: false, error: "Nenhuma conta cadastrada com esse e-mail." };
  }

  const newSalt = randomId("salt");
  const newHash = await hashPassword(newPassword, newSalt);
  accounts[idx] = { ...accounts[idx], salt: newSalt, passwordHash: newHash };
  saveRegisteredAccounts(accounts);
  return { ok: true };
}

export function validateAccountIdentity(
  accountId: string,
  selfTabId: string,
  name: string,
  username: string,
  peers: ActivePeer[],
) {
  const accounts = loadRegisteredAccounts();
  return validateUniquePlayerIdentity({
    name,
    username,
    selfTabId,
    selfAccountId: accountId,
    peers,
    knownPlayers: accounts.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      username: a.username,
    })),
  });
}

export function syncAccountPublicSnapshot(
  accountId: string,
  payload: {
    displayName: string;
    username: string;
    privacy: PrivacySettings;
    snapshot: Omit<
      AccountPublicSnapshot,
      "privacy" | "hideFromDirectory" | "hideFromPublicRankings" | "accentHue"
    >;
  },
): void {
  const accounts = loadRegisteredAccounts();
  const idx = accounts.findIndex((a) => a.id === accountId);
  if (idx < 0) return;

  const current = accounts[idx];
  accounts[idx] = {
    ...current,
    displayName: payload.displayName,
    username: payload.username,
    publicProfile: {
      ...current.publicProfile,
      ...payload.snapshot,
      privacy: {
        showXpProgress: payload.privacy.showXpProgress,
        showAchievements: payload.privacy.showAchievements,
        showTitles: payload.privacy.showTitles,
        showStats: payload.privacy.showStats,
        allowFriendRequests: payload.privacy.allowFriendRequests,
      },
      hideFromDirectory: payload.privacy.hideFromDirectory,
      hideFromPublicRankings: payload.privacy.hideFromPublicRankings,
    },
  };
  saveRegisteredAccounts(accounts);
}

export function buildCommunityRoster(
  selfAccountId: string,
  activePeers: ActivePeer[],
): CommunityPlayer[] {
  const accounts = loadRegisteredAccounts();
  const peerByAccountId = new Map<string, ActivePeer>();
  for (const peer of activePeers) {
    if (peer.accountId) peerByAccountId.set(peer.accountId, peer);
  }

  const out: CommunityPlayer[] = [];
  const coveredTabIds = new Set<string>();

  for (const acc of accounts) {
    if (acc.id === selfAccountId) continue;
    const livePeer = peerByAccountId.get(acc.id);
    if (livePeer) {
      coveredTabIds.add(livePeer.tabId);
      out.push({
        id: acc.id,
        username: livePeer.username,
        displayName: livePeer.displayName,
        avatar: livePeer.avatar,
        accentHue: livePeer.accentHue,
        totalXp: livePeer.totalXp,
        weeklyXp: livePeer.weeklyXp,
        monthlyXp: livePeer.monthlyXp,
        level: livePeer.level,
        rank: livePeer.rank,
        equippedTitle: livePeer.equippedTitle,
        titles: livePeer.titles,
        achievements: livePeer.achievements,
        stats: livePeer.stats,
        presence: "Online",
        hideFromDirectory: acc.publicProfile.hideFromDirectory,
        hideFromRankings: acc.publicProfile.hideFromPublicRankings,
        privacy: livePeer.privacy,
      });
    } else {
      out.push({
        id: acc.id,
        username: acc.username,
        displayName: acc.displayName,
        avatar: acc.publicProfile.avatar,
        accentHue: acc.publicProfile.accentHue,
        totalXp: acc.publicProfile.totalXp,
        weeklyXp: acc.publicProfile.weeklyXp,
        monthlyXp: acc.publicProfile.monthlyXp,
        level: acc.publicProfile.level,
        rank: acc.publicProfile.rank,
        equippedTitle: acc.publicProfile.equippedTitle,
        titles: acc.publicProfile.titles,
        achievements: acc.publicProfile.achievements,
        stats: acc.publicProfile.stats,
        presence: "Offline",
        hideFromDirectory: acc.publicProfile.hideFromDirectory,
        hideFromRankings: acc.publicProfile.hideFromPublicRankings,
        privacy: acc.publicProfile.privacy,
      });
    }
  }

  for (const peer of activePeers) {
    if (coveredTabIds.has(peer.tabId)) continue;
    if (peer.accountId && peer.accountId === selfAccountId) continue;
    out.push({
      id: peer.accountId ?? peer.tabId,
      username: peer.username,
      displayName: peer.displayName,
      avatar: peer.avatar,
      accentHue: peer.accentHue,
      totalXp: peer.totalXp,
      weeklyXp: peer.weeklyXp,
      monthlyXp: peer.monthlyXp,
      level: peer.level,
      rank: peer.rank,
      equippedTitle: peer.equippedTitle,
      titles: peer.titles,
      achievements: peer.achievements,
      stats: peer.stats,
      presence: "Online",
      privacy: peer.privacy,
    });
  }

  return out;
}

export function readSocialGraph(): Record<string, SocialEdgeState> {
  try {
    const raw = localStorage.getItem(SOCIAL_GRAPH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const out: Record<string, SocialEdgeState> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!isRecord(v)) continue;
      out[k] = {
        friendIds: Array.isArray(v.friendIds)
          ? v.friendIds.filter((x): x is string => typeof x === "string")
          : [],
        incomingRequests: Array.isArray(v.incomingRequests)
          ? (v.incomingRequests as FriendRequestItem[])
          : [],
        outgoingRequests: Array.isArray(v.outgoingRequests)
          ? (v.outgoingRequests as FriendRequestItem[])
          : [],
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function getSocialForAccount(accountId: string): SocialEdgeState {
  return (
    readSocialGraph()[accountId] ?? {
      friendIds: [],
      incomingRequests: [],
      outgoingRequests: [],
    }
  );
}

export function mutateSocialGraph(
  fromId: string,
  targetId: string,
  action: "send" | "accept" | "decline" | "cancel" | "remove" | "block",
  date: string,
): Record<string, SocialEdgeState> {
  const graph = readSocialGraph();
  const ensure = (id: string): SocialEdgeState =>
    graph[id] ?? { friendIds: [], incomingRequests: [], outgoingRequests: [] };

  const a = {
    friendIds: [...ensure(fromId).friendIds],
    incomingRequests: [...ensure(fromId).incomingRequests],
    outgoingRequests: [...ensure(fromId).outgoingRequests],
  };
  const b = {
    friendIds: [...ensure(targetId).friendIds],
    incomingRequests: [...ensure(targetId).incomingRequests],
    outgoingRequests: [...ensure(targetId).outgoingRequests],
  };

  if (action === "send") {
    if (
      !a.friendIds.includes(targetId) &&
      !a.outgoingRequests.some((r) => r.playerId === targetId)
    ) {
      a.outgoingRequests.unshift({ playerId: targetId, createdAt: date });
    }
    if (!b.friendIds.includes(fromId) && !b.incomingRequests.some((r) => r.playerId === fromId)) {
      b.incomingRequests.unshift({ playerId: fromId, createdAt: date });
    }
  } else if (action === "accept") {
    if (!a.friendIds.includes(targetId)) a.friendIds.push(targetId);
    if (!b.friendIds.includes(fromId)) b.friendIds.push(fromId);
    a.incomingRequests = a.incomingRequests.filter((r) => r.playerId !== targetId);
    a.outgoingRequests = a.outgoingRequests.filter((r) => r.playerId !== targetId);
    b.incomingRequests = b.incomingRequests.filter((r) => r.playerId !== fromId);
    b.outgoingRequests = b.outgoingRequests.filter((r) => r.playerId !== fromId);
  } else if (action === "decline") {
    a.incomingRequests = a.incomingRequests.filter((r) => r.playerId !== targetId);
    b.outgoingRequests = b.outgoingRequests.filter((r) => r.playerId !== fromId);
  } else if (action === "cancel") {
    a.outgoingRequests = a.outgoingRequests.filter((r) => r.playerId !== targetId);
    b.incomingRequests = b.incomingRequests.filter((r) => r.playerId !== fromId);
  } else if (action === "remove" || action === "block") {
    a.friendIds = a.friendIds.filter((id) => id !== targetId);
    b.friendIds = b.friendIds.filter((id) => id !== fromId);
    a.incomingRequests = a.incomingRequests.filter((r) => r.playerId !== targetId);
    a.outgoingRequests = a.outgoingRequests.filter((r) => r.playerId !== targetId);
    b.incomingRequests = b.incomingRequests.filter((r) => r.playerId !== fromId);
    b.outgoingRequests = b.outgoingRequests.filter((r) => r.playerId !== fromId);
  }

  const next = { ...graph, [fromId]: a, [targetId]: b };
  try {
    localStorage.setItem(SOCIAL_GRAPH_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}
