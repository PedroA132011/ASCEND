import { supabase } from "../lib/supabase";
import { getSignedAvatarUrl, removeUserAvatar, uploadAvatarDataUrl } from "./avatarService";
import {
  defaultPrivacySettings,
  directChannelId,
  rankFromLevel,
  type ChatMessage,
  type CommunityPlayer,
  type CommunityReport,
  type FriendRequestItem,
  type PlayerPresence,
  type PrivacySettings,
  type PublicAchievement,
  type PublicStats,
  type RankCode,
} from "../community";
import type { FocusLog, Goal, Habit, Mission, Reward } from "../operations";
import type { Redemption } from "../OperationPages";
import type { AttributeEvent } from "../PlayerSystems";
import { groups, type Group, type SystemNotice } from "../SystemWindows";
import type { AscendBackupFile, LocalCollections, LocalMeta } from "../storage";
import { SCHEMA_VERSION } from "../storage";

export type CloudProfileRecord = {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarPath: string;
  avatarUrl: string;
  accentHue: string;
  equippedTitle: string;
  alerts: boolean;
  reminder: string;
  motion: boolean;
  onboardingCompleted: boolean;
  firstSeenAt: string;
  privacy: PrivacySettings;
  updatedAt: string;
};

export type CloudAccountState = {
  profile: CloudProfileRecord;
  missions: Mission[];
  goals: Goal[];
  habits: Habit[];
  rewards: Reward[];
  redemptions: Redemption[];
  focus: FocusLog[];
  events: AttributeEvent[];
  achievementHistory: Record<string, string>;
  messages: SystemNotice[];
};

export type CloudSocialState = {
  friendIds: string[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  friendshipIdByPeer: Record<string, string>;
  blockedIds: string[];
  reports: CommunityReport[];
};

export type CloudCommunityState = {
  players: CommunityPlayer[];
  social: CloudSocialState;
  chatMessages: ChatMessage[];
  channelClears: Record<string, string>;
};

const VALID_GROUPS = new Set<string>(groups);
const VALID_RANKS = new Set<string>(["S", "A", "B", "C", "D", "E"]);

type ProfileRow = {
  id: string;
  display_name: string;
  username: string;
  avatar_path: string;
  accent_hue: string;
  equipped_title: string;
  alerts: boolean;
  reminder: string;
  motion: boolean;
  onboarding_completed: boolean;
  first_seen_at: string;
  privacy: Partial<PrivacySettings> | null;
  updated_at: string;
};

type MissionRow = {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  period: string;
  deadline: string;
  xp: number;
  points: number;
  repeat: boolean;
  icon: string;
  logs: string[] | null;
};

type GoalRow = {
  id: string;
  name: string;
  description: string;
  deadline: string;
  links: string[] | null;
};

type HabitRow = {
  id: string;
  name: string;
  time: string;
  days: number[] | null;
  since: string;
  logs: string[] | null;
};

type RewardRow = {
  id: string;
  name: string;
  description: string;
  cost: number;
};

type RedemptionRow = {
  id: string;
  name: string;
  cost: number;
  date: string;
};

type FocusRow = {
  id: string;
  category: string;
  mode: string;
  seconds: number;
  date: string;
};

type AttributeEventRow = {
  id: string;
  code: string;
  date: string;
};

type AchievementUnlockRow = {
  achievement_id: string;
  unlocked_at: string;
};

type SystemNoticeRow = {
  id: string;
  title: string;
  detail: string | null;
  notice_group: string;
  xp: number | null;
  points: number | null;
  read: boolean;
  created_at: string;
};

type CommunityPlayerRow = {
  user_id: string;
  display_name: string;
  username: string;
  avatar_path: string;
  accent_hue: string;
  total_xp: number | null;
  weekly_xp: number | null;
  monthly_xp: number | null;
  level: number | null;
  rank: string | null;
  equipped_title: string | null;
  titles: string[] | null;
  achievements: PublicAchievement[] | null;
  stats: Partial<PublicStats> | null;
  member_since: string | null;
  hide_from_directory: boolean;
  hide_from_public_rankings: boolean;
  show_xp_progress: boolean;
  show_achievements: boolean;
  show_titles: boolean;
  show_stats: boolean;
  allow_friend_requests: boolean;
};

type FriendshipRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  message: string | null;
  created_at: string;
};

