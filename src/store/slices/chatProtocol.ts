import type { ChatMessage, SessionSummary, ToolActivityItem } from '../types';

export interface OpenClawEnvelopeMeta {
  id?: string;
  seq?: number;
  kind?: string;
  replyToId?: string;
}

export interface OpenClawHistoryMsg {
  role?: string;
  content?:
    | string
    | Array<{ type?: string; text?: string; name?: string; arguments?: unknown; [k: string]: unknown }>;
  timestamp?: number;
  id?: string;
  replyToId?: string;
  __openclaw?: OpenClawEnvelopeMeta;
  openclawDelivery?: { replyToId?: string };
}

export interface OpenClawInFlightRun {
  runId?: string;
  text?: string;
}

export interface OpenClawHistoryResponse {
  messages?: OpenClawHistoryMsg[];
  inFlightRun?: OpenClawInFlightRun;
  hasMore?: boolean;
  nextOffset?: number | null;
  offset?: number;
  sessionInfo?: {
    hasActiveRun?: boolean;
    activeRunIds?: string[];
  };
}

export interface OpenClawSessionRow {
  key?: string;
  sessionKey?: string;
  createdAt?: number;
  updatedAt?: number;
  label?: string;
  model?: string;
  modelProvider?: string;
  modelOverrideSource?: string | null;
  isMain?: boolean;
  isBackground?: boolean;
  classification?: string;
  createdVia?: string;
}

export interface OpenClawSessionsChangedEvent {
  session?: OpenClawSessionRow;
  deleted?: boolean;
  key?: string;
  sessionKey?: string;
}

export const MAIN_CHAT_SESSION_KEY = 'agent:main:main';
export const NOTIFICATION_HISTORY_SESSION_KEY = 'agent:main:notification-history';

export function extractSessionIdSuffix(key: string): string {
  const trimmed = key.trim();
  if (!trimmed.toLowerCase().startsWith('agent:')) return trimmed;
  const parts = trimmed.split(':');
  return parts.length >= 3 ? parts.slice(2).join(':') : trimmed;
}

export function isHiddenSystemSessionKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  const suffix = extractSessionIdSuffix(normalized);
  return (
    suffix === 'main' ||
    suffix === 'main-chat' ||
    suffix === 'notification-history' ||
    suffix === 'notifications' ||
    suffix.startsWith('group-') ||
    suffix.startsWith('group:') ||
    suffix.startsWith('cron:') ||
    suffix.startsWith('subagent:') ||
    suffix.startsWith('hook:') ||
    suffix.startsWith('acp:') ||
    suffix.startsWith('run:')
  );
}

export function isSilentReply(text: string): boolean {
  return text.trim() === 'NO_REPLY';
}

export function extractTextContent(content: OpenClawHistoryMsg['content']): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((b) => (b.type === 'text' || !b.type) && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('');
}

export function extractReplyToId(msg: OpenClawHistoryMsg): string | undefined {
  if (typeof msg.replyToId === 'string' && msg.replyToId.trim()) return msg.replyToId.trim();
  const nested = msg.__openclaw?.replyToId;
  if (typeof nested === 'string' && nested.trim()) return nested.trim();
  const delivery = msg.openclawDelivery?.replyToId;
  if (typeof delivery === 'string' && delivery.trim()) return delivery.trim();
  return undefined;
}

export function resolveReplyTargets(
  messages: ChatMessage[],
  defaultAiName: string,
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const m of messages) {
    if (m.openclawId) byId.set(m.openclawId, m);
    byId.set(m.id, m);
  }
  return messages.map((m) => {
    if (!m.replyToId) return m;
    const target = byId.get(m.replyToId);
    if (!target) return m;
    return {
      ...m,
      replyTo: {
        id: m.replyToId,
        author: target.role === 'user' ? 'Anda' : target.author || defaultAiName,
        text: target.text,
      },
    };
  });
}

