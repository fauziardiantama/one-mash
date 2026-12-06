import type { OpenClawCatalogModel, UnifiedOpenClawProvider } from '../../api';
import type { ModelOption } from '../../store/types';

export interface ProviderModelGroup {
  provider: string;
  models: ModelOption[];
}

export function buildProviderModelGroups(params: {
  catalogModels: OpenClawCatalogModel[];
  agentModels: ModelOption[];
  configuredProviders: UnifiedOpenClawProvider[];
}): ProviderModelGroup[] {
  const byRef = new Map<string, ModelOption>();

  for (const m of params.agentModels) {
    if (m.ref) byRef.set(m.ref, m);
  }
  for (const m of params.catalogModels) {
    if (!m || !m.id || m.available === false) continue;
    const id = String(m.id).trim();
    const slashIdx = id.indexOf('/');
    const provider = String(m.provider || '').trim() || (slashIdx > 0 ? id.slice(0, slashIdx).trim() : 'default');
    const ref = slashIdx > 0 ? id : provider !== 'default' ? `${provider}/${id}` : id;
    if (!byRef.has(ref)) {
      byRef.set(ref, {
        id,
        name: String(m.name || id).trim(),
        provider,
        ref,
        tags: Array.isArray(m.tags) ? m.tags : undefined,
      });
    }
  }

  const grouped = new Map<string, ModelOption[]>();
  for (const m of byRef.values()) {
    const key = (m.provider || 'default').toLowerCase();
    const arr = grouped.get(key) ?? [];
    arr.push(m);
    grouped.set(key, arr);
  }

  for (const prov of params.configuredProviders) {
    const key = prov.id.toLowerCase();
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
  }

  return [...grouped.entries()]
    .map(([provider, models]) => ({
      provider,
      models: models.sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.provider.localeCompare(b.provider));
}

export function resolveManualModelRef(rawInput: string, activeProvider: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.includes('/')) return trimmed;
  const parenMatch = /^([^\s()]+)\s*\(([^\s()]+)\)$/.exec(trimmed);
  if (parenMatch) {
    return `${parenMatch[2]}/${parenMatch[1]}`;
  }
  if (activeProvider && activeProvider !== 'default') {
    return `${activeProvider}/${trimmed}`;
  }
  return trimmed;
}

export function extractProviderFromRef(modelRef: string): string {
  const idx = modelRef.indexOf('/');
  return idx > 0 ? modelRef.slice(0, idx).toLowerCase() : '';
}