type ChatMessageRow = {
  id: string;
  channel_id: string;
  sender_id: string;
  text: string;
  created_at: string;
};

function sanitizePrivacy(raw: Partial<PrivacySettings> | null | undefined): PrivacySettings {
  return {
    hideFromPublicRankings: Boolean(
      raw?.hideFromPublicRankings ?? defaultPrivacySettings.hideFromPublicRankings,
    ),
    hideFromDirectory: Boolean(raw?.hideFromDirectory ?? defaultPrivacySettings.hideFromDirectory),
    showXpProgress: Boolean(raw?.showXpProgress ?? defaultPrivacySettings.showXpProgress),
    showAchievements: Boolean(raw?.showAchievements ?? defaultPrivacySettings.showAchievements),
    showTitles: Boolean(raw?.showTitles ?? defaultPrivacySettings.showTitles),
    showStats: Boolean(raw?.showStats ?? defaultPrivacySettings.showStats),
    allowFriendRequests: Boolean(
      raw?.allowFriendRequests ?? defaultPrivacySettings.allowFriendRequests,
    ),
  };
}

export function mapMissionRow(row: MissionRow): Mission {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    difficulty: row.difficulty,
    period: row.period === "Semanal" ? "Semanal" : "Diária",
    deadline: row.deadline,
    xp: row.xp,
    points: row.points,
    repeat: row.repeat,
    icon: row.icon,
    logs: row.logs ?? [],
  };
}

export function mapGoalRow(row: GoalRow): Goal {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    deadline: row.deadline,
    links: row.links ?? [],
  };
}

export function mapHabitRow(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    time: row.time,
    days: row.days?.length ? row.days : [0, 1, 2, 3, 4, 5, 6],
    since: row.since,
    logs: row.logs ?? [],
  };
}

export function mapRewardRow(row: RewardRow): Reward {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    cost: row.cost,
  };
}

export function mapNoticeRow(row: SystemNoticeRow): SystemNotice {
  const group: Group = VALID_GROUPS.has(row.notice_group) ? (row.notice_group as Group) : "Sistema";
  return {
    id: row.id,
    title: row.title,
    detail: row.detail ?? undefined,
    group,
    time: new Date(row.created_at).getTime(),
    read: row.read,
    xp: row.xp ?? undefined,
    points: row.points ?? undefined,
  };
}

