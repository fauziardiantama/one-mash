import { StateCreator } from 'zustand';
import {
  abortGroupTurn,
  getGroup,
  openclawWs,
  postGroupMessage,
  type GroupMessageItem,
  type OpenClawChatEvent,
  type PostGroupMessageResponse,
} from '../../api';
import { injectCharacterFirstMessage } from '../../api/modules/characters';
import type { AppStore, ChatMessage, ChatSlice, SessionSummary, ToolActivityItem } from '../types';

let wsBound = false;
let groupPollTimer: ReturnType<typeof setTimeout> | null = null;
let directSyncTimer: ReturnType<typeof setTimeout> | null = null;
let lastDirectEventAt = 0;

function stopGroupPoll(): void {
  if (groupPollTimer) {
    clearTimeout(groupPollTimer);
    groupPollTimer = null;
  }
}

function stopDirectSync(): void {
  if (directSyncTimer) {
    clearTimeout(directSyncTimer);
    directSyncTimer = null;
  }
}

function mapGroupHistory(groupId: string, history: GroupMessageItem[] = []): ChatMessage[] {
  return history.map((h, i) => ({
    id: `grp-${groupId}-${i}`,
    role: h.speaker === 'user' ? 'user' : 'ai',
    author: h.speaker === 'user' ? 'Anda' : h.speaker,
    text: h.text || '',
    createdAt: h.ts || h.createdAt,
  }));
}

export const MAIN_CHAT_SESSION_KEY = 'agent:main:main';
export const NOTIFICATION_HISTORY_SESSION_KEY = 'agent:main:notification-history';

export function extractSessionIdSuffix(key: string): string {
  const trimmed = key.trim();
  if (!trimmed.toLowerCase().startsWith('agent:')) return trimmed;
  const parts = trimmed.split(':');
  return parts.length >= 3 ? parts.slice(2).join(':') : trimmed;
}

export function isHiddenSystemSessionKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  const suffix = extractSessionIdSuffix(normalized);
  return (
    suffix === 'main' ||
    suffix === 'main-chat' ||
    suffix === 'notification-history' ||
    suffix === 'notifications' ||
    suffix.startsWith('group-') ||
    suffix.startsWith('group:') ||
    suffix.startsWith('cron:') ||
    suffix.startsWith('subagent:') ||
    suffix.startsWith('hook:') ||
    suffix.startsWith('acp:') ||
    suffix.startsWith('run:')
  );
}

function resolveDefaultSessionKey(agentId: string, state: AppStore): string {
  if (agentId === 'main') return MAIN_CHAT_SESSION_KEY;
  const legacyMainKey = `agent:${agentId}:main`;
  const cached = state.chat.mainSessionKeys[agentId];
  if (cached && cached !== legacyMainKey && !isHiddenSystemSessionKey(cached)) {
    return cached;
  }
  const existing = state.chat.sessions.find((s) => s.agentId === agentId && !isHiddenSystemSessionKey(s.key));
  if (existing) return existing.key;
  return `agent:${agentId}:chat-${Date.now()}`;
}

async function maybeInjectCharacterFirstMessage(
  agentId: string,
  sessionKey: string,
  state: AppStore,
): Promise<void> {
  const agent = state.agents.list.find((a) => a.id === agentId);
  const isCharacter =
    Boolean(agent?.isCharacter) ||
    state.agents.characters.some((c) => c.agentId === agentId);
  if (!isCharacter) return;
  await injectCharacterFirstMessage(agentId, sessionKey).catch(() => {});
}

interface OpenClawHistoryMsg {
  role?: string;
  content?: string | Array<{ type?: string; text?: string; name?: string; arguments?: unknown; [k: string]: unknown }>;
  timestamp?: number;
  id?: string;
}

function extractTextContent(content: OpenClawHistoryMsg['content']): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => (b.type === 'text' || !b.type) && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('');
}

