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
import type { AppStore, ChatMessage, ChatSlice } from '../types';
import {
  MAIN_CHAT_SESSION_KEY,
  NOTIFICATION_HISTORY_SESSION_KEY,
  RunSeqTracker,
  extractReplyToId,
  extractSessionIdSuffix,
  extractTextContent,
  extractToolActivities,
  isHiddenSystemSessionKey,
  isSilentReply,
  parseSessionRow,
  projectHistoryMessages,
  resolveReplyTargets,
  type OpenClawHistoryMsg,
  type OpenClawHistoryResponse,
  type OpenClawSessionRow,
  type OpenClawSessionsChangedEvent,
} from './chatProtocol';

export { MAIN_CHAT_SESSION_KEY, NOTIFICATION_HISTORY_SESSION_KEY, extractSessionIdSuffix, isHiddenSystemSessionKey };

let wsBound = false;
let groupPollTimer: ReturnType<typeof setTimeout> | null = null;
let subscribedSessionKey: string | null = null;
const runSeqTracker = new RunSeqTracker();

function stopGroupPoll(): void {
  if (groupPollTimer) {
    clearTimeout(groupPollTimer);
    groupPollTimer = null;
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

function resolveDefaultAiName(state: AppStore, agentId: string): string {
  return state.agents.list.find((a) => a.id === agentId)?.name || 'OpenClaw';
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

  const applySessionsSnapshot = (rawRows: OpenClawSessionRow[]) => {
    const allParsed = rawRows
      .map(parseSessionRow)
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
      const overridden = activeMeta
        ? activeMeta.modelOverrideSource === 'user'
        : state.chat.activeSessionModelOverridden;
      return {
        chat: {
          ...state.chat,
          sessions,
          activeSessionModel: resolvedModel,
          activeSessionModelOverridden: overridden,
        },
      };
    });
  };

  const syncDirectHistory = async (agentId: string, sessionKey: string): Promise<boolean> => {
    try {
      const historyRes = await openclawWs.call<OpenClawHistoryResponse>('chat.history', {
        sessionKey,
        limit: 100,
      });

      const curState = get();
      const cur = curState.chat;
      if (cur.mode !== 'direct' || cur.activeSessionKey !== sessionKey) return false;

      const raw = Array.isArray(historyRes?.messages) ? historyRes.messages : [];
      const defaultAiName = resolveDefaultAiName(curState, agentId);
      const serverMessages = projectHistoryMessages(
        sessionKey,
        raw,
        historyRes?.inFlightRun,
        defaultAiName,
      );

      const hasInFlight = Boolean(
        historyRes?.inFlightRun &&
          (historyRes.inFlightRun.runId || historyRes.inFlightRun.text !== undefined),
      );
      const activeRunIds = Array.isArray(historyRes?.sessionInfo?.activeRunIds)
        ? historyRes.sessionInfo.activeRunIds
        : null;
      const hasActiveRun =
        hasInFlight ||
        Boolean(historyRes?.sessionInfo?.hasActiveRun) ||
        Boolean(activeRunIds && activeRunIds.length > 0);
      const adoptedRunId = historyRes?.inFlightRun?.runId || activeRunIds?.[0] || null;

      set((s) => ({
        chat: {
          ...s.chat,
          messages: serverMessages,
          toolActivities: extractToolActivities(raw),
          isStreaming: hasActiveRun,
          activeRunId: hasActiveRun ? adoptedRunId || s.chat.activeRunId : null,
          activeRunIds,
          hasMoreHistory: Boolean(historyRes?.hasMore),
          historyNextOffset:
            typeof historyRes?.nextOffset === 'number' ? historyRes.nextOffset : null,
          wsStatus: hasActiveRun ? 'streaming' : 'connected',
          loading: false,
        },
      }));
      return hasActiveRun;
    } catch {
      return get().chat.isStreaming;
    }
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
    activeRunIds: null,
    hasMoreHistory: false,
    historyNextOffset: null,
    loadingMoreHistory: false,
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
          runSeqTracker.reset();
          const s = get();
          openclawWs
            .call<{ list?: { sessions?: OpenClawSessionRow[] } }>('sessions.subscribe', { limit: 100 })
            .then((res) => {
              if (Array.isArray(res?.list?.sessions)) {
                applySessionsSnapshot(res.list.sessions);
              }
            })
            .catch(() => {});

          if (s.chat.mode === 'direct' && s.chat.activeSessionKey) {
            const agentId = s.agents.activeAgentId || 'main';
            const key = s.chat.activeSessionKey;
            subscribedSessionKey = key;
            openclawWs
              .call('sessions.messages.subscribe', { key, agentId })
              .catch(() => {});
            if (isReconnect) {
              syncDirectHistory(agentId, key).catch(() => {});
            }
          } else if (s.chat.mode === 'group' && s.chat.activeGroupId) {
            get().chat.openGroupChat(s.chat.activeGroupId).catch(() => {});
          }
        },
        onSessionsChanged: (rawPayload: unknown) => {
          const payload = (rawPayload || {}) as OpenClawSessionsChangedEvent;
          if (payload.deleted && (payload.key || payload.sessionKey)) {
            const delKey = payload.key || payload.sessionKey;
            set((s) => ({
              chat: {
                ...s.chat,
                sessions: s.chat.sessions.filter((item) => item.key !== delKey),
              },
            }));
            return;
          }
          if (payload.session) {
            const parsed = parseSessionRow(payload.session);
            if (!parsed.summary.key) return;
            set((s) => {
              const idx = s.chat.sessions.findIndex((item) => item.key === parsed.summary.key);
              let nextSessions = s.chat.sessions;
              if (!parsed.isOpenClawSystem) {
                nextSessions =
                  idx >= 0
                    ? s.chat.sessions.map((item, i) => (i === idx ? parsed.summary : item))
                    : [parsed.summary, ...s.chat.sessions];
              } else if (idx >= 0) {
                nextSessions = s.chat.sessions.filter((item) => item.key !== parsed.summary.key);
              }
              const isActive = s.chat.activeSessionKey === parsed.summary.key;
              const nextModel =
                isActive && parsed.summary.model
                  ? parsed.summary.modelProvider
                    ? `${parsed.summary.modelProvider}/${parsed.summary.model}`
                    : parsed.summary.model
                  : s.chat.activeSessionModel;
              return {
                chat: {
                  ...s.chat,
                  sessions: nextSessions,
                  activeSessionModel: nextModel,
                },
              };
            });
            return;
          }
          get().chat.loadSessions().catch(() => {});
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

          const runId = typeof payload.runId === 'string' ? payload.runId : '';
          if (runId && typeof payload.seq === 'number') {
            const verdict = runSeqTracker.accept(runId, payload.seq);
            if (verdict === 'stale') return;
            if (verdict === 'gap') {
              syncDirectHistory(
                state.agents.activeAgentId || 'main',
                state.chat.activeSessionKey,
              ).catch(() => {});
            }
          }

          const text = extractTextContent(payload.message?.content);
          const replyToId =
            extractReplyToId((payload.message || {}) as OpenClawHistoryMsg) ||
            (typeof payload.replyToId === 'string' ? payload.replyToId : undefined);
          const defaultAiName = resolveDefaultAiName(
            state,
            state.agents.activeAgentId || 'main',
          );

          if (payload.state === 'delta') {
            if (isSilentReply(text)) return;
            set((s) => {
              const msgs = [...s.chat.messages];
              const lastIdx = msgs.length - 1;
              const last = lastIdx >= 0 ? msgs[lastIdx] : null;
              if (last && last.role === 'ai' && last.streaming) {
                msgs[lastIdx] = {
                  ...last,
                  text: text || last.text,
                  ...(replyToId ? { replyToId } : {}),
                };
              } else if (text) {
                msgs.push({
                  id: `ai-stream-${runId || Date.now()}`,
                  role: 'ai',
                  text,
                  streaming: true,
                  ...(replyToId ? { replyToId } : {}),
                });
              }
              return {
                chat: {
                  ...s.chat,
                  messages: resolveReplyTargets(msgs, defaultAiName),
                  isStreaming: true,
                  wsStatus: 'streaming',
                },
              };
            });
          } else if (payload.state === 'final') {
            if (runId) runSeqTracker.clear(runId);
            const silent = isSilentReply(text);
            set((s) => {
              let msgs = [...s.chat.messages];
              const lastIdx = msgs.length - 1;
              const last = lastIdx >= 0 ? msgs[lastIdx] : null;
              if (silent) {
                if (last && last.role === 'ai' && last.streaming) {
                  msgs = msgs.slice(0, -1);
                }
              } else if (last && last.role === 'ai' && last.streaming) {
                msgs[lastIdx] = {
                  ...last,
                  text: text || last.text,
                  streaming: false,
                  ...(replyToId ? { replyToId } : {}),
                };
              } else if (text) {
                msgs.push({
                  id: `ai-${runId || Date.now()}`,
                  role: 'ai',
                  text,
                  streaming: false,
                  ...(replyToId ? { replyToId } : {}),
                });
              }
              return {
                chat: {
                  ...s.chat,
                  messages: resolveReplyTargets(msgs, defaultAiName),
                  isStreaming: false,
                  activeRunId: null,
                  wsStatus: 'connected',
                },
              };
            });
            if (!text && !silent) {
              syncDirectHistory(
                state.agents.activeAgentId || 'main',
                state.chat.activeSessionKey,
              ).catch(() => {});
            }
          } else if (payload.state === 'error' || payload.state === 'aborted') {
            if (runId) runSeqTracker.clear(runId);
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
      runSeqTracker.reset();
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
          hasMoreHistory: false,
          historyNextOffset: null,
          loadingMoreHistory: false,
          mainSessionKeys: rememberedKey
            ? { ...s.chat.mainSessionKeys, [agentId]: rememberedKey }
            : s.chat.mainSessionKeys,
          loading: true,
          error: null,
        },
      }));

      try {
        await openclawWs.connect();
        if (subscribedSessionKey && subscribedSessionKey !== sessionKey) {
          await openclawWs
            .call('sessions.messages.unsubscribe', { key: subscribedSessionKey })
            .catch(() => {});
        }
        if (isFreshFallbackSession) {
          await openclawWs.call('sessions.create', { key: sessionKey, agentId }).catch(() => {});
          await maybeInjectCharacterFirstMessage(agentId, sessionKey, get());
        }
        subscribedSessionKey = sessionKey;
        await openclawWs.call('sessions.messages.subscribe', { key: sessionKey, agentId }).catch(() => {});
        await syncDirectHistory(agentId, sessionKey);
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
        const subRes = await openclawWs
          .call<{ list?: { sessions?: OpenClawSessionRow[] } }>('sessions.subscribe', { limit: 100 })
          .catch(() => null);
        if (Array.isArray(subRes?.list?.sessions)) {
          applySessionsSnapshot(subRes.list.sessions);
          return;
        }
        const res = await openclawWs.call<{ sessions?: OpenClawSessionRow[] }>('sessions.list', {
          limit: 100,
        });
        applySessionsSnapshot(Array.isArray(res?.sessions) ? res.sessions : []);
      } catch {}
    },

    loadOlderMessages: async () => {
      const curState = get();
      const { mode, activeSessionKey, hasMoreHistory, historyNextOffset, loadingMoreHistory } =
        curState.chat;
      if (
        mode !== 'direct' ||
        !activeSessionKey ||
        !hasMoreHistory ||
        historyNextOffset === null ||
        loadingMoreHistory
      ) {
        return;
      }
      set((s) => ({ chat: { ...s.chat, loadingMoreHistory: true } }));
      try {
        const res = await openclawWs.call<OpenClawHistoryResponse>('chat.history', {
          sessionKey: activeSessionKey,
          limit: 100,
          offset: historyNextOffset,
        });
        const latestState = get();
        if (
          latestState.chat.mode !== 'direct' ||
          latestState.chat.activeSessionKey !== activeSessionKey
        ) {
          return;
        }
        const agentId = latestState.agents.activeAgentId || 'main';
        const raw = Array.isArray(res?.messages) ? res.messages : [];
        const older = projectHistoryMessages(
          activeSessionKey,
          raw,
          undefined,
          resolveDefaultAiName(latestState, agentId),
        );
        set((s) => {
          const existingIds = new Set(s.chat.messages.map((m) => m.openclawId || m.id));
          const dedupedOlder = older.filter((m) => !existingIds.has(m.openclawId || m.id));
          return {
            chat: {
              ...s.chat,
              messages: resolveReplyTargets(
                [...dedupedOlder, ...s.chat.messages],
                resolveDefaultAiName(s, agentId),
              ),
              hasMoreHistory: Boolean(res?.hasMore),
              historyNextOffset: typeof res?.nextOffset === 'number' ? res.nextOffset : null,
              loadingMoreHistory: false,
            },
          };
        });
      } catch {
        set((s) => ({ chat: { ...s.chat, loadingMoreHistory: false } }));
      }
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
        ...(replyTo?.id ? { replyToId: replyTo.id } : {}),
        ...(replyTo ? { replyTo } : {}),
      };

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
        const groupOutbound = replyTo ? `[Membalas ${replyTo.author}: "${replyTo.text}"]\n${trimmed}` : trimmed;
        await executeGroupTurn(
          groupId,
          () => postGroupMessage(groupId, groupOutbound, speaker),
          'Gagal mengirim pesan grup',
        );
        return;
      }

      const agentId = state.agents.activeAgentId || 'main';
      const sessionKey = state.chat.activeSessionKey || resolveDefaultSessionKey(agentId, state);
      try {
        await openclawWs.connect();
        if (subscribedSessionKey !== sessionKey) {
          subscribedSessionKey = sessionKey;
          await openclawWs.call('sessions.messages.subscribe', { key: sessionKey, agentId }).catch(() => {});
        }
        const sendRes = await openclawWs.call<{ runId?: string }>('chat.send', {
          sessionKey,
          agentId,
          message: trimmed,
          idempotencyKey: makeUuid(),
          ...(replyTo?.id ? { replyToId: replyTo.id } : {}),
        });
        set((s) => ({
          chat: {
            ...s.chat,
            activeRunId: sendRes?.runId || null,
          },
        }));
        get().chat.loadSessions().catch(() => {});
      } catch (err: unknown) {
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
