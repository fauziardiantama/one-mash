import { apiRequest } from '../httpClient';

export type KenariApiKeyStatus = 'idle' | 'active' | 'dead';

export interface KenariApiKeyRecord {
  id: string;
  label: string;
  maskedKey: string;
  status: KenariApiKeyStatus;
  createdAt: number;
}

export interface KenariBalance {
  currency: string;
  balanceMicroIdr: number;
  availableMicroIdr: number;
  reservedMicroIdr: number;
  balanceIdr: number;
  availableIdr: number;
  reservedIdr: number;
}

export interface KenariQuotaWindow {
  label: string;
  usedIdr?: number;
  limitIdr?: number;
  pct?: number;
  resetsAt?: string | number | null;
}

export interface KenariQuota {
  alertPct: number | null;
  plan: Record<string, unknown> | null;
  coupon: Record<string, unknown> | null;
  windows: KenariQuotaWindow[];
}

export interface KenariUsageSummary {
  start: number | null;
  end: number | null;
  total: {
    requests: number;
    promptTokens: number;
    completionTokens: number;
    cachedPromptTokens: number;
    cacheWritePromptTokens: number;
    costIdr: number;
    catalogIdr: number;
  };
}

export interface KenariStatus {
  configured: boolean;
  baseUrl: string;
  activeKey: KenariApiKeyRecord | null;
  balance: KenariBalance | null;
  quota: KenariQuota | null;
  usage: KenariUsageSummary | null;
  modelsCount: number;
  freeModelsCount: number;
  errors: Record<string, string>;
}

export interface KenariPlan {
  id: string;
  name: string;
  priceIdr: number;
  creditIdr: number;
  netIdr: number;
  current: boolean;
  isUpgrade: boolean;
}

export interface KenariPack {
  id: string;
  name: string;
  priceIdr: number;
  canBuy: number;
  durationSecs: number | null;
  models: { model: string; displayName: string }[];
}

export interface KenariUsageDailyRow {
  date: string;
  requests: number;
  costIdr: number;
}

export interface KenariModel {
  id: string;
  name: string;
  ownedBy: string;
  contextLength: number | null;
  maxOutputTokens: number | null;
  endpoints: string[];
  pricing: {
    currency: string;
    free: boolean;
    inputIdrPer1M: number | null;
    outputIdrPer1M: number | null;
    cacheReadIdrPer1M: number | null;
    cacheWriteIdrPer1M: number | null;
  };
}

export interface KenariPerToolKeysResult {
  supported: boolean;
  keys: Record<string, unknown>[];
  reason?: string;
}

export function getKenariStatus(): Promise<KenariStatus> {
  return apiRequest<KenariStatus>('/provider/kenari');
}

export function listKenariKeys(): Promise<{ keys: KenariApiKeyRecord[] }> {
  return apiRequest('/provider/kenari/apikeys');
}

export function addKenariKey(
  label: string,
  key: string,
  status: KenariApiKeyStatus = 'active',
): Promise<KenariApiKeyRecord> {
  return apiRequest('/provider/kenari/apikeys', {
    method: 'POST',
    body: { label, key, status },
  });
}

export function updateKenariKey(
  id: string,
  patch: { label?: string; key?: string; status?: KenariApiKeyStatus },
): Promise<KenariApiKeyRecord> {
  return apiRequest(`/provider/kenari/apikeys/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: patch,
  });
}

export function deleteKenariKey(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/provider/kenari/apikeys/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getKenariUsageDaily(): Promise<{ data: KenariUsageDailyRow[] }> {
  return apiRequest('/provider/kenari/usage/daily');
}

export function getKenariUsageLog(page = 0, limit = 15): Promise<{
  data: Record<string, unknown>[];
  total: number;
  hasMore: boolean;
}> {
  return apiRequest(`/provider/kenari/usage/log?page=${page}&limit=${limit}`);
}

export function getKenariPlans(): Promise<{ plans: KenariPlan[] }> {
  return apiRequest('/provider/kenari/plans');
}

export function buyKenariPlan(id: string): Promise<Record<string, unknown>> {
  return apiRequest(`/provider/kenari/plans/${encodeURIComponent(id)}/buy`, {
    method: 'POST',
  });
}

export function getKenariPacks(): Promise<{ packs: KenariPack[] }> {
  return apiRequest('/provider/kenari/packs');
}

export function buyKenariPack(id: string): Promise<Record<string, unknown>> {
  return apiRequest(`/provider/kenari/packs/${encodeURIComponent(id)}/buy`, {
    method: 'POST',
  });
}

export function createKenariTopup(amountIdr: number): Promise<Record<string, unknown>> {
  return apiRequest('/provider/kenari/topup', {
    method: 'POST',
    body: { amountIdr },
  });
}

export function getKenariPaymentStatus(id: string): Promise<Record<string, unknown>> {
  return apiRequest(`/provider/kenari/payments/${encodeURIComponent(id)}`);
}

export function getKenariPerToolKeys(): Promise<KenariPerToolKeysResult> {
  return apiRequest('/provider/kenari/account/keys');
}

export function getKenariModels(refresh = false): Promise<{ models: KenariModel[]; count: number }> {
  return apiRequest(`/provider/kenari/models${refresh ? '?refresh=1' : ''}`);
}