export function projectHistoryMessages(
  sessionKey: string,
  rawMessages: OpenClawHistoryMsg[],
  inFlightRun: OpenClawInFlightRun | undefined,
  defaultAiName: string,
): ChatMessage[] {
  const mapped: ChatMessage[] = [];
  rawMessages.forEach((m, i) => {
    if (m.role !== 'user' && m.role !== 'assistant') return;
    const text = extractTextContent(m.content);
    if (!text || isSilentReply(text)) return;

    const openclawId =
      typeof m.__openclaw?.id === 'string' && m.__openclaw.id.trim()
        ? m.__openclaw.id.trim()
        : typeof m.id === 'string' && m.id.trim()
          ? m.id.trim()
          : undefined;
    const seq = typeof m.__openclaw?.seq === 'number' ? m.__openclaw.seq : undefined;
    const replyToId = extractReplyToId(m);

    mapped.push({
      id: openclawId || `${sessionKey}-${seq ?? i}`,
      ...(openclawId ? { openclawId } : {}),
      ...(seq !== undefined ? { seq } : {}),
      role: m.role === 'assistant' ? 'ai' : 'user',
      text,
      createdAt: m.timestamp,
      ...(replyToId ? { replyToId } : {}),
    });
  });

  if (inFlightRun && (inFlightRun.runId || inFlightRun.text !== undefined)) {
    const streamText = typeof inFlightRun.text === 'string' ? inFlightRun.text : '';
    if (!isSilentReply(streamText)) {
      mapped.push({
        id: `ai-stream-${inFlightRun.runId || 'inflight'}`,
        role: 'ai',
        text: streamText,
        streaming: true,
      });
    }
  }

  return resolveReplyTargets(mapped, defaultAiName);
}

export function parseSessionRow(row: OpenClawSessionRow): {
  summary: SessionSummary;
  isOpenClawSystem: boolean;
} {
  const key = row.key || row.sessionKey || '';
  const parts = key.split(':');
  const agentId = parts[1] || 'main';
  const title = row.label || extractSessionIdSuffix(key) || key;
  const isOpenClawSystem =
    isHiddenSystemSessionKey(key) ||
    Boolean(row.isMain) ||
    Boolean(row.isBackground) ||
    (typeof row.classification === 'string' && row.classification !== 'direct') ||
    (typeof row.createdVia === 'string' && row.createdVia !== 'operator');

  return {
    summary: {
      key,
      agentId,
      title,
      label: row.label,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      model: row.model,
      modelProvider: row.modelProvider,
      modelOverrideSource: row.modelOverrideSource,
    },
    isOpenClawSystem,
  };
}

function formatShortTime(ts?: number): string {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${m}${ampm}`;
}

export function extractToolActivities(rawMessages: OpenClawHistoryMsg[]): ToolActivityItem[] {
  const items: ToolActivityItem[] = [];
  rawMessages.forEach((msg, idx) => {
    if (!Array.isArray(msg.content)) return;
    msg.content.forEach((block, bIdx) => {
      if (block.type === 'toolCall' || block.type === 'tool_use') {
        const toolName = String(block.name || 'Tool');
        const ts = msg.timestamp || Date.now();
        items.push({
          id: `tool-${idx}-${bIdx}`,
          toolName,
          title: toolName.charAt(0).toUpperCase() + toolName.slice(1),
          subtitle: 'Dieksekusi oleh agen di sesi aktif',
          time: formatShortTime(ts),
          rawDate: new Date(ts),
          detail: block.arguments ? JSON.stringify(block.arguments, null, 2) : 'Pemanggilan tool OpenClaw.',
          stepDesc: `Executed ${toolName}`,
          statusLabel: 'Selesai',
        });
      }
    });
  });
  return items.reverse();
}

export class RunSeqTracker {
  private lastSeqByRun = new Map<string, number>();

  accept(runId: string, seq: number): 'accept' | 'stale' | 'gap' {
    const prev = this.lastSeqByRun.get(runId);
    if (prev !== undefined) {
      if (seq <= prev) return 'stale';
      if (seq > prev + 1) {
        this.lastSeqByRun.set(runId, seq);
        return 'gap';
      }
    }
    this.lastSeqByRun.set(runId, seq);
    return 'accept';
  }

  clear(runId: string): void {
    this.lastSeqByRun.delete(runId);
  }

  reset(): void {
    this.lastSeqByRun.clear();
  }
}