export async function loadCloudAccountState(
  userId: string,
  userEmail: string,
): Promise<CloudAccountState> {
  const [
    profileRes,
    missionsRes,
    goalsRes,
    habitsRes,
    rewardsRes,
    redemptionsRes,
    focusRes,
    eventsRes,
    achievementsRes,
    noticesRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase.from("missions").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("goals").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("habits").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase.from("rewards").select("*").eq("user_id", userId).order("created_at", { ascending: true }),
    supabase
      .from("reward_redemptions")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("focus_logs")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("attribute_events")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
    supabase.from("achievement_unlocks").select("*").eq("user_id", userId),
    supabase
      .from("system_notices")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new Error("Não foi possível carregar o perfil do jogador.");
  }
  const firstError =
    missionsRes.error ||
    goalsRes.error ||
    habitsRes.error ||
    rewardsRes.error ||
    redemptionsRes.error ||
    focusRes.error ||
    eventsRes.error ||
    achievementsRes.error ||
    noticesRes.error;
  if (firstError) {
    throw new Error(`Erro ao carregar dados sincronizados: ${firstError.message}`);
  }

  const p = profileRes.data as ProfileRow;
  const avatarUrl = p.avatar_path ? await getSignedAvatarUrl(p.avatar_path) : "";

  const achievementHistory: Record<string, string> = {};
  for (const row of (achievementsRes.data ?? []) as AchievementUnlockRow[]) {
    achievementHistory[row.achievement_id] = row.unlocked_at;
  }

  return {
    profile: {
      id: p.id,
      email: userEmail,
      displayName: p.display_name,
      username: p.username,
      avatarPath: p.avatar_path,
      avatarUrl,
      accentHue: p.accent_hue,
      equippedTitle: p.equipped_title,
      alerts: p.alerts,
      reminder: p.reminder,
      motion: p.motion,
      onboardingCompleted: p.onboarding_completed,
      firstSeenAt: p.first_seen_at,
      privacy: sanitizePrivacy(p.privacy),
      updatedAt: p.updated_at,
    },
    missions: ((missionsRes.data ?? []) as MissionRow[]).map(mapMissionRow),
    goals: ((goalsRes.data ?? []) as GoalRow[]).map(mapGoalRow),
    habits: ((habitsRes.data ?? []) as HabitRow[]).map(mapHabitRow),
    rewards: ((rewardsRes.data ?? []) as RewardRow[]).map(mapRewardRow),
    redemptions: ((redemptionsRes.data ?? []) as RedemptionRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      cost: r.cost,
      date: r.date,
    })),
    focus: ((focusRes.data ?? []) as FocusRow[]).map((f) => ({
      id: f.id,
      category: f.category,
      mode: f.mode,
      seconds: f.seconds,
      date: f.date,
    })),
    events: ((eventsRes.data ?? []) as AttributeEventRow[]).map((e) => ({
      code: e.code,
      date: e.date,
    })),
    achievementHistory,
    messages: ((noticesRes.data ?? []) as SystemNoticeRow[]).map(mapNoticeRow),
  };
}

export async function updateCloudProfile(
  userId: string,
  patch: {
    displayName?: string;
    username?: string;
    avatarInput?: string;
    currentAvatarPath?: string;
    alerts?: boolean;
    reminder?: string;
    motion?: boolean;
    equippedTitle?: string;
    privacy?: PrivacySettings;
  },
): Promise<{ avatarPath: string; avatarUrl: string }> {
  let nextAvatarPath = patch.currentAvatarPath ?? "";
  let nextAvatarUrl = nextAvatarPath ? await getSignedAvatarUrl(nextAvatarPath) : "";

  if (patch.avatarInput !== undefined) {
    if (patch.avatarInput === "") {
      if (nextAvatarPath) {
        await removeUserAvatar(userId);
      }
      nextAvatarPath = "";
      nextAvatarUrl = "";
    } else if (patch.avatarInput.startsWith("data:image/")) {
      nextAvatarPath = await uploadAvatarDataUrl(userId, patch.avatarInput);
      nextAvatarUrl = await getSignedAvatarUrl(nextAvatarPath);
    }
  }

  const updateBody: Record<string, unknown> = {};
  if (patch.displayName !== undefined) updateBody.display_name = patch.displayName;
  if (patch.username !== undefined) updateBody.username = patch.username;
  if (patch.avatarInput !== undefined) updateBody.avatar_path = nextAvatarPath;
  if (patch.alerts !== undefined) updateBody.alerts = patch.alerts;
  if (patch.reminder !== undefined) updateBody.reminder = patch.reminder;
  if (patch.motion !== undefined) updateBody.motion = patch.motion;
  if (patch.equippedTitle !== undefined) updateBody.equipped_title = patch.equippedTitle;
  if (patch.privacy !== undefined) updateBody.privacy = patch.privacy;

  const { error } = await supabase.from("profiles").update(updateBody).eq("id", userId);
  if (error) {
    if (error.code === "23505") {
      throw new Error("Nome de exibição ou @usuário já está em uso por outro jogador.");
    }
    throw new Error(error.message || "Não foi possível salvar o perfil na nuvem.");
  }

  return { avatarPath: nextAvatarPath, avatarUrl: nextAvatarUrl };
}

