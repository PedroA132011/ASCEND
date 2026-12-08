import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { PlayerPresence } from "../community";

export type SyncConnectionStatus = "connecting" | "connected" | "reconnecting" | "error";

export type RealtimeSyncCallbacks = {
  userId: string;
  tabId: string;
  onStatusChange: (status: SyncConnectionStatus) => void;
  onPersonalDataChange: () => void;
  onSocialOrCommunityChange: () => void;
  onChatInsert: (row: {
    id: string;
    channel_id: string;
    sender_id: string;
    text: string;
    created_at: string;
  }) => void;
  onChatDelete: (id: string) => void;
  onPresenceChange: (presenceMap: Map<string, PlayerPresence>) => void;
};

export type RealtimeController = {
  updatePresenceStatus: (isFocusing: boolean) => Promise<void>;
  cleanup: () => Promise<void>;
};

export function startAscendRealtime(callbacks: RealtimeSyncCallbacks): RealtimeController {
  const {
    userId,
    tabId,
    onStatusChange,
    onPersonalDataChange,
    onSocialOrCommunityChange,
    onChatInsert,
    onChatDelete,
    onPresenceChange,
  } = callbacks;

  let disposed = false;
  let personalTimer: number | null = null;
  let communityTimer: number | null = null;
  let currentFocusState = false;

  const schedulePersonalRefresh = () => {
    if (disposed) return;
    if (personalTimer !== null) window.clearTimeout(personalTimer);
    personalTimer = window.setTimeout(() => {
      if (!disposed) onPersonalDataChange();
    }, 180);
  };

  const scheduleCommunityRefresh = () => {
    if (disposed) return;
    if (communityTimer !== null) window.clearTimeout(communityTimer);
    communityTimer = window.setTimeout(() => {
      if (!disposed) onSocialOrCommunityChange();
    }, 220);
  };

  onStatusChange("connecting");

  const dataChannel: RealtimeChannel = supabase
    .channel(`ascend:sync:${userId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "missions", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "goals", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "habits", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "rewards", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "reward_redemptions", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "focus_logs", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "attribute_events", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "achievement_unlocks", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "system_notices", filter: `user_id=eq.${userId}` },
      schedulePersonalRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_blocks", filter: `blocker_id=eq.${userId}` },
      scheduleCommunityRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "chat_channel_clears", filter: `user_id=eq.${userId}` },
      scheduleCommunityRefresh,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "friendships" },
      (payload) => {
        const rec = (payload.new ?? payload.old) as {
          requester_id?: string;
          addressee_id?: string;
        } | null;
        if (rec?.requester_id === userId || rec?.addressee_id === userId) {
          scheduleCommunityRefresh();
        }
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "player_public_snapshots" },
      scheduleCommunityRefresh,
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "chat_messages" },
      (payload) => {
        if (disposed) return;
        const row = payload.new as {
          id: string;
          channel_id: string;
          sender_id: string;
          text: string;
          created_at: string;
        };
        onChatInsert(row);
      },
    )
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "chat_messages" },
      (payload) => {
        if (disposed) return;
        const row = payload.old as { id?: string } | null;
        if (row?.id) onChatDelete(row.id);
      },
    )
    .subscribe((status) => {
      if (disposed) return;
      if (status === "SUBSCRIBED") {
        onStatusChange("connected");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        onStatusChange("reconnecting");
      } else if (status === "CLOSED") {
        onStatusChange("error");
      }
    });

  const presenceChannel: RealtimeChannel = supabase.channel("ascend:presence", {
    config: { presence: { key: userId } },
  });

  const syncPresenceMap = () => {
    if (disposed) return;
    const rawState = presenceChannel.presenceState<{
      userId?: string;
      status?: PlayerPresence;
      tabId?: string;
    }>();
    const next = new Map<string, PlayerPresence>();
    for (const [key, metas] of Object.entries(rawState)) {
      if (!metas.length) continue;
      const hasFocus = metas.some((m) => m.status === "Em foco");
      next.set(key, hasFocus ? "Em foco" : "Online");
    }
    onPresenceChange(next);
  };

  presenceChannel
    .on("presence", { event: "sync" }, syncPresenceMap)
    .on("presence", { event: "join" }, syncPresenceMap)
    .on("presence", { event: "leave" }, syncPresenceMap)
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED" && !disposed) {
        await presenceChannel.track({
          userId,
          tabId,
          status: currentFocusState ? "Em foco" : "Online",
          updatedAt: Date.now(),
        });
      }
    });

  return {
    async updatePresenceStatus(isFocusing: boolean) {
      currentFocusState = isFocusing;
      if (disposed) return;
      try {
        await presenceChannel.track({
          userId,
          tabId,
          status: isFocusing ? "Em foco" : "Online",
          updatedAt: Date.now(),
        });
      } catch {
        /* ignore transient presence track failure */
      }
    },
    async cleanup() {
      disposed = true;
      if (personalTimer !== null) window.clearTimeout(personalTimer);
      if (communityTimer !== null) window.clearTimeout(communityTimer);
      try {
        await presenceChannel.untrack();
      } catch {
        /* ignore */
      }
      await Promise.all([
        supabase.removeChannel(dataChannel),
        supabase.removeChannel(presenceChannel),
      ]);
    },
  };
}
