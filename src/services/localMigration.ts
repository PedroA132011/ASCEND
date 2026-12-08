import { loadRegisteredAccounts, readSocialGraph, type StoredAccount } from "../auth";
import { supabase } from "../lib/supabase";
import {
  clearAllLocalData,
  loadCollectionsAsync,
  loadMetaSync,
  loadSharedChatMessages,
  type LocalCollections,
  type LocalMeta,
} from "../storage";
import { importBackupToCloud, updateCloudProfile } from "./ascendRepository";

export const MIGRATION_RECEIPTS_KEY = "ascend.migratedAccounts.v1";

export type LocalAccountCandidate = {
  localAccountId: string;
  displayName: string;
  username: string;
  email: string;
  emailMatches: boolean;
  usernameMatches: boolean;
  alreadyMigratedToCurrent: boolean;
  counts: {
    missions: number;
    goals: number;
    habits: number;
    rewards: number;
    focus: number;
    events: number;
    redemptions: number;
    achievements: number;
    chatMessages: number;
    hasAvatar: boolean;
  };
  meta: LocalMeta;
  collections: LocalCollections;
};

export type MigrationReceipt = {
  localAccountId: string;
  cloudUserId: string;
  migratedAt: string;
  verifiedCounts: Record<string, number>;
};

export type MigrationExecutionResult =
  | {
      ok: true;
      verifiedCounts: Record<string, number>;
      migratedAvatar: boolean;
      migratedChatCount: number;
    }
  | { ok: false; error: string };

export function readMigrationReceipts(): Record<string, MigrationReceipt> {
  try {
    const raw = localStorage.getItem(MIGRATION_RECEIPTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, MigrationReceipt>) : {};
  } catch {
    return {};
  }
}

