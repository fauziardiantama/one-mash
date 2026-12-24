import { openclawWs } from '../openclawWs';

export interface OpenClawModelSpec {
  id: string;
  name?: string;
  reasoning?: boolean;
  input?: string[];
  contextWindow?: number;
  maxTokens?: number;
}

export interface OpenClawEndpointProviderConfig {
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
      providers?: Record<string, OpenClawEndpointProviderConfig>;
    };
    agents?: {
      defaults?: {
        model?: {
          primary?: string;
          fallbacks?: string[];
        };
        heartbeat?: {
          agentId?: string;
          model?: string;
          every?: string;
          [key: string]: unknown;
        };
        systemAgent?: {
          agentId?: string;
        };
      };
    };
    plugins?: {
      entries?: Record<
        string,
        {
          enabled?: boolean;
          config?: {
            dreaming?: {
              enabled?: boolean;
              model?: string;
              [key: string]: unknown;
            };
            [key: string]: unknown;
          };
          [key: string]: unknown;
        }
      >;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

export interface OpenClawCatalogModel {
  id: string;
  name?: string;
  provider?: string;
  available?: boolean;
  reasoning?: boolean;
  contextWindow?: number;
  tags?: string[];
}

export interface OpenClawAuthProviderStatus {
  provider: string;
  authProvider?: string;
  displayName?: string;
  status?: string;
  profiles?: Array<{
    id?: string;
    profileId?: string;
    label?: string;
    type?: string;
    status?: string;
    source?: string;
    expiresAt?: number;
    logoutSupported?: boolean;
  }>;
  apiKey?: { source?: string; masked?: string };
}

export interface OpenClawLoginOption {
  id: string;
  brandId?: string;
  label: string;
  hint?: string;
  groupLabel?: string;
  docsUrl?: string;
  kind?: 'device-code' | 'oauth' | string;
  featured?: boolean;
}

export interface OpenClawProviderCapability {
  provider: string;
  apiKeySupported?: boolean;
  quickApiKeySetup?: boolean;
  loginOptions?: OpenClawLoginOption[];
}

export interface OpenClawAuthStatusPayload {
  providers?: OpenClawAuthProviderStatus[];
  providerCapabilities?: OpenClawProviderCapability[];
}

export interface UnifiedOpenClawProvider {
  id: string;
  displayName: string;
  authStatus?: OpenClawAuthProviderStatus;
  endpointConfig?: OpenClawEndpointProviderConfig;
  capability?: OpenClawProviderCapability;
  modelCount: number;
  availableModelCount: number;
}

export interface OpenClawWizardOption {
  value: unknown;
  label: string;
  hint?: string;
}

export interface OpenClawWizardStep {
  id: string;
  type: 'note' | 'select' | 'text' | 'confirm' | 'multiselect' | 'progress' | 'action';
  title?: string;
  message?: string;
  options?: OpenClawWizardOption[];
  initialValue?: unknown;
  placeholder?: string;
  sensitive?: boolean;
  executor?: 'gateway' | 'client';
  externalUrl?: string;
  deviceCode?: { code: string; verificationUri?: string; [key: string]: unknown };
  error?: string;
}

export interface OpenClawWizardNextResult {
  sessionId?: string;
  done?: boolean;
  status?: 'running' | 'done' | 'cancelled' | 'error' | string;
  error?: string;
  step?: OpenClawWizardStep;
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

export function listOpenClawModels(agentId?: string): Promise<{ models?: OpenClawCatalogModel[] }> {
  return openclawWs.call('models.list', agentId ? { agentId } : {});
}

export function getModelsAuthStatus(
  agentId?: string,
  refresh = false,
): Promise<OpenClawAuthStatusPayload> {
  return openclawWs.call('models.authStatus', {
    ...(agentId ? { agentId } : {}),
    ...(refresh ? { refresh: true } : {}),
  });
}

export function setProviderApiKey(
  provider: string,
  apiKey: string,
  agentId = 'main',
): Promise<unknown> {
  return openclawWs.call('models.authSetApiKey', { provider, apiKey, agentId });
}

export function refreshProviderAuth(
  agentId = 'main',
  operation: 'login' | 'logout' | 'update' = 'update',
): Promise<unknown> {
  return openclawWs.call('models.authRefresh', { operation, agentId });
}

export function logoutProviderAuth(
  provider: string,
  options: { profileIds?: string[]; credentialType?: 'api_key'; agentId?: string } = {},
): Promise<unknown> {
  return openclawWs.call('models.authLogout', {
    provider,
    agentId: options.agentId || 'main',
    ...(options.profileIds && options.profileIds.length > 0
      ? { profileIds: options.profileIds }
      : {}),
    ...(options.credentialType ? { credentialType: options.credentialType } : {}),
  });
}

export function probeProviderModel(
  provider: string,
  agentId = 'main',
  timeoutMs = 15_000,
): Promise<Record<string, unknown>> {
  return openclawWs.call('models.probe', { provider, agentId, timeoutMs }, 25_000);
}

export function startProviderAuthLogin(
  sessionId: string,
  authChoice: string,
  agentId = 'main',
): Promise<OpenClawWizardNextResult> {
  return openclawWs.call<OpenClawWizardNextResult>(
    'models.authLogin',
    { sessionId, authChoice, agentId },
    300_000,
  );
}

export function nextAuthWizardStep(
  sessionId: string,
  answer?: { stepId: string; value?: unknown },
): Promise<OpenClawWizardNextResult> {
  return openclawWs.call<OpenClawWizardNextResult>(
    'wizard.next',
    { sessionId, ...(answer ? { answer } : {}) },
    600_000,
  );
}

export function getAuthWizardStatus(
  sessionId: string,
): Promise<{ status?: string; error?: string }> {
  return openclawWs
    .call<{ status?: string; error?: string }>('wizard.status', { sessionId })
    .catch(() => ({}));
}

export function cancelAuthWizard(sessionId: string): Promise<unknown> {
  return openclawWs.call('wizard.cancel', { sessionId, closeInput: true }).catch(() => undefined);
}

export function normalizeModelRef(model: Pick<OpenClawCatalogModel, 'id' | 'provider'>): {
  id: string;
  provider: string;
  ref: string;
} {
  const id = String(model.id || '').trim();
  const slashIdx = id.indexOf('/');
  const explicitProvider = String(model.provider || '').trim();
  const provider =
    explicitProvider || (slashIdx > 0 ? id.slice(0, slashIdx).trim() : 'default');
  const ref = slashIdx > 0 ? id : provider && provider !== 'default' ? `${provider}/${id}` : id;
  return { id, provider, ref };
}

export function normalizeCatalogModels(raw: OpenClawCatalogModel[]): Array<{
  id: string;
  name: string;
  provider: string;
  ref: string;
  tags?: string[];
}> {
  return raw
    .filter((m) => m && m.id && m.available !== false)
    .map((m) => {
      const { id, provider, ref } = normalizeModelRef(m);
      return {
        id,
        name: String(m.name || id).trim(),
        provider,
        ref,
        tags: Array.isArray(m.tags) ? m.tags : undefined,
      };
    });
}
