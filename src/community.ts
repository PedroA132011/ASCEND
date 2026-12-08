export type RankCode = "S" | "A" | "B" | "C" | "D" | "E";

export const XP_PER_LEVEL = 500;

export function levelFromXp(xp: number): number {
  return 1 + Math.floor(Math.max(0, xp) / XP_PER_LEVEL);
}

export function rankFromLevel(level: number): RankCode {
  if (level >= 21) return "S";
  if (level >= 15) return "A";
  if (level >= 10) return "B";
  if (level >= 6) return "C";
  if (level >= 3) return "D";
  return "E";
}

export function xpProgressInLevel(xp: number): number {
  return Math.max(0, xp) % XP_PER_LEVEL;
}

export type PrivacySettings = {
  hideFromPublicRankings: boolean;
  hideFromDirectory: boolean;
  showXpProgress: boolean;
  showAchievements: boolean;
  showTitles: boolean;
  showStats: boolean;
  allowFriendRequests: boolean;
};

export const defaultPrivacySettings: PrivacySettings = {
  hideFromPublicRankings: false,
  hideFromDirectory: false,
  showXpProgress: true,
  showAchievements: true,
  showTitles: true,
  showStats: true,
  allowFriendRequests: true,
};

export type PublicAchievement = {
  id: string;
  name: string;
  description: string;
  title: string;
  unlockedAt: string;
};

export type PublicStats = {
  missionsCompleted: number;
  focusMinutes: number;
  longestStreak: number;
  activeDays: number;
  memberSince: string;
};

export type PlayerPresence = "Online" | "Em foco" | "Offline";

export type CommunityPlayer = {
  id: string;
  username: string;
  displayName: string;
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
  presence: PlayerPresence;
  hideFromDirectory?: boolean;
  hideFromRankings?: boolean;
  privacy: Pick<
    PrivacySettings,
    "showXpProgress" | "showAchievements" | "showTitles" | "showStats" | "allowFriendRequests"
  >;
};

export type PublicProfileData = {
  id: string;
  isSelf: boolean;
  username: string;
  displayName: string;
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
  presence: PlayerPresence;
  privacy: Pick<
    PrivacySettings,
    "showXpProgress" | "showAchievements" | "showTitles" | "showStats" | "allowFriendRequests"
  >;
};

export type ActivePeer = {
  tabId: string;
  accountId?: string;
  displayName: string;
  username: string;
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
  lastSeen: number;
};

export type ChatMessage = {
  id: string;
  channelId: string;
  senderTabId: string;
  senderAccountId?: string;
  senderName: string;
  senderUsername: string;
  senderRank: RankCode;
  senderLevel: number;
  senderAccent: string;
  text: string;
  sentAt: number;
};

export type FriendshipRelation = "none" | "friend" | "incoming" | "outgoing" | "blocked";

export type FriendRequestItem = {
  playerId: string;
  createdAt: string;
  message?: string;
};

export type CommunityReport = {
  id: string;
  playerId: string;
  reason: string;
  details: string;
  createdAt: string;
};

export type CommunityPageTab = "Jogadores" | "Ranking Global" | "Amizades" | "Chat";
export type RankingScope = "Global" | "Amigos" | "Semanal" | "Mensal";
export type FriendshipTab = "Meus Amigos" | "Solicitações Recebidas" | "Solicitações Enviadas";

export const reportReasons = [
  "Nome de exibição ou usuário impróprio",
  "Comportamento abusivo ou assédio",
  "Atividade suspeita / manipulação de XP",
  "Spam ou solicitações indesejadas",
] as const;

export function normalizeHandle(raw: string, fallback = "@jogador"): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return clean ? `@${clean}` : fallback;
}

export function normalizePlayerName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function validateUniquePlayerIdentity({
  name,
  username,
  selfTabId,
  selfAccountId,
  peers,
  knownPlayers = [],
}: {
  name: string;
  username?: string;
  selfTabId: string;
  selfAccountId?: string;
  peers: ActivePeer[];
  knownPlayers?: Array<{ id: string; displayName: string; username: string }>;
}): { ok: true; cleanName: string; cleanUsername: string } | { ok: false; error: string } {
  const cleanName = name.trim().replace(/\s+/g, " ").slice(0, 42);
  if (cleanName.length < 2) {
    return { ok: false, error: "O nome do jogador deve ter pelo menos 2 caracteres." };
  }

  const normalizedName = normalizePlayerName(cleanName);
  const cleanUsername = normalizeHandle(username || cleanName, "@jogador");
  const normalizedUser = cleanUsername.toLowerCase();

  const conflictingPeer = peers.find(
    (p) =>
      p.tabId !== selfTabId &&
      (!selfAccountId || p.accountId !== selfAccountId) &&
      (normalizePlayerName(p.displayName) === normalizedName ||
        p.username.toLowerCase() === normalizedUser),
  );

  if (conflictingPeer) {
    if (normalizePlayerName(conflictingPeer.displayName) === normalizedName) {
      return {
        ok: false,
        error: `Não é possível usar "${cleanName}": já existe outro jogador com o mesmo nome.`,
      };
    }
    return {
      ok: false,
      error: `O identificador ${cleanUsername} já está em uso por outro jogador.`,
    };
  }

  const conflictingKnown = knownPlayers.find(
    (p) =>
      p.id !== selfTabId &&
      p.id !== selfAccountId &&
      p.id !== "self" &&
      (normalizePlayerName(p.displayName) === normalizedName ||
        p.username.toLowerCase() === normalizedUser),
  );

  if (conflictingKnown) {
    if (normalizePlayerName(conflictingKnown.displayName) === normalizedName) {
      return {
        ok: false,
        error: `Não é possível usar "${cleanName}": já existe um jogador registrado com esse nome.`,
      };
    }
    return {
      ok: false,
      error: `O identificador ${cleanUsername} já pertence a outro jogador.`,
    };
  }

  return { ok: true, cleanName, cleanUsername };
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "JG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function directChannelId(userIdA: string, userIdB: string): string {
  const pair = [userIdA.trim().toLowerCase(), userIdB.trim().toLowerCase()].sort();
  return `dm:${pair[0]}|${pair[1]}`;
}
