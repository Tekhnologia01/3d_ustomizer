import { getApiUrl } from './apiConfig';

const CUSTOMER_SESSION_KEY = 'neura_customer_session';

export interface CustomerSession {
  access: string;
  refresh: string;
  email: string;
  name: string;
}

export function getCustomerSession(): CustomerSession | null {
  try {
    const stored = sessionStorage.getItem(CUSTOMER_SESSION_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored) as CustomerSession;
    return session.access && session.refresh ? session : null;
  } catch {
    return null;
  }
}

export function saveCustomerSession(session: CustomerSession): void {
  sessionStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session));
}

export function clearCustomerSession(): void {
  sessionStorage.removeItem(CUSTOMER_SESSION_KEY);
}

export function getCustomerId(session: CustomerSession | null = getCustomerSession()): number | null {
  if (!session?.access) return null;
  try {
    const encodedPayload = session.access.split('.')[1];
    if (!encodedPayload) return null;
    const base64 = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    const userId = Number(payload.user_id);
    return Number.isInteger(userId) ? userId : null;
  } catch {
    return null;
  }
}

export async function customerApiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  let session = getCustomerSession();
  if (!session) throw new Error('Please sign in to continue.');

  const send = (access: string) => {
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${access}`);
    return fetch(getApiUrl(path), { ...options, headers });
  };

  let response = await send(session.access);
  if (response.status !== 401) return response;

  const refreshResponse = await fetch(getApiUrl('/api/auth/refresh/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: session.refresh }),
  });
  if (!refreshResponse.ok) {
    clearCustomerSession();
    window.dispatchEvent(new Event('customer-auth-expired'));
    return response;
  }

  const refreshed = await refreshResponse.json() as { access?: string };
  if (!refreshed.access) {
    clearCustomerSession();
    window.dispatchEvent(new Event('customer-auth-expired'));
    return response;
  }

  session = { ...session, access: refreshed.access };
  saveCustomerSession(session);
  response = await send(session.access);
  if (response.status === 401) {
    clearCustomerSession();
    window.dispatchEvent(new Event('customer-auth-expired'));
  }
  return response;
}
