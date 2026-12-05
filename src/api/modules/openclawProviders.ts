import { openclawWs } from '../openclawWs';

export interface OpenClawModelSpec {
  id: string;
  name?: string;
  reasoning?: boolean;
  input?: string[];
  contextWindow?: number;
  maxTokens?: number;
}

export interface OpenClawCustomProviderConfig {
  api?: string;
  baseUrl?: string;
  apiKey?: string;
  models?: OpenClawModelSpec[];
  [key: string]: unknown;
}

export interface OpenClawConfigSnapshot {
  hash?: string;
  path?: string;
  config: {
    models?: {
      mode?: string;
      providers?: Record<string, OpenClawCustomProviderConfig>;
    };
    agents?: {
      defaults?: {
        model?: {
          primary?: string;
          fallbacks?: string[];
        };
      };
    };
    plugins?: {
      enabled?: boolean;
      load?: { paths?: string[] };
      entries?: Record<
        string,
        {
          enabled?: boolean;
          config?: Record<string, unknown>;
          hooks?: Record<string, unknown>;
          [key: string]: unknown;
        }
      >;
    };
    [key: string]: unknown;
  };
}

export interface OpenClawCatalogModel {
  id: string;
  name?: string;
  provider?: string;
  reasoning?: boolean;
  contextWindow?: number;
}

export interface OpenClawAuthProviderStatus {
  provider: string;
  authProvider?: string;
  displayName?: string;
  status?: string;
  profiles?: Array<{ id?: string; label?: string; expiresAt?: number }>;
  apiKey?: { source?: string; masked?: string };
}

export interface OpenClawProviderCapability {
  provider: string;
  apiKeySupported?: boolean;
  quickApiKeySetup?: boolean;
  oauthSupported?: boolean;
}

export interface OpenClawAuthStatusPayload {
  providers?: OpenClawAuthProviderStatus[];
  providerCapabilities?: OpenClawProviderCapability[];
}

export interface OpenClawPluginRecord {
  id: string;
  name?: string;
  packageName?: string;
  description?: string;
  version?: string;
  origin?: string;
  installed?: boolean;
  enabled?: boolean;
  state?: string;
  runtime?: { state?: string; error?: string };
}

export interface OpenClawSecretEntry {
  name: string;
  kind?: string;
  valueSource?: string;
  updatedAt?: number;
  allowedHosts?: string[];
}

export function getOpenClawConfig(): Promise<OpenClawConfigSnapshot> {
  return openclawWs.call<OpenClawConfigSnapshot>('config.get', {});
}

export function patchOpenClawConfig(
  patch: Record<string, unknown>,
  baseHash?: string,
  replacePaths?: string[],
): Promise<{ ok?: boolean; hash?: string; changedPaths?: string[] }> {
  return openclawWs.call('config.patch', {
    raw: JSON.stringify(patch),
    ...(baseHash ? { baseHash } : {}),
    ...(replacePaths && replacePaths.length > 0 ? { replacePaths } : {}),
  });
}

export function applyOpenClawConfig(
  config: Record<string, unknown>,
  baseHash?: string,
): Promise<{ ok?: boolean; hash?: string }> {
  return openclawWs.call('config.apply', {
    raw: JSON.stringify(config),
    ...(baseHash ? { baseHash } : {}),
  });
}

export function listOpenClawModels(): Promise<{ models?: OpenClawCatalogModel[] }> {
  return openclawWs.call('models.list', {});
}

export function getModelsAuthStatus(): Promise<OpenClawAuthStatusPayload> {
  return openclawWs.call('models.authStatus', {});
}

export function setProviderApiKey(provider: string, apiKey: string): Promise<unknown> {
  return openclawWs.call('models.authSetApiKey', { provider, apiKey });
}

export function refreshProviderAuth(provider: string): Promise<unknown> {
  return openclawWs.call('models.authRefresh', { provider });
}

export function logoutProviderAuth(provider: string, profileId?: string): Promise<unknown> {
  return openclawWs.call('models.authLogout', {
    provider,
    ...(profileId ? { profileId } : {}),
  });
}

export function probeProviderModel(
  provider: string,
  timeoutMs = 15_000,
): Promise<{ ok?: boolean; error?: string; latencyMs?: number; [key: string]: unknown }> {
  return openclawWs.call('models.probe', { provider, timeoutMs }, 25_000);
}

export function listOpenClawPlugins(): Promise<{ plugins?: OpenClawPluginRecord[] }> {
  return openclawWs.call('plugins.list', {});
}

export function inspectOpenClawPlugin(pluginId: string): Promise<Record<string, unknown>> {
  return openclawWs.call('plugins.inspect', { pluginId });
}

export function setPluginEnabled(pluginId: string, enabled: boolean): Promise<unknown> {
  return openclawWs.call('plugins.setEnabled', {
    pluginId,
    enabled,
    ...(enabled ? { allowlistPolicy: 'preserve' } : {}),
  });
}

export function installOpenClawPlugin(spec: string): Promise<unknown> {
  return openclawWs.call('plugins.install', { spec }, 60_000);
}

export function uninstallOpenClawPlugin(pluginId: string): Promise<unknown> {
  return openclawWs.call('plugins.uninstall', { pluginId }, 30_000);
}

export function reloadOpenClawPlugins(): Promise<unknown> {
  return openclawWs.call('plugins.reload', {});
}

export function listOpenClawSecrets(): Promise<{ entries?: OpenClawSecretEntry[] }> {
  return openclawWs.call('secrets.store.list', {});
}

export function setOpenClawSecret(
  name: string,
  value: string,
  kind: 'secret' | 'env' = 'secret',
): Promise<unknown> {
  return openclawWs.call('secrets.store.set', { name, value, kind });
}

export function deleteOpenClawSecret(name: string): Promise<unknown> {
  return openclawWs.call('secrets.store.delete', { name });
}

export function requestOpenClawGatewayRestart(): Promise<unknown> {
  return openclawWs.call('gateway.restart.request', {});
}