export async function saveCloudMission(
  userId: string,
  mission: Mission,
  isNew: boolean,
): Promise<Mission> {
  if (isNew) {
    const { data, error } = await supabase
      .from("missions")
      .insert({
        id: mission.id,
        user_id: userId,
        name: mission.name,
        category: mission.category,
        difficulty: mission.difficulty,
        period: mission.period,
        deadline: mission.deadline,
        xp: mission.xp,
        points: mission.points,
        repeat: mission.repeat,
        icon: mission.icon,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Erro ao criar missão.");
    return mapMissionRow(data as MissionRow);
  }

  const { data, error } = await supabase
    .from("missions")
    .update({
      name: mission.name,
      category: mission.category,
      difficulty: mission.difficulty,
      period: mission.period,
      deadline: mission.deadline,
      xp: mission.xp,
      points: mission.points,
      repeat: mission.repeat,
      icon: mission.icon,
    })
    .eq("id", mission.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Erro ao atualizar missão.");
  return mapMissionRow(data as MissionRow);
}

export async function deleteCloudMission(userId: string, missionId: string): Promise<void> {
  const { error } = await supabase
    .from("missions")
    .delete()
    .eq("id", missionId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message || "Erro ao remover missão.");
}

export async function toggleCloudMission(missionId: string, dateStr: string): Promise<Mission> {
  const { data, error } = await supabase.rpc("toggle_mission_completion", {
    p_mission_id: missionId,
    p_date: dateStr,
  });
  if (error || !data) {
    throw new Error(error?.message || "Não foi possível registrar a conclusão da missão.");
  }
  return mapMissionRow(data as MissionRow);
}

export async function saveCloudGoal(userId: string, goal: Goal, isNew: boolean): Promise<Goal> {
  if (isNew) {
    const { data, error } = await supabase
      .from("goals")
      .insert({
        id: goal.id,
        user_id: userId,
        name: goal.name,
        description: goal.description,
        deadline: goal.deadline,
        links: goal.links,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Erro ao criar objetivo.");
    return mapGoalRow(data as GoalRow);
  }

  const { data, error } = await supabase
    .from("goals")
    .update({
      name: goal.name,
      description: goal.description,
      deadline: goal.deadline,
      links: goal.links,
    })
    .eq("id", goal.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Erro ao atualizar objetivo.");
  return mapGoalRow(data as GoalRow);
}

export async function deleteCloudGoal(userId: string, goalId: string): Promise<void> {
  const { error } = await supabase.from("goals").delete().eq("id", goalId).eq("user_id", userId);
  if (error) throw new Error(error.message || "Erro ao remover objetivo.");
}

export async function saveCloudHabit(userId: string, habit: Habit, isNew: boolean): Promise<Habit> {
  if (isNew) {
    const { data, error } = await supabase
      .from("habits")
      .insert({
        id: habit.id,
        user_id: userId,
        name: habit.name,
        time: habit.time,
        days: habit.days,
        since: habit.since,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Erro ao criar hábito.");
    return mapHabitRow(data as HabitRow);
  }

  const { data, error } = await supabase
    .from("habits")
    .update({
      name: habit.name,
      time: habit.time,
      days: habit.days,
      since: habit.since,
    })
    .eq("id", habit.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Erro ao atualizar hábito.");
  return mapHabitRow(data as HabitRow);
}

export async function deleteCloudHabit(userId: string, habitId: string): Promise<void> {
  const { error } = await supabase.from("habits").delete().eq("id", habitId).eq("user_id", userId);
  if (error) throw new Error(error.message || "Erro ao remover hábito.");
}

export async function toggleCloudHabit(habitId: string, dateStr: string): Promise<Habit> {
  const { data, error } = await supabase.rpc("toggle_habit_log", {
    p_habit_id: habitId,
    p_date: dateStr,
  });
  if (error || !data) {
    throw new Error(error?.message || "Não foi possível registrar o hábito.");
  }
  return mapHabitRow(data as HabitRow);
}

export async function saveCloudReward(
  userId: string,
  reward: Reward,
  isNew: boolean,
): Promise<Reward> {
  if (isNew) {
    const { data, error } = await supabase
      .from("rewards")
      .insert({
        id: reward.id,
        user_id: userId,
        name: reward.name,
        description: reward.description,
        cost: reward.cost,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Erro ao criar recompensa.");
    return mapRewardRow(data as RewardRow);
  }

  const { data, error } = await supabase
    .from("rewards")
    .update({
      name: reward.name,
      description: reward.description,
      cost: reward.cost,
    })
    .eq("id", reward.id)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Erro ao atualizar recompensa.");
  return mapRewardRow(data as RewardRow);
}

export async function deleteCloudReward(userId: string, rewardId: string): Promise<void> {
  const { error } = await supabase
    .from("rewards")
    .delete()
    .eq("id", rewardId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message || "Erro ao remover recompensa.");
}

export async function redeemCloudReward(rewardId: string, dateStr: string): Promise<Redemption> {
  const { data, error } = await supabase.rpc("redeem_reward", {
    p_reward_id: rewardId,
    p_date: dateStr,
  });
  if (error || !data) {
    throw new Error(error?.message || "Não foi possível resgatar a recompensa.");
  }
  const r = data as RedemptionRow;
  return { id: r.id, name: r.name, cost: r.cost, date: r.date };
}

export async function recordCloudFocus(userId: string, item: FocusLog): Promise<FocusLog> {
  const { data, error } = await supabase
    .from("focus_logs")
    .insert({
      id: item.id,
      user_id: userId,
      category: item.category,
      mode: item.mode,
      seconds: item.seconds,
      date: item.date,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Erro ao salvar sessão de foco.");
  const f = data as FocusRow;
  return { id: f.id, category: f.category, mode: f.mode, seconds: f.seconds, date: f.date };
}

export async function distributeCloudAttributes(
  allocations: Record<string, number>,
  dateStr: string,
): Promise<AttributeEvent[]> {
  const { data, error } = await supabase.rpc("distribute_attribute_points", {
    p_allocations: allocations,
    p_date: dateStr,
  });
  if (error) throw new Error(error.message || "Não foi possível distribuir os pontos.");
  return ((data ?? []) as AttributeEventRow[]).map((e) => ({ code: e.code, date: e.date }));
}

export async function claimCloudAchievement(
  achievementId: string,
  dateStr: string,
): Promise<{ achievementId: string; unlockedAt: string }> {
  const { data, error } = await supabase.rpc("claim_achievement", {
    p_achievement_id: achievementId,
    p_date: dateStr,
  });
  if (error || !data) {
    throw new Error(error?.message || "Critério da conquista ainda não atingido.");
  }
  const row = data as AchievementUnlockRow;
  return { achievementId: row.achievement_id, unlockedAt: row.unlocked_at };
}

export async function createCloudNotice(
  userId: string,
  notice: SystemNotice,
): Promise<SystemNotice> {
  const { data, error } = await supabase
    .from("system_notices")
    .insert({
      id: notice.id,
      user_id: userId,
      title: notice.title,
      detail: notice.detail ?? null,
      notice_group: notice.group,
      xp: notice.xp ?? null,
      points: notice.points ?? null,
      read: notice.read,
    })
    .select("*")
    .single();
  if (error || !data) return notice;
  return mapNoticeRow(data as SystemNoticeRow);
}

export async function markCloudNoticesRead(userId: string, id?: string): Promise<void> {
  const query = supabase.from("system_notices").update({ read: true }).eq("user_id", userId);
  const { error } = id ? await query.eq("id", id) : await query.eq("read", false);
  if (error) throw new Error(error.message);
}

export async function importBackupToCloud(
  payload: { meta: LocalMeta; collections: LocalCollections },
  mode: "merge" | "replace",
): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc("import_ascend_backup", {
    p_payload: payload,
    p_mode: mode,
  });
  if (error || !data) {
    throw new Error(error?.message || "Falha ao importar dados para a nuvem.");
  }
  return data as Record<string, number>;
}

export async function resetCloudProgress(): Promise<void> {
  const { error } = await supabase.rpc("reset_player_progress");
  if (error) {
    throw new Error(error.message || "Não foi possível apagar os dados na nuvem.");
  }
}

// ============================================================================
// COMUNIDADE, AMIZADES, BLOQUEIOS E CHAT
// ============================================================================

export function buildBackupFromCloud(state: CloudAccountState): AscendBackupFile {
  const meta: LocalMeta = {
    version: SCHEMA_VERSION,
    updatedAt: state.profile.updatedAt,
    onboardingCompleted: state.profile.onboardingCompleted,
    firstSeenAt: state.profile.firstSeenAt,
    profile: {
      name: state.profile.displayName,
      username: state.profile.username,
      alerts: state.profile.alerts,
      reminder: state.profile.reminder,
      motion: state.profile.motion,
    },
    privacy: state.profile.privacy,
    title: state.profile.equippedTitle,
  };

  const collections: LocalCollections = {
    version: SCHEMA_VERSION,
    updatedAt: state.profile.updatedAt,
    avatarData: state.profile.avatarUrl.startsWith("data:image/") ? state.profile.avatarUrl : "",
    missions: state.missions,
    goals: state.goals,
    habits: state.habits,
    rewards: state.rewards,
    focus: state.focus,
    events: state.events,
    redemptions: state.redemptions,
    achievementHistory: state.achievementHistory,
    messages: state.messages,
    chatMessages: [],
    community: { friendIds: [], blockedIds: [], reports: [] },
  };

  return {
    app: "ASCEND",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    meta,
    collections,
  };
}

export async function loadCloudCommunityState(
  userId: string,
  onlinePresenceMap: Map<string, PlayerPresence>,
  selfProfile?: {
    displayName: string;
    username: string;
    level: number;
    rank: RankCode;
    accentHue: string;
  },
): Promise<CloudCommunityState> {
  const [playersRes, friendshipsRes, blocksRes, reportsRes, clearsRes, chatRes] = await Promise.all([
    supabase.rpc("get_community_players"),
    supabase
      .from("friendships")
      .select("*")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    supabase.from("user_blocks").select("*").eq("blocker_id", userId),
    supabase
      .from("community_reports")
      .select("*")
      .eq("reporter_id", userId)
      .order("created_at", { ascending: false }),
    supabase.from("chat_channel_clears").select("*").eq("user_id", userId),
    supabase
      .from("chat_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (playersRes.error) {
    throw new Error(`Erro ao carregar comunidade: ${playersRes.error.message}`);
  }

  const rawPlayers = (playersRes.data ?? []) as CommunityPlayerRow[];
  const avatarEntries = await Promise.all(
    rawPlayers
      .filter((p) => p.user_id !== userId && Boolean(p.avatar_path))
      .map(async (p) => [p.user_id, await getSignedAvatarUrl(p.avatar_path)] as const),
  );
  const avatarByUserId = new Map<string, string>(avatarEntries);

  const playerMetaMap = new Map<
    string,
    { displayName: string; username: string; rank: RankCode; level: number; accentHue: string }
  >();

  if (selfProfile) {
    playerMetaMap.set(userId, selfProfile);
  }

  const players: CommunityPlayer[] = [];
  for (const row of rawPlayers) {
    const level = row.level ?? 1;
    const rank: RankCode =
      row.rank && VALID_RANKS.has(row.rank) ? (row.rank as RankCode) : rankFromLevel(level);
    playerMetaMap.set(row.user_id, {
      displayName: row.display_name,
      username: row.username,
      rank,
      level,
      accentHue: row.accent_hue || "#37ceff",
    });

    if (row.user_id === userId) continue;

    const stats: PublicStats = {
      missionsCompleted: row.stats?.missionsCompleted ?? 0,
      focusMinutes: row.stats?.focusMinutes ?? 0,
      longestStreak: row.stats?.longestStreak ?? 0,
      activeDays: row.stats?.activeDays ?? 0,
      memberSince: row.member_since ?? "",
    };

    players.push({
      id: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatar: avatarByUserId.get(row.user_id) || undefined,
      accentHue: row.accent_hue || "#37ceff",
      totalXp: row.total_xp ?? 0,
      weeklyXp: row.weekly_xp ?? 0,
      monthlyXp: row.monthly_xp ?? 0,
      level,
      rank,
      equippedTitle: row.equipped_title ?? "Oculto",
      titles: row.titles ?? [],
      achievements: row.achievements ?? [],
      stats,
      presence: onlinePresenceMap.get(row.user_id) ?? "Offline",
      hideFromDirectory: row.hide_from_directory,
      hideFromRankings: row.hide_from_public_rankings,
      privacy: {
        showXpProgress: row.show_xp_progress,
        showAchievements: row.show_achievements,
        showTitles: row.show_titles,
        showStats: row.show_stats,
        allowFriendRequests: row.allow_friend_requests,
      },
    });
  }

  const friendIds: string[] = [];
  const incomingRequests: FriendRequestItem[] = [];
  const outgoingRequests: FriendRequestItem[] = [];
  const friendshipIdByPeer: Record<string, string> = {};

  for (const f of (friendshipsRes.data ?? []) as FriendshipRow[]) {
    const peerId = f.requester_id === userId ? f.addressee_id : f.requester_id;
    friendshipIdByPeer[peerId] = f.id;
    if (f.status === "accepted") {
      friendIds.push(peerId);
    } else if (f.status === "pending") {
      const item: FriendRequestItem = {
        playerId: peerId,
        createdAt: f.created_at.slice(0, 10),
        message: f.message ?? undefined,
      };
      if (f.addressee_id === userId) incomingRequests.push(item);
      else outgoingRequests.push(item);
    }
  }

  const blockedIds = ((blocksRes.data ?? []) as Array<{ blocked_id: string }>).map(
    (b) => b.blocked_id,
  );

  const reports: CommunityReport[] = (
    (reportsRes.data ?? []) as Array<{
      id: string;
      reported_user_id: string;
      reason: string;
      details: string;
      created_at: string;
    }>
  ).map((r) => ({
    id: r.id,
    playerId: r.reported_user_id,
    reason: r.reason,
    details: r.details,
    createdAt: r.created_at.slice(0, 10),
  }));

  const channelClears: Record<string, string> = {};
  for (const c of (clearsRes.data ?? []) as Array<{ channel_id: string; cleared_before: string }>) {
    channelClears[c.channel_id] = c.cleared_before;
  }

  const rawChat = ((chatRes.data ?? []) as ChatMessageRow[]).slice().reverse();
  const chatMessages: ChatMessage[] = [];
  for (const msg of rawChat) {
    const clearIso = channelClears[msg.channel_id];
    if (clearIso && msg.created_at <= clearIso) continue;
    const sender = playerMetaMap.get(msg.sender_id);
    chatMessages.push({
      id: msg.id,
      channelId: msg.channel_id,
      senderTabId: msg.sender_id,
      senderAccountId: msg.sender_id,
      senderName: sender?.displayName ?? "Jogador",
      senderUsername: sender?.username ?? "@jogador",
      senderRank: sender?.rank ?? "E",
      senderLevel: sender?.level ?? 1,
      senderAccent: sender?.accentHue ?? "#37ceff",
      text: msg.text,
      sentAt: new Date(msg.created_at).getTime(),
    });
  }

  return {
    players,
    social: {
      friendIds,
      incomingRequests,
      outgoingRequests,
      friendshipIdByPeer,
      blockedIds,
      reports,
    },
    chatMessages,
    channelClears,
  };
}

export async function sendCloudFriendRequest(userId: string, targetId: string): Promise<void> {
  // Remove solicitação recusada anterior do par se existir, ou insere nova
  const { data: existing } = await supabase
    .from("friendships")
    .select("id, status")
    .or(
      `and(requester_id.eq.${userId},addressee_id.eq.${targetId}),and(requester_id.eq.${targetId},addressee_id.eq.${userId})`,
    )
    .maybeSingle();

  if (existing && existing.status === "declined") {
    await supabase.from("friendships").delete().eq("id", existing.id);
  }

  const { error } = await supabase.from("friendships").insert({
    requester_id: userId,
    addressee_id: targetId,
    status: "pending",
  });

  if (error) {
    throw new Error(error.message || "Não foi possível enviar a solicitação de amizade.");
  }
}

export async function respondCloudFriendRequest(
  friendshipId: string,
  status: "accepted" | "declined",
): Promise<void> {
  const { error } = await supabase
    .from("friendships")
    .update({ status })
    .eq("id", friendshipId);

  if (error) {
    throw new Error(error.message || "Não foi possível responder à solicitação.");
  }
}

export async function deleteCloudFriendship(friendshipId: string): Promise<void> {
  const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);
  if (error) {
    throw new Error(error.message || "Não foi possível remover o vínculo de amizade.");
  }
}

export async function blockCloudPlayer(
  userId: string,
  targetId: string,
  friendshipId?: string,
): Promise<void> {
  const { error } = await supabase.from("user_blocks").insert({
    blocker_id: userId,
    blocked_id: targetId,
  });
  if (error && error.code !== "23505") {
    throw new Error(error.message || "Não foi possível bloquear o jogador.");
  }
  if (friendshipId) {
    await supabase.from("friendships").delete().eq("id", friendshipId);
  }
}

export async function unblockCloudPlayer(userId: string, targetId: string): Promise<void> {
  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", userId)
    .eq("blocked_id", targetId);
  if (error) {
    throw new Error(error.message || "Não foi possível desbloquear o jogador.");
  }
}

export async function reportCloudPlayer(
  userId: string,
  targetId: string,
  reason: string,
  details: string,
): Promise<CommunityReport> {
  const { data, error } = await supabase
    .from("community_reports")
    .insert({
      reporter_id: userId,
      reported_user_id: targetId,
      reason,
      details,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message || "Não foi possível enviar a denúncia.");
  }
  const r = data as {
    id: string;
    reported_user_id: string;
    reason: string;
    details: string;
    created_at: string;
  };
  return {
    id: r.id,
    playerId: r.reported_user_id,
    reason: r.reason,
    details: r.details,
    createdAt: r.created_at.slice(0, 10),
  };
}

export async function sendCloudChatMessage(
  userId: string,
  channelId: string,
  text: string,
): Promise<ChatMessageRow> {
  const normalizedChannel =
    channelId === "geral" || channelId.startsWith("dm:") ? channelId : "geral";

  const { data, error } = await supabase
    .from("chat_messages")
    .insert({
      channel_id: normalizedChannel,
      sender_id: userId,
      client_id: crypto.randomUUID(),
      text: text.trim().slice(0, 400),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Não foi possível enviar a mensagem.");
  }
  return data as ChatMessageRow;
}

export async function clearCloudChatChannel(userId: string, channelId: string): Promise<string> {
  const nowIso = new Date().toISOString();
  const { error } = await supabase.from("chat_channel_clears").upsert(
    {
      user_id: userId,
      channel_id: channelId,
      cleared_before: nowIso,
    },
    { onConflict: "user_id,channel_id" },
  );
  if (error) {
    throw new Error(error.message || "Não foi possível limpar o histórico do canal.");
  }
  return nowIso;
}

export function getDmChannelForPlayers(userIdA: string, userIdB: string): string {
  return directChannelId(userIdA, userIdB);
}
