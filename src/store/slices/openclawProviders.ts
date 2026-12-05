import { StateCreator } from 'zustand';
import {
  deleteOpenClawSecret,
  getModelsAuthStatus,
  getOpenClawConfig,
  installOpenClawPlugin,
  listOpenClawModels,
  listOpenClawPlugins,
  listOpenClawSecrets,
  logoutProviderAuth,
  patchOpenClawConfig,
  probeProviderModel,
  refreshProviderAuth,
  reloadOpenClawPlugins,
  requestOpenClawGatewayRestart,
  setOpenClawSecret,
  setPluginEnabled,
  setProviderApiKey,
  uninstallOpenClawPlugin,
  type OpenClawCustomProviderConfig,
} from '../../api';
import type { AppStore, OpenClawProvidersSlice } from '../types';

export const createOpenClawProvidersSlice: StateCreator<
  AppStore,
  [],
  [],
  OpenClawProvidersSlice
> = (set, get) => ({
  openclawProviders: {
    configHash: null,
    customProviders: {},
    pluginEntries: {},
    defaultPrimaryModel: '',
    defaultFallbacks: [],
    catalogModels: [],
    authProviders: [],
    providerCapabilities: [],
    plugins: [],
    secrets: [],
    loading: false,
    saving: false,
    error: null,

    loadAll: async () => {
      set((s) => ({ openclawProviders: { ...s.openclawProviders, loading: true, error: null } }));
      try {
        const [cfgRes, modelsRes, authRes, pluginsRes, secretsRes] = await Promise.all([
          getOpenClawConfig(),
          listOpenClawModels().catch(() => ({ models: [] })),
          getModelsAuthStatus().catch(() => ({ providers: [], providerCapabilities: [] })),
          listOpenClawPlugins().catch(() => ({ plugins: [] })),
          listOpenClawSecrets().catch(() => ({ entries: [] })),
        ]);
        const cfg = cfgRes?.config ?? {};
        const customProviders = cfg.models?.providers ?? {};
        const pluginEntries = cfg.plugins?.entries ?? {};
        const defaultPrimaryModel = cfg.agents?.defaults?.model?.primary ?? '';
        const defaultFallbacks = Array.isArray(cfg.agents?.defaults?.model?.fallbacks)
          ? cfg.agents.defaults.model.fallbacks
          : [];

        set((s) => ({
          openclawProviders: {
            ...s.openclawProviders,
            configHash: cfgRes?.hash ?? null,
            customProviders,
            pluginEntries,
            defaultPrimaryModel,
            defaultFallbacks,
            catalogModels: Array.isArray(modelsRes?.models) ? modelsRes.models : [],
            authProviders: Array.isArray(authRes?.providers) ? authRes.providers : [],
            providerCapabilities: Array.isArray(authRes?.providerCapabilities)
              ? authRes.providerCapabilities
              : [],
            plugins: Array.isArray(pluginsRes?.plugins) ? pluginsRes.plugins : [],
            secrets: Array.isArray(secretsRes?.entries) ? secretsRes.entries : [],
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

    upsertCustomProvider: async (providerId: string, config: OpenClawCustomProviderConfig) => {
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

    deleteCustomProvider: async (providerId: string) => {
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
      await setProviderApiKey(provider, apiKey);
      await get().openclawProviders.loadAll();
    },

    refreshAuth: async (provider: string) => {
      await refreshProviderAuth(provider);
      await get().openclawProviders.loadAll();
    },

    logoutAuth: async (provider: string, profileId?: string) => {
      await logoutProviderAuth(provider, profileId);
      await get().openclawProviders.loadAll();
    },

    probeProvider: (provider: string) => probeProviderModel(provider),

    togglePlugin: async (pluginId: string, enabled: boolean) => {
      await setPluginEnabled(pluginId, enabled);
      await get().openclawProviders.loadAll();
    },

    installPlugin: async (spec: string) => {
      await installOpenClawPlugin(spec);
      await get().openclawProviders.loadAll();
    },

    uninstallPlugin: async (pluginId: string) => {
      await uninstallOpenClawPlugin(pluginId);
      await get().openclawProviders.loadAll();
    },

    updatePluginConfig: async (
      pluginId: string,
      patch: { enabled?: boolean; config?: Record<string, unknown> },
    ) => {
      const cfgRes = await getOpenClawConfig();
      await patchOpenClawConfig(
        { plugins: { entries: { [pluginId]: patch } } },
        cfgRes?.hash,
        patch.config ? [`plugins.entries.${pluginId}.config`] : undefined,
      );
      await get().openclawProviders.loadAll();
    },

    reloadPlugins: async () => {
      await reloadOpenClawPlugins();
      await get().openclawProviders.loadAll();
    },

    restartGateway: () => requestOpenClawGatewayRestart(),

    setSecret: async (name: string, value: string, kind?: 'secret' | 'env') => {
      await setOpenClawSecret(name, value, kind);
      await get().openclawProviders.loadAll();
    },

    deleteSecret: async (name: string) => {
      await deleteOpenClawSecret(name);
      await get().openclawProviders.loadAll();
    },
  },
});
