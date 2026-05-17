import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthPayload {
  id: number;
  email: string;
  displayName: string;
}

// Extend Express Request so downstream handlers can read req.user
declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

function getSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET env var is not set");
  return s;
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return null;
}

/** Hard auth guard — returns 401 if no valid token. */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const payload = jwt.verify(token, getSecret()) as {
      sub: string;
      email: string;
      displayName: string;
    };
    req.user = { id: Number(payload.sub), email: payload.email, displayName: payload.displayName };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

/** Soft auth — attaches user if token is present but never blocks. */
export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, getSecret()) as {
        sub: string;
        email: string;
        displayName: string;
      };
      req.user = { id: Number(payload.sub), email: payload.email, displayName: payload.displayName };
    } catch {
      // ignore — token is invalid, treat as unauthenticated
    }
  }
  next();
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(
    { sub: String(payload.id), email: payload.email, displayName: payload.displayName },
    getSecret(),
    { expiresIn: "30d" }
  );
}
