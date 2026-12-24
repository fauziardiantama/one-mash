import { StateCreator } from 'zustand';
import {
  cancelAuthWizard,
  getAuthWizardStatus,
  getModelsAuthStatus,
  getOpenClawConfig,
  listOpenClawModels,
  logoutProviderAuth,
  nextAuthWizardStep,
  patchOpenClawConfig,
  probeProviderModel,
  refreshProviderAuth,
  setProviderApiKey,
  startProviderAuthLogin,
  type OpenClawEndpointProviderConfig,
} from '../../api';
import type { AppStore, OpenClawProvidersSlice } from '../types';
import {
  buildUnifiedProviders,
  createWizardSessionId,
  IDLE_OPENCLAW_WIZARD,
  isWizardConnectionOrMissingError,
  resolveProviderIdFromAuthChoice,
  snapshotProviderAuthState,
} from './openclawProviderHelpers';

export const createOpenClawProvidersSlice: StateCreator<
  AppStore,
  [],
  [],
  OpenClawProvidersSlice
> = (set, get) => {
  let loginBaselineProviderId: string | null = null;
  let loginBaselineSnapshot = '';

  const reconcileWithGatewayAuth = async (sessionId: string, fallbackError: string) => {
    await get().openclawProviders.loadAll(true);
    const current = get().openclawProviders;
    if (current.wizard.sessionId !== sessionId || !current.wizard.active) return;
    const providerId = loginBaselineProviderId;
    const afterSnapshot = providerId
      ? snapshotProviderAuthState(current.configuredProviders, providerId)
      : '';
    const connectedNow = Boolean(afterSnapshot) && afterSnapshot !== loginBaselineSnapshot;
    set((s) => ({
      openclawProviders: {
        ...s.openclawProviders,
        wizard: {
          ...s.openclawProviders.wizard,
          busy: false,
          done: true,
          status: connectedNow ? 'done' : 'error',
          error: connectedNow ? null : fallbackError,
        },
      },
    }));
  };

  const runWizardStepLoop = async (
    sessionId: string,
    initialAnswer?: { stepId: string; value?: unknown },
    preloadedFirst?: Awaited<ReturnType<typeof nextAuthWizardStep>>,
  ) => {
    let answer = initialAnswer;
    let firstRes = preloadedFirst;
    let hops = 0;

    while (hops < 8) {
      const wiz = get().openclawProviders.wizard;
      if (!wiz.active || wiz.sessionId !== sessionId) return;

      const res = firstRes ?? (await nextAuthWizardStep(sessionId, answer));
      firstRes = undefined;

      const latest = get().openclawProviders.wizard;
      if (!latest.active || latest.sessionId !== sessionId) return;

      const nextNotes = [...latest.notes];
      if (res.step?.type === 'note' && res.step.message?.trim()) {
        const msg = res.step.message.trim();
        if (!nextNotes.includes(msg)) nextNotes.push(msg);
      }
      const nextUrl = res.step?.externalUrl || latest.lastExternalUrl;

      const shouldAutoAdvanceNote =
        !res.done &&
        res.step?.type === 'note' &&
        !res.step.deviceCode?.code &&
        (latest.authKind === 'oauth' || latest.authKind === 'device-code');

      if (shouldAutoAdvanceNote && res.step) {
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: {
              ...s.openclawProviders.wizard,
              notes: nextNotes,
              lastExternalUrl: nextUrl,
              stepValidationError: null,
            },
          },
        }));
        answer = { stepId: res.step.id };
        hops += 1;
        continue;
      }

      set((s) => ({
        openclawProviders: {
          ...s.openclawProviders,
          wizard: {
            ...s.openclawProviders.wizard,
            step: res.step ?? null,
            notes: nextNotes,
            lastExternalUrl: nextUrl,
            stepValidationError: !res.done ? (res.error ?? res.step?.error ?? null) : null,
            done: Boolean(res.done),
            status: res.status ?? null,
            error: res.done ? (res.error ?? null) : null,
            busy: false,
          },
        },
      }));

      if (res.done && res.status !== 'error' && res.status !== 'cancelled') {
        await get().openclawProviders.loadAll(true);
      }
      return;
    }
  };

  return {
    openclawProviders: {
      configHash: null,
      configuredProviders: [],
      endpointProviders: {},
      defaultPrimaryModel: '',
      defaultFallbacks: [],
      dreamingEnabled: true,
      dreamingModel: '',
      heartbeatAgentId: 'main',
      heartbeatModel: '',
      heartbeatEvery: '',
      systemAgentId: 'main',
      catalogModels: [],
      providerCapabilities: [],
      loading: false,
      saving: false,
      error: null,
      scopeAgentId: 'main',
      wizard: { ...IDLE_OPENCLAW_WIZARD },

      setScopeAgentId: (agentId: string) => {
        const nextId = (agentId || 'main').trim() || 'main';
        if (nextId === get().openclawProviders.scopeAgentId) return;
        set((s) => ({ openclawProviders: { ...s.openclawProviders, scopeAgentId: nextId } }));
        get().openclawProviders.loadAll(true).catch(() => {});
      },

      loadAll: async (forceRefresh = false) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, loading: true, error: null } }));
        const agentId = get().openclawProviders.scopeAgentId || 'main';
        try {
          const [cfgRes, modelsRes, authRes] = await Promise.all([
            getOpenClawConfig(),
            listOpenClawModels(agentId).catch(() => ({ models: [] })),
            getModelsAuthStatus(agentId, forceRefresh).catch(() => ({
              providers: [],
              providerCapabilities: [],
            })),
          ]);
          const cfg = cfgRes?.config ?? {};
          const endpointProviders = cfg.models?.providers ?? {};
          const defaultPrimaryModel = cfg.agents?.defaults?.model?.primary ?? '';
          const defaultFallbacks = Array.isArray(cfg.agents?.defaults?.model?.fallbacks)
            ? cfg.agents.defaults.model.fallbacks
            : [];
          const dreamingCfg = cfg.plugins?.entries?.['memory-core']?.config?.dreaming;
          const dreamingEnabled = dreamingCfg?.enabled !== false;
          const dreamingModel = typeof dreamingCfg?.model === 'string' ? dreamingCfg.model.trim() : '';
          const heartbeatCfg = cfg.agents?.defaults?.heartbeat;
          const heartbeatAgentId = typeof heartbeatCfg?.agentId === 'string' ? heartbeatCfg.agentId : 'main';
          const heartbeatModel = typeof heartbeatCfg?.model === 'string' ? heartbeatCfg.model.trim() : '';
          const heartbeatEvery = typeof heartbeatCfg?.every === 'string' ? heartbeatCfg.every.trim() : '';
          const systemAgentId =
            typeof cfg.agents?.defaults?.systemAgent?.agentId === 'string'
              ? cfg.agents.defaults.systemAgent.agentId
              : 'main';
          const catalogModels = Array.isArray(modelsRes?.models) ? modelsRes.models : [];
          const authProviders = Array.isArray(authRes?.providers) ? authRes.providers : [];
          const providerCapabilities = Array.isArray(authRes?.providerCapabilities)
            ? authRes.providerCapabilities
            : [];

          const configuredProviders = buildUnifiedProviders({
            authProviders,
            endpointProviders,
            catalogModels,
            capabilities: providerCapabilities,
          });

          set((s) => ({
            openclawProviders: {
              ...s.openclawProviders,
              configHash: cfgRes?.hash ?? null,
              configuredProviders,
              endpointProviders,
              defaultPrimaryModel,
              defaultFallbacks,
              dreamingEnabled,
              dreamingModel,
              heartbeatAgentId,
              heartbeatModel,
              heartbeatEvery,
              systemAgentId,
              catalogModels,
              providerCapabilities,
              loading: false,
            },
          }));
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Gagal memuat konfigurasi OpenClaw';
          set((s) => ({
            openclawProviders: { ...s.openclawProviders, loading: false, error: msg },
          }));
        }
      },

      upsertEndpointProvider: async (
        providerId: string,
        config: OpenClawEndpointProviderConfig,
      ) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          await patchOpenClawConfig(
            {
              models: {
                mode: cfgRes?.config?.models?.mode ?? 'merge',
                providers: { [providerId]: config },
              },
            },
            cfgRes?.hash,
            [`models.providers.${providerId}`],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      deleteEndpointProvider: async (providerId: string) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          const nextProviders = { ...(cfgRes?.config?.models?.providers ?? {}) };
          delete nextProviders[providerId];
          await patchOpenClawConfig(
            { models: { providers: nextProviders } },
            cfgRes?.hash,
            ['models.providers'],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      setDefaultModel: async (primary: string, fallbacks: string[]) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          await patchOpenClawConfig(
            { agents: { defaults: { model: { primary, fallbacks } } } },
            cfgRes?.hash,
            ['agents.defaults.model.fallbacks'],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      setDreamingConfig: async (enabled: boolean, model: string) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          const prevEntry = cfgRes?.config?.plugins?.entries?.['memory-core'] ?? {};
          const prevConfig = prevEntry.config ?? {};
          const prevDreaming = prevConfig.dreaming ?? {};
          const nextDreaming: Record<string, unknown> = {
            ...prevDreaming,
            enabled,
          };
          const trimmedModel = model.trim();
          if (trimmedModel) {
            nextDreaming.model = trimmedModel;
          } else {
            delete nextDreaming.model;
          }
          await patchOpenClawConfig(
            {
              plugins: {
                entries: {
                  'memory-core': {
                    ...prevEntry,
                    enabled: prevEntry.enabled !== false,
                    config: {
                      ...prevConfig,
                      dreaming: nextDreaming,
                    },
                  },
                },
              },
            },
            cfgRes?.hash,
            ['plugins.entries.memory-core.config.dreaming'],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      setHeartbeatConfig: async (patch: { agentId?: string; model?: string; every?: string }) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          const prevHb = cfgRes?.config?.agents?.defaults?.heartbeat ?? {};
          const nextHb: Record<string, unknown> = { ...prevHb };
          if (patch.agentId !== undefined) nextHb.agentId = patch.agentId.trim() || 'main';
          if (patch.model !== undefined) {
            const m = patch.model.trim();
            if (m) nextHb.model = m;
            else delete nextHb.model;
          }
          if (patch.every !== undefined) {
            const ev = patch.every.trim();
            if (ev) nextHb.every = ev;
            else delete nextHb.every;
          }
          await patchOpenClawConfig(
            { agents: { defaults: { heartbeat: nextHb } } },
            cfgRes?.hash,
            ['agents.defaults.heartbeat'],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      setSystemAgentId: async (agentId: string) => {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: true, error: null } }));
        try {
          const cfgRes = await getOpenClawConfig();
          await patchOpenClawConfig(
            { agents: { defaults: { systemAgent: { agentId: agentId.trim() || 'main' } } } },
            cfgRes?.hash,
            ['agents.defaults.systemAgent'],
          );
          await get().openclawProviders.loadAll(true);
        } finally {
          set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
        }
      },

      setApiKey: async (provider: string, apiKey: string) => {
        const agentId = get().openclawProviders.scopeAgentId || 'main';
        await setProviderApiKey(provider, apiKey, agentId);
        await get().openclawProviders.loadAll(true);
      },

      refreshAuth: async () => {
        const agentId = get().openclawProviders.scopeAgentId || 'main';
        await refreshProviderAuth(agentId, 'update');
        await get().openclawProviders.loadAll(true);
      },

      logoutAuth: async (
        provider: string,
        options: { profileIds?: string[]; credentialType?: 'api_key' } = {},
      ) => {
        const agentId = get().openclawProviders.scopeAgentId || 'main';
        await logoutProviderAuth(provider, { ...options, agentId });
        await get().openclawProviders.loadAll(true);
      },

      probeProvider: (provider: string) =>
        probeProviderModel(provider, get().openclawProviders.scopeAgentId || 'main'),

      startAuthLogin: async (authChoice: string, title?: string, authKind?: string) => {
        const sessionId = createWizardSessionId();
        const agentId = get().openclawProviders.scopeAgentId || 'main';
        const { configuredProviders, providerCapabilities } = get().openclawProviders;
        loginBaselineProviderId = resolveProviderIdFromAuthChoice(authChoice, providerCapabilities);
        loginBaselineSnapshot = snapshotProviderAuthState(configuredProviders, loginBaselineProviderId);

        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: {
              ...IDLE_OPENCLAW_WIZARD,
              active: true,
              sessionId,
              authChoice,
              authKind: authKind ?? null,
              title: title || authChoice,
              busy: true,
            },
          },
        }));
        try {
          const startRes = await startProviderAuthLogin(sessionId, authChoice, agentId);
          await runWizardStepLoop(
            sessionId,
            undefined,
            startRes?.step || startRes?.done ? startRes : undefined,
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Gagal memulai login provider';
          if (isWizardConnectionOrMissingError(msg)) {
            await reconcileWithGatewayAuth(
              sessionId,
              'Sesi login terputus sebelum selesai. Ketuk Coba Lagi.',
            );
            return;
          }
          set((s) => ({
            openclawProviders: {
              ...s.openclawProviders,
              wizard: {
                ...s.openclawProviders.wizard,
                busy: false,
                done: true,
                status: 'error',
                error: msg,
              },
            },
          }));
        }
      },

      advanceWizard: async (answer?: { stepId: string; value?: unknown }) => {
        const wiz = get().openclawProviders.wizard;
        if (!wiz.sessionId || wiz.done) return;
        const sessionId = wiz.sessionId;
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: { ...s.openclawProviders.wizard, busy: true, error: null, stepValidationError: null },
          },
        }));
        try {
          await runWizardStepLoop(sessionId, answer);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Wizard step gagal';
          if (isWizardConnectionOrMissingError(msg)) {
            await reconcileWithGatewayAuth(
              sessionId,
              'Sesi login di Gateway terputus (koneksi sempat terputus saat berpindah aplikasi atau waktu habis). Ketuk Coba Lagi.',
            );
            return;
          }
          set((s) => ({
            openclawProviders: {
              ...s.openclawProviders,
              wizard: {
                ...s.openclawProviders.wizard,
                busy: false,
                done: true,
                status: 'error',
                error: msg,
              },
            },
          }));
        }
      },

      reconcileWizardAfterForeground: async () => {
        const wiz = get().openclawProviders.wizard;
        if (!wiz.active || !wiz.sessionId || wiz.done) return;
        const statusRes = await getAuthWizardStatus(wiz.sessionId);
        if (!statusRes.status) {
          await reconcileWithGatewayAuth(
            wiz.sessionId,
            'Sesi login terputus saat aplikasi di latar belakang. Ketuk Coba Lagi.',
          );
        }
      },

      cancelWizard: async () => {
        const sid = get().openclawProviders.wizard.sessionId;
        const wasDone = get().openclawProviders.wizard.done;
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: { ...IDLE_OPENCLAW_WIZARD },
          },
        }));
        if (sid && !wasDone) {
          await cancelAuthWizard(sid);
        }
      },
    },
  };
};
