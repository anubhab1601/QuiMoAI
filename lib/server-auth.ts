import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '../firebase-applet-config.json';

function getAdminApp(): App | null {
  const projectId = firebaseConfig?.projectId;
  if (!projectId || projectId.includes('your-') || projectId.includes('PLACEHOLDER')) {
    return null;
  }
  return getApps().length > 0 ? getApp() : initializeApp({ projectId });
}

export type VerifiedUserResult =
  | {
      ok: true;
      uid: string;
      email: string | null;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireVerifiedFirebaseUser(
  req: NextRequest
): Promise<VerifiedUserResult> {
  const authHeader = req.headers.get('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required. Please sign in or register to continue.' },
        { status: 401 }
      ),
    };
  }

  const adminApp = getAdminApp();
  if (!adminApp) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Server authentication configuration is incomplete.' },
        { status: 500 }
      ),
    };
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.uid) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Invalid authentication token. Please sign in again.' },
          { status: 401 }
        ),
      };
    }

    if (decoded.email_verified !== true) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'A verified Google account is required to access QuiMo.' },
          { status: 403 }
        ),
      };
    }

    return {
      ok: true,
      uid: decoded.uid,
      email: decoded.email ?? null,
    };
  } catch (err) {
    console.warn('[server-auth] ID token verification failed:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Your session has expired or is invalid. Please sign in again.' },
        { status: 401 }
      ),
    };
  }
}
