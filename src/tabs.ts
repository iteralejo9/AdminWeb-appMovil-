/**
 * Duplicating a browser tab copies sessionStorage, including the refresh token. If both tabs
 * rotated it, the backend would see a reused token and revoke the session in every tab.
 * Each tab keeps an id in sessionStorage and answers pings for it over BroadcastChannel.
 * A tab that starts with an id another live tab answers for is a duplicate: it drops the copied
 * session keys and gets a new id, so the user signs in again there with a separate session.
 * A reload keeps its id and nobody answers, so the session continues.
 */
export type TabChannel = { postMessage(message: unknown): void; onmessage: ((event: { data: unknown }) => void) | null };
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Message = { type?: unknown; id?: unknown };

export const TAB_KEY = 'vidrialum_tab';

export async function claimTab(storage: TabStorage, channel: TabChannel | null, sessionKeys: readonly string[],
  newId: () => string = () => crypto.randomUUID(), waitMs = 250): Promise<{ duplicate: boolean }> {
  const inherited = storage.getItem(TAB_KEY);
  let duplicate = false;
  if (channel && inherited) {
    duplicate = await new Promise<boolean>(resolve => {
      const timer = setTimeout(() => resolve(false), waitMs);
      channel.onmessage = event => {
        const data = event.data as Message;
        if (data?.type === 'pong' && data.id === inherited) { clearTimeout(timer); resolve(true); }
      };
      channel.postMessage({ type: 'ping', id: inherited });
    });
  }
  const id = inherited && !duplicate ? inherited : newId();
  if (duplicate) for (const key of sessionKeys) storage.removeItem(key);
  storage.setItem(TAB_KEY, id);
  if (channel) channel.onmessage = event => {
    const data = event.data as Message;
    if (data?.type === 'ping' && data.id === id) channel.postMessage({ type: 'pong', id });
  };
  return { duplicate };
}
