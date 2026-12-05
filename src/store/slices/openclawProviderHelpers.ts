import type {
  OpenClawAuthProviderStatus,
  OpenClawCatalogModel,
  OpenClawEndpointProviderConfig,
  OpenClawProviderCapability,
  OpenClawWizardStep,
  UnifiedOpenClawProvider,
} from '../../api';

export const IDLE_OPENCLAW_WIZARD = {
  active: false,
  sessionId: null as string | null,
  authChoice: null as string | null,
  authKind: null as string | null,
  title: null as string | null,
  step: null as OpenClawWizardStep | null,
  notes: [] as string[],
  lastExternalUrl: null as string | null,
  stepValidationError: null as string | null,
  done: false,
  status: null as string | null,
  error: null as string | null,
  busy: false,
};

export function createWizardSessionId(): string {
  return `wiz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function resolveProviderIdFromAuthChoice(
  authChoice: string,
  capabilities: OpenClawProviderCapability[],
): string {
  for (const cap of capabilities) {
    if ((cap.loginOptions ?? []).some((opt) => opt.id === authChoice)) {
      return cap.provider.toLowerCase();
    }
  }
  const slashIdx = authChoice.indexOf('/');
  return (slashIdx > 0 ? authChoice.slice(0, slashIdx) : authChoice).toLowerCase();
}

export function snapshotProviderAuthState(
  providers: UnifiedOpenClawProvider[],
  providerId: string,
): string {
  const entry = providers.find((p) => p.id === providerId.toLowerCase());
  if (!entry?.authStatus) return '';
  return JSON.stringify({
    status: entry.authStatus.status,
    profiles: (entry.authStatus.profiles ?? []).map((p) => ({
      id: p.profileId || p.id,
      expiresAt: p.expiresAt,
      status: p.status,
    })),
  });
}

export function isWizardConnectionOrMissingError(message: string): boolean {
  return /wizard not found|koneksi websocket ditutup|belum terhubung|timeout/i.test(message);
}

export function buildUnifiedProviders(params: {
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
