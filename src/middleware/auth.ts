import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import { ADMIN_EMAIL } from '../lib/adminAuth.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export async function verifyFirebaseIdToken(
  token: string,
  options: { allowAnonymous?: boolean } = {}
): Promise<DecodedIdToken | null> {
  if (!token || !token.trim()) return null;
  try {
    const decodedToken = await adminAuth.verifyIdToken(token.trim());
    const signInProvider = decodedToken.firebase?.sign_in_provider;
    if (!options.allowAnonymous && signInProvider === 'anonymous') {
      return null;
    }
    return decodedToken;
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<any> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    if (decodedToken.firebase?.sign_in_provider === 'anonymous') {
      return res.status(401).json({ error: 'Unauthorized: Full account authentication required' });
    }
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export function isSelfOrVincentAdmin(req: AuthRequest, targetUserId: string): boolean {
  if (!req.user) return false;
  if (req.user.uid === targetUserId) return true;
  const email = (req.user.email || '').trim().toLowerCase();
  return email === ADMIN_EMAIL && req.user.email_verified === true;
}

export const requireVincentAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<any> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Firebase ID token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const email = (decodedToken.email || '').trim().toLowerCase();
    if (email !== ADMIN_EMAIL || decodedToken.email_verified !== true) {
      return res.status(403).json({ error: 'Forbidden: Restricted to authorized administrator only' });
    }
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying Admin Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
