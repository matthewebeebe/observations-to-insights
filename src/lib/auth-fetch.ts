import { auth } from './firebase';

// POSTs JSON to one of our API routes with proof that the user is signed in
export async function postAsUser(url: string, body: unknown): Promise<Response> {
  const token = await auth?.currentUser?.getIdToken();
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}
