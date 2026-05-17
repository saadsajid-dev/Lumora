import { Router, type IRouter, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, signToken } from "../middleware/requireAuth";
import { RegisterBody, LoginBody } from "@workspace/api-zod";

const router: IRouter = Router();

// ── POST /auth/register ────────────────────────────────────────────────────
router.post("/auth/register", async (req: Request, res: Response) => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid registration data", details: parsed.error.issues });
    return;
  }

  const { email, password, displayName } = parsed.data;
  const lowerEmail = email.toLowerCase().trim();

  const existing = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, lowerEmail));
  if (existing.length > 0) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [user] = await db.insert(usersTable).values({ email: lowerEmail, passwordHash, displayName }).returning({
    id: usersTable.id, email: usersTable.email, displayName: usersTable.displayName, createdAt: usersTable.createdAt,
  });

  const token = signToken({ id: user.id, email: user.email, displayName: user.displayName });
  req.log.info({ userId: user.id }, "auth: registered");
  res.status(201).json({ token, user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt } });
});

// ── POST /auth/login ───────────────────────────────────────────────────────
router.post("/auth/login", async (req: Request, res: Response) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid credentials" });
    return;
  }

  const { email, password } = parsed.data;
  const lowerEmail = email.toLowerCase().trim();

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, lowerEmail));
  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const token = signToken({ id: user.id, email: user.email, displayName: user.displayName });
  req.log.info({ userId: user.id }, "auth: logged in");
  res.json({ token, user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt } });
});

// ── GET /auth/me ───────────────────────────────────────────────────────────
router.get("/auth/me", requireAuth, async (req: Request, res: Response) => {
  const userId = req.user!.id;
  const [user] = await db.select({
    id: usersTable.id, email: usersTable.email, displayName: usersTable.displayName, createdAt: usersTable.createdAt,
  }).from(usersTable).where(eq(usersTable.id, userId));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json({ id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt });
});

export default router;
