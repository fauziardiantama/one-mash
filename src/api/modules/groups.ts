import { apiRequest } from '../httpClient';

export interface GroupRecord {
  id: string;
  sessionId?: string;
  name: string;
  members: string[];
  groupPrompt?: string;
  createdAt?: number;
}

export function listGroups(): Promise<GroupRecord[] | { groups: GroupRecord[] }> {
  return apiRequest('/groups');
}

export function createGroup(
  name: string,
  members: string[],
  groupPrompt?: string,
): Promise<GroupRecord> {
  const body: { name: string; members: string[]; groupPrompt?: string } = { name, members };
  const trimmedPrompt = groupPrompt?.trim();
  if (trimmedPrompt) {
    body.groupPrompt = trimmedPrompt;
  }
  return apiRequest<GroupRecord>('/groups', {
    method: 'POST',
    body,
  });
}

export function updateGroup(
  id: string,
  patch: { name?: string; groupPrompt?: string },
): Promise<GroupRecord> {
  return apiRequest<GroupRecord>(`/groups/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: patch,
  });
}

export interface GroupMessageItem {
  id?: number | string;
  speaker: string;
  text: string;
  createdAt?: number;
  ts?: number;
}

export interface GroupPendingTurnState {
  active: boolean;
  speaker?: string | null;
  startedAt?: number | null;
  error?: string | null;
}

export interface GroupDetailRecord extends GroupRecord {
  mode?: string;
  history?: GroupMessageItem[];
  pendingTurn?: GroupPendingTurnState;
}

export function getGroup(id: string): Promise<GroupDetailRecord> {
  return apiRequest<GroupDetailRecord>(`/groups/${encodeURIComponent(id)}`);
}

export interface PostGroupMessageResponse {
  accepted?: boolean;
  speaker: string;
  reply?: string;
  pendingTurn?: GroupPendingTurnState;
}

export function postGroupMessage(
  id: string,
  text: string | undefined,
  speaker: string,
): Promise<PostGroupMessageResponse> {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  const body: { speaker: string; async: boolean; text?: string } = { speaker, async: true };
  if (trimmed.length > 0) {
    body.text = trimmed;
  }
  return apiRequest(`/groups/${encodeURIComponent(id)}/messages?async=1`, {
    method: 'POST',
    body,
    timeoutMs: 15_000,
  });
}

export function deleteGroup(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest(`/groups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function abortGroupTurn(id: string): Promise<{ aborted: boolean }> {
  return apiRequest(`/groups/${encodeURIComponent(id)}/abort`, {
    method: 'POST',
  });
}
