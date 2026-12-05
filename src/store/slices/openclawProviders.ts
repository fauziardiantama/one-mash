import { StateCreator } from 'zustand';
import {
  cancelAuthWizard,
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
  type OpenClawAuthProviderStatus,
  type OpenClawCatalogModel,
  type OpenClawEndpointProviderConfig,
  type OpenClawProviderCapability,
  type OpenClawWizardStep,
  type UnifiedOpenClawProvider,
} from '../../api';
import type { AppStore, OpenClawProvidersSlice } from '../types';

function createWizardSessionId(): string {
  return `wiz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildUnifiedProviders(params: {
  authProviders: OpenClawAuthProviderStatus[];
  endpointProviders: Record<string, OpenClawEndpointProviderConfig>;
  catalogModels: OpenClawCatalogModel[];
  capabilities: OpenClawProviderCapability[];
}): UnifiedOpenClawProvider[] {
  const capMap = new Map(params.capabilities.map((c) => [c.provider.toLowerCase(), c]));
  const map = new Map<string, UnifiedOpenClawProvider>();

  const ensure = (rawId: string, displayName?: string): UnifiedOpenClawProvider => {
    const id = rawId.trim().toLowerCase();
    let entry = map.get(id);
    if (!entry) {
      entry = {
        id,
        displayName: displayName?.trim() || rawId.trim(),
        capability: capMap.get(id),
        modelCount: 0,
        availableModelCount: 0,
      };
      map.set(id, entry);
    } else if (displayName?.trim() && entry.displayName === entry.id) {
      entry.displayName = displayName.trim();
    }
    return entry;
  };

  for (const [key, cfg] of Object.entries(params.endpointProviders)) {
    const item = ensure(key);
    item.endpointConfig = cfg;
  }

  for (const ap of params.authProviders) {
    const item = ensure(ap.provider, ap.displayName);
    item.authStatus = ap;
  }

  for (const model of params.catalogModels) {
    const providerId =
      model.provider?.trim() ||
      (model.id.includes('/') ? model.id.split('/')[0] : '');
    if (!providerId) continue;
    const item = map.get(providerId.toLowerCase());
    if (!item) continue;
    item.modelCount += 1;
    if (model.available !== false) {
      item.availableModelCount += 1;
    }
  }

  return [...map.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

const IDLE_WIZARD = {
  active: false,
  sessionId: null as string | null,
  authChoice: null as string | null,
  title: null as string | null,
  step: null as OpenClawWizardStep | null,
  done: false,
  status: null as string | null,
  error: null as string | null,
  busy: false,
};

export const createOpenClawProvidersSlice: StateCreator<
  AppStore,
  [],
  [],
  OpenClawProvidersSlice
> = (set, get) => ({
  openclawProviders: {
    configHash: null,
    configuredProviders: [],
    endpointProviders: {},
    defaultPrimaryModel: '',
    defaultFallbacks: [],
    catalogModels: [],
    providerCapabilities: [],
    loading: false,
    saving: false,
    error: null,
    wizard: { ...IDLE_WIZARD },

    loadAll: async () => {
      set((s) => ({ openclawProviders: { ...s.openclawProviders, loading: true, error: null } }));
      try {
        const [cfgRes, modelsRes, authRes] = await Promise.all([
          getOpenClawConfig(),
          listOpenClawModels().catch(() => ({ models: [] })),
          getModelsAuthStatus().catch(() => ({ providers: [], providerCapabilities: [] })),
        ]);
        const cfg = cfgRes?.config ?? {};
        const endpointProviders = cfg.models?.providers ?? {};
        const defaultPrimaryModel = cfg.agents?.defaults?.model?.primary ?? '';
        const defaultFallbacks = Array.isArray(cfg.agents?.defaults?.model?.fallbacks)
          ? cfg.agents.defaults.model.fallbacks
          : [];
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
        await get().openclawProviders.loadAll();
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
        await get().openclawProviders.loadAll();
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
        await get().openclawProviders.loadAll();
      } finally {
        set((s) => ({ openclawProviders: { ...s.openclawProviders, saving: false } }));
      }
    },

    setApiKey: async (provider: string, apiKey: string) => {
      const agentId = get().agents.activeAgentId || 'main';
      await setProviderApiKey(provider, apiKey, agentId);
      await get().openclawProviders.loadAll();
    },

    refreshAuth: async (provider: string) => {
      const agentId = get().agents.activeAgentId || 'main';
      await refreshProviderAuth(provider, agentId);
      await get().openclawProviders.loadAll();
    },

    logoutAuth: async (provider: string, profileId?: string) => {
      const agentId = get().agents.activeAgentId || 'main';
      await logoutProviderAuth(provider, profileId, agentId);
      await get().openclawProviders.loadAll();
    },

    probeProvider: (provider: string) =>
      probeProviderModel(provider, get().agents.activeAgentId || 'main'),

    startAuthLogin: async (authChoice: string, title?: string) => {
      const sessionId = createWizardSessionId();
      const agentId = get().agents.activeAgentId || 'main';
      set((s) => ({
        openclawProviders: {
          ...s.openclawProviders,
          wizard: {
            ...IDLE_WIZARD,
            active: true,
            sessionId,
            authChoice,
            title: title || authChoice,
            busy: true,
          },
        },
      }));
      try {
        const startRes = await startProviderAuthLogin(sessionId, authChoice, agentId);
        const first =
          startRes?.step || startRes?.done ? startRes : await nextAuthWizardStep(sessionId);
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: {
              ...s.openclawProviders.wizard,
              step: first.step ?? null,
              done: Boolean(first.done),
              status: first.status ?? null,
              error: first.error ?? null,
              busy: false,
            },
          },
        }));
        if (first.done && first.status !== 'error' && first.status !== 'cancelled') {
          await get().openclawProviders.loadAll();
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memulai login provider';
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
      set((s) => ({
        openclawProviders: {
          ...s.openclawProviders,
          wizard: { ...s.openclawProviders.wizard, busy: true, error: null },
        },
      }));
      try {
        const res = await nextAuthWizardStep(wiz.sessionId, answer);
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: {
              ...s.openclawProviders.wizard,
              step: res.step ?? null,
              done: Boolean(res.done),
              status: res.status ?? null,
              error: res.error ?? null,
              busy: false,
            },
          },
        }));
        if (res.done && res.status !== 'error' && res.status !== 'cancelled') {
          await get().openclawProviders.loadAll();
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Wizard step gagal';
        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            wizard: { ...s.openclawProviders.wizard, busy: false, error: msg },
          },
        }));
      }
    },

    cancelWizard: async () => {
      const sid = get().openclawProviders.wizard.sessionId;
      const wasDone = get().openclawProviders.wizard.done;
      set((s) => ({
        openclawProviders: {
          ...s.openclawProviders,
          wizard: { ...IDLE_WIZARD },
        },
      }));
      if (sid && !wasDone) {
        await cancelAuthWizard(sid);
      }
    },
  },
});