function formatShortTime(ts?: number): string {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m}${ampm}`;
}

function extractToolActivities(rawMessages: OpenClawHistoryMsg[]): ToolActivityItem[] {
  const items: ToolActivityItem[] = [];
  rawMessages.forEach((msg, idx) => {
    if (!Array.isArray(msg.content)) return;
    msg.content.forEach((block, bIdx) => {
      if (block.type === 'toolCall' || block.type === 'tool_use') {
        const toolName = String(block.name || 'Tool');
        const ts = msg.timestamp || Date.now();
        items.push({
          id: `tool-${idx}-${bIdx}`,
          toolName,
          title: toolName.charAt(0).toUpperCase() + toolName.slice(1),
          subtitle: 'Dieksekusi oleh agen di sesi aktif',
          time: formatShortTime(ts),
          rawDate: new Date(ts),
          detail: block.arguments ? JSON.stringify(block.arguments, null, 2) : 'Pemanggilan tool OpenClaw.',
          stepDesc: `Executed ${toolName}`,
          statusLabel: 'Selesai',
        });
      }
    });
  });
  return items.reverse();
}

function makeUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const createChatSlice: StateCreator<AppStore, [], [], ChatSlice> = (set, get) => {
  const scheduleGroupPoll = (groupId: string, attemptsLeft = 90) => {
    stopGroupPoll();
    if (attemptsLeft <= 0) {
      set((s) => ({
        chat: {
          ...s.chat,
          isStreaming: false,
          error: 'Waktu tunggu balasan agen grup habis, coba muat ulang grup.',
        },
      }));
      return;
    }

    groupPollTimer = setTimeout(async () => {
      groupPollTimer = null;
      const cur = get().chat;
      if (cur.mode !== 'group' || cur.activeGroupId !== groupId) return;

      try {
        const detail = await getGroup(groupId);
        const latest = get().chat;
        if (latest.mode !== 'group' || latest.activeGroupId !== groupId) return;

        const mapped = mapGroupHistory(groupId, detail.history || []);
        const stillRunning = Boolean(detail.pendingTurn?.active);
        const turnError = detail.pendingTurn?.error || null;

        set((s) => ({
          chat: {
            ...s.chat,
            messages: mapped,
            isStreaming: stillRunning,
            error: !stillRunning && turnError ? turnError : s.chat.error,
          },
        }));

        if (stillRunning) {
          scheduleGroupPoll(groupId, attemptsLeft - 1);
        }
      } catch {
        scheduleGroupPoll(groupId, attemptsLeft - 1);
      }
    }, 2000);
  };

    const executeGroupTurn = async (
      groupId: string,
      run: () => Promise<PostGroupMessageResponse>,
      fallbackErr: string,
    ) => {
      try {
        const res = await run();
        if (res.reply !== undefined) {
          set((s) => ({
            chat: {
              ...s.chat,
              isStreaming: false,
              messages: [
                ...s.chat.messages,
                {
                  id: `grp-ai-${Date.now()}`,
                  role: 'ai',
                  author: res.speaker,
                  text: res.reply as string,
                  createdAt: Date.now(),
                },
              ],
            },
          }));
        } else {
          scheduleGroupPoll(groupId);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : fallbackErr;
        set((s) => ({
          chat: { ...s.chat, isStreaming: false, error: msg },
        }));
      }
    };

    const syncDirectHistory = async (agentId: string, sessionKey: string): Promise<boolean> => {
    try {
      const historyRes = await openclawWs.call<{
        messages?: OpenClawHistoryMsg[];
        sessionInfo?: { hasActiveRun?: boolean };
      }>('chat.history', { sessionKey, limit: 100 });

      const cur = get().chat;
      if (cur.mode !== 'direct' || cur.activeSessionKey !== sessionKey) return false;

      const raw = Array.isArray(historyRes?.messages) ? historyRes.messages : [];
      const serverMessages: ChatMessage[] = raw
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m, i) => ({
          id: m.id || `${sessionKey}-${i}`,
          role: (m.role === 'assistant' ? 'ai' : 'user') as 'user' | 'ai',
          text: extractTextContent(m.content),
          createdAt: m.timestamp,
        }))
        .filter((m) => m.text.length > 0);

      const hasActiveRun = Boolean(historyRes?.sessionInfo?.hasActiveRun);
      const localCommittedCount = cur.messages.filter((m) => !m.streaming).length;
      const shouldReplace = !hasActiveRun || serverMessages.length >= localCommittedCount;

      set((s) => ({
        chat: {
          ...s.chat,
          messages: shouldReplace ? serverMessages : s.chat.messages,
          toolActivities: extractToolActivities(raw),
          isStreaming: hasActiveRun,
          activeRunId: hasActiveRun ? s.chat.activeRunId : null,
          wsStatus: hasActiveRun ? 'streaming' : 'connected',
          loading: false,
        },
      }));
      return hasActiveRun;
    } catch {
      return get().chat.isStreaming;
    }
  };

  const scheduleDirectSync = (agentId: string, sessionKey: string, attemptsLeft = 60) => {
    stopDirectSync();
    if (attemptsLeft <= 0) return;

    directSyncTimer = setTimeout(async () => {
      directSyncTimer = null;
      const cur = get().chat;
      if (cur.mode !== 'direct' || cur.activeSessionKey !== sessionKey || !cur.isStreaming) {
        return;
      }

      if (Date.now() - lastDirectEventAt < 3500) {
        scheduleDirectSync(agentId, sessionKey, attemptsLeft - 1);
        return;
      }

      const stillActive = await syncDirectHistory(agentId, sessionKey);
      if (stillActive && get().chat.isStreaming) {
        scheduleDirectSync(agentId, sessionKey, attemptsLeft - 1);
      }
    }, 4000);
  };

  return {
    chat: {
    mode: 'direct',
    activeGroupId: null,
    activeGroupSpeaker: null,
    activeSessionKey: MAIN_CHAT_SESSION_KEY,
    activeSessionModel: null,
    activeSessionModelOverridden: false,
    switchingModel: false,
    mainSessionKeys: { main: MAIN_CHAT_SESSION_KEY },
    sessions: [],
    messages: [],
    toolActivities: [],
    replyTo: null,
    wsStatus: 'disconnected',
    isStreaming: false,
    activeRunId: null,
    loading: false,
    error: null,

    setReplyTo: (replyTo) =>
      set((state) => ({
        chat: { ...state.chat, replyTo },
      })),

    initWsBindings: () => {
      if (wsBound) return;
      wsBound = true;

      openclawWs.setListeners({
        onStatusChange: (wsStatus) => {
          set((state) => ({
            chat: { ...state.chat, wsStatus },
          }));
        },
        onConnected: (isReconnect) => {
          if (!isReconnect) return;
          const s = get();
          if (s.chat.mode === 'direct' && s.chat.activeSessionKey) {
            const agentId = s.agents.activeAgentId || 'main';
            const key = s.chat.activeSessionKey;
            openclawWs
              .call('sessions.messages.subscribe', { key, agentId })
              .catch(() => {});
            syncDirectHistory(agentId, key).then((stillActive) => {
              if (stillActive) scheduleDirectSync(agentId, key);
            });
          } else if (s.chat.mode === 'group' && s.chat.activeGroupId) {
            get().chat.openGroupChat(s.chat.activeGroupId).catch(() => {});
          }
        },
        onError: (msg) => {
          set((state) => ({
            chat: { ...state.chat, error: msg },
          }));
        },
        onChatEvent: (payload: OpenClawChatEvent) => {
          const state = get();
          if (state.chat.mode !== 'direct') return;
          if (payload.sessionKey && payload.sessionKey !== state.chat.activeSessionKey) return;

          const text = extractTextContent(payload.message?.content);

          if (payload.state === 'delta') {
            lastDirectEventAt = Date.now();
            set((s) => {
              const msgs = [...s.chat.messages];
              const lastIdx = msgs.length - 1;
              const last = lastIdx >= 0 ? msgs[lastIdx] : null;
              if (last && last.role === 'ai' && last.streaming) {
                msgs[lastIdx] = { ...last, text: text || last.text };
              } else if (text) {
                msgs.push({
                  id: `ai-stream-${payload.runId || Date.now()}`,
                  role: 'ai',
                  text,
                  streaming: true,
                });
              }
              return {
                chat: {
                  ...s.chat,
                  messages: msgs,
                  isStreaming: true,
                  wsStatus: 'streaming',
                },
              };
            });
          } else if (payload.state === 'final') {
            lastDirectEventAt = Date.now();
            stopDirectSync();
            set((s) => {
              const msgs = [...s.chat.messages];
              const lastIdx = msgs.length - 1;
              const last = lastIdx >= 0 ? msgs[lastIdx] : null;
              if (last && last.role === 'ai' && last.streaming) {
                msgs[lastIdx] = { ...last, text: text || last.text, streaming: false };
              } else if (text) {
                msgs.push({
                  id: `ai-${payload.runId || Date.now()}`,
                  role: 'ai',
                  text,
                  streaming: false,
                });
              }
              return {
                chat: {
                  ...s.chat,
                  messages: msgs,
                  isStreaming: false,
                  activeRunId: null,
                  wsStatus: 'connected',
                },
              };
            });
            if (!text) {
              syncDirectHistory(state.agents.activeAgentId || 'main', state.chat.activeSessionKey).catch(() => {});
            }
          } else if (payload.state === 'error' || payload.state === 'aborted') {
            stopDirectSync();
            set((s) => ({
              chat: {
                ...s.chat,
                isStreaming: false,
                activeRunId: null,
                wsStatus: 'connected',
                error: payload.state === 'error' ? payload.errorMessage || 'Eksekusi chat gagal' : null,
              },
            }));
          }
        },
      });
    },

    openDirectChat: async (targetAgentId, explicitSessionKey) => {
      stopGroupPoll();
      stopDirectSync();
      get().chat.initWsBindings();
      const agentId = (targetAgentId || get().agents.activeAgentId || 'main').trim();
      const preState = get();
      const sessionKey = explicitSessionKey || resolveDefaultSessionKey(agentId, preState);
      const isFreshFallbackSession =
        !explicitSessionKey &&
        agentId !== 'main' &&
        preState.chat.mainSessionKeys[agentId] !== sessionKey &&
        !preState.chat.sessions.some((s) => s.key === sessionKey);
      const rememberedKey =
        agentId === 'main'
          ? MAIN_CHAT_SESSION_KEY
          : isHiddenSystemSessionKey(sessionKey)
            ? get().chat.mainSessionKeys[agentId]
            : sessionKey;

      const activeAgent = get().agents.list.find((a) => a.id === agentId);
      set((s) => ({
        agents: {
          ...s.agents,
          activeAgentId: agentId,
        },
        chat: {
          ...s.chat,
          mode: 'direct',
          activeGroupId: null,
          activeSessionKey: sessionKey,
          activeSessionModel: activeAgent?.modelPrimary || null,
          activeSessionModelOverridden: false,
          mainSessionKeys: rememberedKey
            ? { ...s.chat.mainSessionKeys, [agentId]: rememberedKey }
            : s.chat.mainSessionKeys,
          loading: true,
          error: null,
        },
      }));

      try {
        await openclawWs.connect();
        if (isFreshFallbackSession) {
          await openclawWs.call('sessions.create', { key: sessionKey, agentId }).catch(() => {});
          await maybeInjectCharacterFirstMessage(agentId, sessionKey, get());
        }
        await openclawWs.call('sessions.messages.subscribe', { key: sessionKey, agentId }).catch(() => {});
        const stillActive = await syncDirectHistory(agentId, sessionKey);
        if (stillActive) {
          lastDirectEventAt = 0;
          scheduleDirectSync(agentId, sessionKey);
        }
        get().chat.loadSessions().catch(() => {});
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat sesi OpenClaw';
        set((s) => ({
          chat: { ...s.chat, messages: [], loading: false, error: msg },
        }));
      }
    },

    openGroupChat: async (groupId: string) => {
      stopGroupPoll();
      set((s) => ({
        chat: {
          ...s.chat,
          mode: 'group',
          activeGroupId: groupId,
          loading: true,
          isStreaming: false,
          error: null,
        },
      }));
      try {
        const detail = await getGroup(groupId);
        const messages = mapGroupHistory(groupId, detail?.history || []);
        const pending = Boolean(detail?.pendingTurn?.active);
        const members = Array.isArray(detail?.members) ? detail.members : [];
        set((s) => {
          const curSpeaker = s.chat.activeGroupSpeaker;
          const nextSpeaker = curSpeaker && members.includes(curSpeaker) ? curSpeaker : members[0] || 'main';
          return {
            chat: {
              ...s.chat,
              activeGroupSpeaker: nextSpeaker,
              messages,
              loading: false,
              isStreaming: pending,
              error: !pending && detail?.pendingTurn?.error ? detail.pendingTurn.error : null,
            },
          };
        });
        if (pending) {
          scheduleGroupPoll(groupId);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat percakapan grup';
        set((s) => ({
          chat: { ...s.chat, loading: false, isStreaming: false, error: msg },
        }));
      }
    },

    setGroupSpeaker: (agentId: string) =>
      set((s) => ({
        chat: { ...s.chat, activeGroupSpeaker: agentId },
      })),

    triggerGroupTurn: async (groupSpeaker?: string) => {
      const state = get();
      if (state.chat.mode !== 'group' || !state.chat.activeGroupId || state.chat.isStreaming) {
        return;
      }
      const groupId = state.chat.activeGroupId;
      const group = state.groups.list.find((g) => g.id === groupId);
      const speaker = groupSpeaker || state.chat.activeGroupSpeaker || group?.members?.[0] || 'main';
      set((s) => ({
        chat: { ...s.chat, activeGroupSpeaker: speaker, isStreaming: true, error: null },
      }));
      await executeGroupTurn(
        groupId,
        () => postGroupMessage(groupId, undefined, speaker),
        'Gagal memicu balasan agen grup',
      );
    },

    loadSessions: async () => {
      try {
        get().chat.initWsBindings();
        await openclawWs.connect();
        const res = await openclawWs.call<{
          sessions?: Array<{
            key?: string;
            sessionKey?: string;
            createdAt?: number;
            updatedAt?: number;
            label?: string;
            model?: string;
            modelProvider?: string;
            modelOverrideSource?: string | null;
            isMain?: boolean;
            isBackground?: boolean;
            classification?: string;
            createdVia?: string;
          }>;
        }>('sessions.list', { limit: 100 });

        const raw = Array.isArray(res?.sessions) ? res.sessions : [];
        const allParsed = raw
          .map((s) => {
            const key = s.key || s.sessionKey || '';
            const parts = key.split(':');
            const agentId = parts[1] || 'main';
            const title = s.label || extractSessionIdSuffix(key) || key;
            const isOpenClawSystem =
              isHiddenSystemSessionKey(key) ||
              Boolean(s.isMain) ||
              Boolean(s.isBackground) ||
              (typeof s.classification === 'string' && s.classification !== 'direct') ||
              (typeof s.createdVia === 'string' && s.createdVia !== 'operator');
            return {
              summary: {
                key,
                agentId,
                title,
                label: s.label,
                createdAt: s.createdAt,
                updatedAt: s.updatedAt,
                model: s.model,
                modelProvider: s.modelProvider,
                modelOverrideSource: s.modelOverrideSource,
              } satisfies SessionSummary,
              isOpenClawSystem,
            };
          })
          .filter((item) => Boolean(item.summary.key));

        const activeKey = get().chat.activeSessionKey;
        const activeMeta = allParsed.find((item) => item.summary.key === activeKey)?.summary;
        const sessions = allParsed
          .filter((item) => !item.isOpenClawSystem)
          .map((item) => item.summary);

        set((state) => {
          const resolvedModel = activeMeta?.model
            ? activeMeta.modelProvider
              ? `${activeMeta.modelProvider}/${activeMeta.model}`
              : activeMeta.model
            : state.chat.activeSessionModel;
          const overridden = activeMeta ? activeMeta.modelOverrideSource === 'user' : state.chat.activeSessionModelOverridden;
          return {
            chat: {
              ...state.chat,
              sessions,
              activeSessionModel: resolvedModel,
              activeSessionModelOverridden: overridden,
            },
          };
        });
      } catch {}
    },

    newDirectSession: async () => {
      const agentId = get().agents.activeAgentId || 'main';
      const newKey = `agent:${agentId}:chat-${Date.now()}`;
      set((state) => ({
        chat: {
          ...state.chat,
          mode: 'direct',
          activeGroupId: null,
          activeSessionKey: newKey,
          messages: [],
          toolActivities: [],
        },
      }));
      await openclawWs.call('sessions.create', { key: newKey, agentId }).catch(() => {});
      await maybeInjectCharacterFirstMessage(agentId, newKey, get());
      await get().chat.openDirectChat(agentId, newKey);
      get().chat.loadSessions().catch(() => {});
    },

    renameSession: async (sessionKey: string, nextLabel: string) => {
      const trimmed = nextLabel.trim();
      if (!trimmed) {
        throw new Error('Nama sesi tidak boleh kosong');
      }
      await openclawWs.connect();
      await openclawWs.call('sessions.patch', {
        key: sessionKey,
        label: trimmed,
      });
      set((state) => ({
        chat: {
          ...state.chat,
          sessions: state.chat.sessions.map((s) =>
            s.key === sessionKey ? { ...s, title: trimmed, label: trimmed } : s,
          ),
        },
      }));
      get().chat.loadSessions().catch(() => {});
    },

    deleteSession: async (sessionKey: string) => {
      await openclawWs.connect();
      await openclawWs.call('sessions.delete', { key: sessionKey });
      const cur = get();
      const deletingActive = cur.chat.mode === 'direct' && cur.chat.activeSessionKey === sessionKey;
      set((state) => ({
        chat: {
          ...state.chat,
          sessions: state.chat.sessions.filter((s) => s.key !== sessionKey),
        },
      }));
      if (deletingActive) {
        await get().chat.openDirectChat('main', MAIN_CHAT_SESSION_KEY);
      }
      get().chat.loadSessions().catch(() => {});
    },

    setSessionModel: async (modelRef: string | null) => {
      const state = get();
      const sessionKey = state.chat.activeSessionKey;
      const agentId = state.agents.activeAgentId || 'main';
      set((s) => ({
        chat: { ...s.chat, switchingModel: true, error: null },
      }));
      try {
        await openclawWs.connect();
        let patchRes: {
          resolved?: { modelProvider?: string; model?: string };
          entry?: { modelOverrideSource?: string };
        };
        try {
          patchRes = await openclawWs.call('sessions.patch', {
            key: sessionKey,
            model: modelRef,
          });
        } catch {
          await openclawWs.call('sessions.create', { key: sessionKey, agentId }).catch(() => {});
          patchRes = await openclawWs.call('sessions.patch', {
            key: sessionKey,
            model: modelRef,
          });
        }

        const prov = patchRes?.resolved?.modelProvider;
        const mod = patchRes?.resolved?.model;
        const nextModel = mod ? (prov ? `${prov}/${mod}` : mod) : modelRef;
        const overridden =
          modelRef !== null && (patchRes?.entry?.modelOverrideSource === 'user' || Boolean(modelRef));

        set((s) => ({
          chat: {
            ...s.chat,
            switchingModel: false,
            activeSessionModel: nextModel,
            activeSessionModelOverridden: overridden,
          },
        }));
        get().chat.loadSessions().catch(() => {});
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal mengubah model sesi';
        set((s) => ({
          chat: { ...s.chat, switchingModel: false, error: msg },
        }));
        throw err;
      }
    },

    sendMessage: async (text, groupSpeaker) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const state = get();
      const replyTo = state.chat.replyTo;
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: trimmed,
        createdAt: Date.now(),
        ...(replyTo ? { replyTo } : {}),
      };

      const outboundText = replyTo ? `[Membalas ${replyTo.author}: "${replyTo.text}"]\n${trimmed}` : trimmed;

      set((s) => ({
        chat: {
          ...s.chat,
          messages: [...s.chat.messages, userMsg],
          replyTo: null,
          isStreaming: true,
          error: null,
        },
      }));

      if (state.chat.mode === 'group' && state.chat.activeGroupId) {
        const groupId = state.chat.activeGroupId;
        const group = state.groups.list.find((g) => g.id === groupId);
        const speaker = groupSpeaker || state.chat.activeGroupSpeaker || group?.members?.[0] || 'main';
        await executeGroupTurn(
          groupId,
          () => postGroupMessage(groupId, outboundText, speaker),
          'Gagal mengirim pesan grup',
        );
        return;
      }

      const agentId = state.agents.activeAgentId || 'main';
      const sessionKey = state.chat.activeSessionKey || resolveDefaultSessionKey(agentId, state);
      try {
        await openclawWs.connect();
        await openclawWs.call('sessions.messages.subscribe', { key: sessionKey, agentId }).catch(() => {});
        const sendRes = await openclawWs.call<{ runId?: string }>('chat.send', {
          sessionKey,
          agentId,
          message: outboundText,
          idempotencyKey: makeUuid(),
        });
        lastDirectEventAt = Date.now();
        scheduleDirectSync(agentId, sessionKey);
        set((s) => ({
          chat: {
            ...s.chat,
            activeRunId: sendRes?.runId || null,
          },
        }));
        get().chat.loadSessions().catch(() => {});
      } catch (err: unknown) {
        stopDirectSync();
        const msg = err instanceof Error ? err.message : 'Gagal mengirim pesan ke OpenClaw';
        set((s) => ({
          chat: { ...s.chat, isStreaming: false, error: msg },
        }));
      }
    },

    abortGeneration: async () => {
      const { mode, activeGroupId, activeSessionKey, activeRunId } = get().chat;
      if (mode === 'group' && activeGroupId) {
        stopGroupPoll();
        await abortGroupTurn(activeGroupId).catch(() => {});
        set((s) => ({
          chat: { ...s.chat, isStreaming: false, activeRunId: null },
        }));
        return;
      }
      stopDirectSync();
      try {
        await openclawWs.call('chat.abort', {
          sessionKey: activeSessionKey,
          ...(activeRunId ? { runId: activeRunId } : {}),
        });
      } catch {}
      set((s) => ({
        chat: { ...s.chat, isStreaming: false, activeRunId: null, wsStatus: 'connected' },
      }));
    },
  },
  };
};