function saveMigrationReceipt(receipt: MigrationReceipt) {
  try {
    const current = readMigrationReceipts();
    current[`${receipt.cloudUserId}:${receipt.localAccountId}`] = receipt;
    localStorage.setItem(MIGRATION_RECEIPTS_KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
}

export async function inspectLocalMigrationCandidates(
  cloudUserId: string,
  cloudEmail: string,
  cloudUsername: string,
): Promise<LocalAccountCandidate[]> {
  const accounts: StoredAccount[] = loadRegisteredAccounts();
  const receipts = readMigrationReceipts();
  const sharedChat = loadSharedChatMessages();
  const socialGraph = readSocialGraph();
  const out: LocalAccountCandidate[] = [];

  for (const acc of accounts) {
    const { meta, hasStoredData } = loadMetaSync(acc.id);
    const { collections } = await loadCollectionsAsync(acc.id);
    const social = socialGraph[acc.id];
    const authoredPublicChat = sharedChat.filter(
      (m) => m.channelId === "geral" && m.senderAccountId === acc.id,
    );

    const hasContent =
      hasStoredData ||
      collections.missions.length > 0 ||
      collections.goals.length > 0 ||
      collections.habits.length > 0 ||
      collections.focus.length > 0 ||
      collections.rewards.length > 0 ||
      collections.events.length > 0 ||
      Boolean(collections.avatarData) ||
      authoredPublicChat.length > 0 ||
      Boolean(social?.friendIds.length);

    if (!hasContent) continue;

    const receiptKey = `${cloudUserId}:${acc.id}`;
    out.push({
      localAccountId: acc.id,
      displayName: acc.displayName,
      username: acc.username,
      email: acc.email,
      emailMatches: Boolean(cloudEmail) && acc.email.toLowerCase() === cloudEmail.toLowerCase(),
      usernameMatches: acc.username.toLowerCase() === cloudUsername.toLowerCase(),
      alreadyMigratedToCurrent: Boolean(receipts[receiptKey]),
      counts: {
        missions: collections.missions.length,
        goals: collections.goals.length,
        habits: collections.habits.length,
        rewards: collections.rewards.length,
        focus: collections.focus.length,
        events: collections.events.length,
        redemptions: collections.redemptions.length,
        achievements: Object.keys(collections.achievementHistory).length,
        chatMessages: authoredPublicChat.length,
        hasAvatar: Boolean(collections.avatarData || acc.publicProfile.avatar),
      },
      meta,
      collections: {
        ...collections,
        avatarData: collections.avatarData || acc.publicProfile.avatar || "",
      },
    });
  }

  // Verifica dados legados sem accountId (versão anterior ao sistema de contas)
  const legacyMeta = loadMetaSync(undefined);
  const legacyCollections = await loadCollectionsAsync(undefined);
  const hasLegacy =
    legacyMeta.hasStoredData ||
    legacyCollections.collections.missions.length > 0 ||
    legacyCollections.collections.habits.length > 0 ||
    legacyCollections.collections.focus.length > 0;

  if (hasLegacy) {
    out.push({
      localAccountId: "__legacy__",
      displayName: legacyMeta.meta.profile.name,
      username: legacyMeta.meta.profile.username,
      email: "",
      emailMatches: false,
      usernameMatches:
        legacyMeta.meta.profile.username.toLowerCase() === cloudUsername.toLowerCase(),
      alreadyMigratedToCurrent: Boolean(receipts[`${cloudUserId}:__legacy__`]),
      counts: {
        missions: legacyCollections.collections.missions.length,
        goals: legacyCollections.collections.goals.length,
        habits: legacyCollections.collections.habits.length,
        rewards: legacyCollections.collections.rewards.length,
        focus: legacyCollections.collections.focus.length,
        events: legacyCollections.collections.events.length,
        redemptions: legacyCollections.collections.redemptions.length,
        achievements: Object.keys(legacyCollections.collections.achievementHistory).length,
        chatMessages: 0,
        hasAvatar: Boolean(legacyCollections.collections.avatarData),
      },
      meta: legacyMeta.meta,
      collections: legacyCollections.collections,
    });
  }

  return out;
}

export async function executeLocalAccountMigration({
  candidate,
  cloudUserId,
  currentAvatarPath,
}: {
  candidate: LocalAccountCandidate;
  cloudUserId: string;
  currentAvatarPath: string;
}): Promise<MigrationExecutionResult> {
  try {
    // 1. Importação transacional e idempotente via RPC (preserva dados locais na origem)
    const verifiedCounts = await importBackupToCloud(
      {
        meta: candidate.meta,
        collections: candidate.collections,
      },
      "merge",
    );

    // Verifica integridade mínima dos registros esperados
    if (
      (candidate.counts.missions > 0 && (verifiedCounts.missions ?? 0) === 0) ||
      (candidate.counts.habits > 0 && (verifiedCounts.habits ?? 0) === 0) ||
      (candidate.counts.goals > 0 && (verifiedCounts.goals ?? 0) === 0)
    ) {
      throw new Error(
        "Falha na verificação de integridade dos registros migrados. Seus dados locais foram preservados.",
      );
    }

    // 2. Migra avatar local se ainda não existir na nuvem
    let migratedAvatar = false;
    if (candidate.collections.avatarData && !currentAvatarPath) {
      await updateCloudProfile(cloudUserId, {
        avatarInput: candidate.collections.avatarData,
        currentAvatarPath,
      });
      migratedAvatar = true;
    }

    // 3. Migra mensagens públicas (#geral) de autoria desta conta local com deduplicação por client_id
    let migratedChatCount = 0;
    if (candidate.localAccountId !== "__legacy__") {
      const authoredPublic = loadSharedChatMessages().filter(
        (m) => m.channelId === "geral" && m.senderAccountId === candidate.localAccountId,
      );
      if (authoredPublic.length > 0) {
        const rows = authoredPublic.map((m) => ({
          channel_id: "geral",
          sender_id: cloudUserId,
          client_id: `local-${candidate.localAccountId}-${m.id}`.slice(0, 80),
          text: m.text.slice(0, 400),
          created_at: new Date(m.sentAt).toISOString(),
        }));
        const { error: chatError } = await supabase
          .from("chat_messages")
          .upsert(rows, { onConflict: "sender_id,client_id", ignoreDuplicates: true });
        if (!chatError) {
          migratedChatCount = rows.length;
        }
      }
    }

    saveMigrationReceipt({
      localAccountId: candidate.localAccountId,
      cloudUserId,
      migratedAt: new Date().toISOString(),
      verifiedCounts,
    });

    return {
      ok: true,
      verifiedCounts,
      migratedAvatar,
      migratedChatCount,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro inesperado durante a migração. Nenhum dado local foi apagado.",
    };
  }
}

export async function cleanupMigratedLocalAccount(
  localAccountId: string,
  cloudUserId: string,
): Promise<boolean> {
  const receipts = readMigrationReceipts();
  if (!receipts[`${cloudUserId}:${localAccountId}`]) {
    throw new Error("A limpeza só é permitida após confirmação de migração bem-sucedida.");
  }

  if (localAccountId === "__legacy__") {
    await clearAllLocalData(undefined);
    return true;
  }

  await clearAllLocalData(localAccountId);
  return true;
}
