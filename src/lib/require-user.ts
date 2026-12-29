import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { NextRequest, NextResponse } from 'next/server';

// Google's public keys for Firebase ID tokens (fetched on first use, then cached)
const googleKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

// Checks a Firebase ID token and returns the user's ID. Throws if it isn't valid.
export async function verifyIdToken(
  token: string,
  projectId: string,
  keys: JWTVerifyGetKey = googleKeys
): Promise<string> {
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ['RS256'],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    requiredClaims: ['sub', 'exp', 'iat'],
  });

  const firebase = payload.firebase as { sign_in_provider?: string } | undefined;
  if (!payload.sub || firebase?.sign_in_provider !== 'google.com') {
    throw new errors.JWTInvalid('Not a Google sign-in');
  }
  return payload.sub;
}

// For API routes: returns an error response to send back, or null if the user is signed in.
export async function requireUser(request: NextRequest): Promise<NextResponse | null> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    console.error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set');
    return NextResponse.json({ error: 'Sign-in is not configured' }, { status: 500 });
  }

  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    await verifyIdToken(token, projectId);
    return null;
  } catch (error) {
    if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
    }
    console.error('Could not check sign-in:', error);
    return NextResponse.json({ error: 'Could not check sign-in' }, { status: 503 });
  }
}
