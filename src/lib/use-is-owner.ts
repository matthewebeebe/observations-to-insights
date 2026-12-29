'use client';

import { useEffect, useState } from 'react';
import { useAuth } from './auth-context';
import { postAsUser } from './auth-fetch';

// null while checking. Only controls what's shown: the server does its own check.
export function useIsOwner(): boolean | null {
  const { user } = useAuth();
  const [result, setResult] = useState<{ uid: string; isOwner: boolean } | null>(null);

  useEffect(() => {
    if (!user) return;
    let current = true;
    postAsUser('/api/me', {})
      .then((response) => (response.ok ? response.json() : { isOwner: false }))
      .catch(() => ({ isOwner: false }))
      .then((data) => {
        if (current) setResult({ uid: user.uid, isOwner: data.isOwner === true });
      });
    return () => {
      current = false;
    };
  }, [user]);

  return user && result?.uid === user.uid ? result.isOwner : null;
}
