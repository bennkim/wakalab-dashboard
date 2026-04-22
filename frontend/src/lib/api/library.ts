/**
 * Library domain API — library items CRUD.
 */
import type { LibraryItem, LibraryFilters } from '../../types';
import { API_URL, authHeaders } from './index';

export async function getLibraryItems(
  filters: LibraryFilters,
): Promise<{ items: LibraryItem[]; total: number }> {
  const params = new URLSearchParams();
  if (filters.source) params.set('source', filters.source);
  if (filters.platform) params.set('platform', filters.platform);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.starred) params.set('starred', 'true');
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));

  const res = await fetch(`${API_URL}/api/library/items?${params}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('라이브러리를 불러올 수 없습니다');
  return res.json();
}

export async function addLibraryItem(item: Partial<LibraryItem>): Promise<LibraryItem> {
  const res = await fetch(`${API_URL}/api/library/items`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  });
  if (!res.ok) throw new Error('라이브러리에 추가할 수 없습니다');
  return res.json();
}

export async function updateLibraryItem(
  id: string,
  updates: Partial<LibraryItem>,
): Promise<LibraryItem> {
  const res = await fetch(`${API_URL}/api/library/items/${id}`, {
    method: 'PATCH',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('업데이트에 실패했습니다');
  return res.json();
}

export async function deleteLibraryItem(id: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/library/items/${id}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('삭제에 실패했습니다');
}
