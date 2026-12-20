// src/connect/pushService.ts
// Fire-and-forget push relay caller for the Web / iPhone PWA (`/connect`)
// so CEO & employee actions from Safari/Desktop also wake closed/locked Android phones!
import { connectAuth } from './firebase';

const PUSH_ENDPOINT = '/api/connect/push';

export async function dispatchConnectPush(params: {
  type: string;
  title: string;
  body: string;
  recipientUids?: string[];
  toCeos?: boolean;
  toAllActive?: boolean;
  data?: Record<string, string>;
}): Promise<void> {
  try {
    const user = connectAuth?.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    if (!token) return;
    await fetch(PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: params.type,
        title: params.title,
        body: params.body,
        ...(params.recipientUids?.length ? { recipientUids: params.recipientUids } : {}),
        ...(params.toCeos ? { toCeos: true } : {}),
        ...(params.toAllActive ? { toAllActive: true } : {}),
        data: params.data || {},
      }),
    });
  } catch {
    // Non-blocking: never fail chat, calls, or task mutations if relay is unconfigured.
  }
}
