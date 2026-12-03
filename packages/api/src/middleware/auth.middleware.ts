import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { prisma } from '@/services/prisma.service';
import { randomUUID } from 'crypto';

// ============================================================================
// JWT Authentication Middleware with httpOnly cookie support
// ============================================================================
export interface AuthenticatedRequest extends Request {
  userId?: string;
  orgId?: string;
  role?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    azureId: string | null;
  };
  prisma?: PrismaClient;
}

// FIX: Proper async Express middleware with next(err) pattern
export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }

    const token = authHeader.split(' ')[1];
    const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-in-production';
    const decoded: any = jwt.verify(token, jwtSecret);
    
    if (!decoded || !decoded.userId || !decoded.orgId) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    // Find membership and user
    const [membership, user] = await Promise.all([
      req.prisma?.membership.findFirst({
        where: { userId: decoded.userId, orgId: decoded.orgId },
      }),
      req.prisma?.user.findFirst({
        where: { id: decoded.userId },
      }),
    ]);

    if (!membership) {
      return res.status(403).json({ error: 'User not a member of this organisation' });
    }

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    // Set httpOnly cookie (secure, sameSite=strict)
    res.cookie('fair_risk_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 8 * 60 * 60 * 1000, // 8 hours
      path: '/',
    });

    req.userId = decoded.userId;
    req.orgId = membership.orgId;
    req.role = membership.role;
    req.user = user;

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

// ============================================================================
// Role-Based Access Control Middleware
// ============================================================================
export function requireRole(roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.role) {
      return res.status(403).json({ error: 'No role assigned' });
    }

    if (!roles.includes(req.role)) {
      return res.status(403).json({ error: `Required role: ${roles.join(', ')}` });
    }

    next();
  };
}