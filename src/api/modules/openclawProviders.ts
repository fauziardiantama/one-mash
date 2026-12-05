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
      };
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
}

export interface OpenClawAuthProviderStatus {
  provider: string;
  authProvider?: string;
  displayName?: string;
  status?: string;
  profiles?: Array<{ id?: string; profileId?: string; label?: string; expiresAt?: number; logoutSupported?: boolean }>;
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

export function listOpenClawModels(): Promise<{ models?: OpenClawCatalogModel[] }> {
  return openclawWs.call('models.list', {});
}

export function getModelsAuthStatus(): Promise<OpenClawAuthStatusPayload> {
  return openclawWs.call('models.authStatus', {});
}

export function setProviderApiKey(
  provider: string,
  apiKey: string,
  agentId = 'main',
): Promise<unknown> {
  return openclawWs.call('models.authSetApiKey', { provider, apiKey, agentId });
}

export function refreshProviderAuth(provider: string, agentId = 'main'): Promise<unknown> {
  return openclawWs.call('models.authRefresh', { provider, agentId });
}

export function logoutProviderAuth(
  provider: string,
  profileId?: string,
  agentId = 'main',
): Promise<unknown> {
  return openclawWs.call('models.authLogout', {
    provider,
    agentId,
    ...(profileId ? { profileId } : {}),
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
    30_000,
  );
}

export function nextAuthWizardStep(
  sessionId: string,
  answer?: { stepId: string; value?: unknown },
): Promise<OpenClawWizardNextResult> {
  return openclawWs.call<OpenClawWizardNextResult>(
    'wizard.next',
    { sessionId, ...(answer ? { answer } : {}) },
    60_000,
  );
}

export function cancelAuthWizard(sessionId: string): Promise<unknown> {
  return openclawWs.call('wizard.cancel', { sessionId, closeInput: true }).catch(() => undefined);
}
