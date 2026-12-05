import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type Role = 'ADMIN' | 'INSTRUCTOR' | 'VIEWER';

interface StoredUser {
  username: string;
  role: Role;
  salt: string;
  hash: string;
  createdAt: string;
}

interface StudentRecord {
  studentId: number;
  fullName: string;
  subjectMarks: number[];
  totalMarks: number;
  averageMarks: number;
  letterGrade: string;
  updatedBy: string;
  updatedAt: string;
}

interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  outcome: string;
  details: string;
}

interface SessionPayload {
  jti: string;
  sub: string;
  role: Role;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  user?: { username: string; role: Role; jti: string };
}

const PORT = 3000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE?.trim() || '';

const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]{1,59}$/;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;
const ALLOWED_ROLES = new Set<Role>(['ADMIN', 'INSTRUCTOR', 'VIEWER']);

const JAVA_DIR = path.resolve(__dirname, 'java');
const ALLOWED_JAVA_FILES = [
  'MainApp.java',
  'AuthService.java',
  'InputValidator.java',
  'GradeService.java',
  'CsvExporter.java',
  'AuditLogger.java',
  'Student.java',
  'README.md',
] as const;

const users = new Map<string, StoredUser>();
const revokedTokens = new Set<string>();
const failedLogins = new Map<string, number>();
const lockedUntil = new Map<string, number>();
const studentsById = new Map<number, StudentRecord>();
const auditLog: AuditEntry[] = [];

function sanitizeText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\x00-\x1F\x7F]/g, '').trim().replace(/\s+/g, ' ');
}

function sanitizeLogField(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'unknown';
  return raw.replace(/[\r\n\x00-\x1F\x7F|]/g, ' ').trim();
}

function addAudit(
  actor: string,
  role: string,
  action: string,
  outcome: string,
  details: string
): void {
  auditLog.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    actor: sanitizeLogField(actor),
    role: sanitizeLogField(role),
    action: sanitizeLogField(action),
    outcome: sanitizeLogField(outcome),
    details: sanitizeLogField(details),
  });
  if (auditLog.length > 500) {
    auditLog.length = 500;
  }
}

function calculateLetterGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

function buildStudentRecord(
  studentId: number,
  fullName: string,
  subjectMarks: number[],
  updatedBy: string
): StudentRecord {
  const total = subjectMarks.reduce((acc, m) => acc + m, 0);
  const average = Math.round((total / subjectMarks.length) * 100) / 100;
  return {
    studentId,
    fullName,
    subjectMarks,
    totalMarks: Math.round(total * 100) / 100,
    averageMarks: average,
    letterGrade: calculateLetterGrade(average),
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
}

// Seed initial academic sample records (non-credential data only)
function seedSampleGrades(): void {
  const samples: Array<{ id: number; name: string; marks: number[] }> = [
    { id: 104201, name: 'Amina Al-Mansoor', marks: [92, 88, 95, 91] },
    { id: 104202, name: 'Daniel Tan', marks: [78, 84, 80, 76] },
    { id: 104203, name: 'Priya Nair', marks: [95, 97, 93, 96] },
    { id: 104204, name: 'Marcus Chen', marks: [64, 58, 67, 61] },
  ];
  for (const s of samples) {
    studentsById.set(s.id, buildStudentRecord(s.id, s.name, s.marks, 'system.seed'));
  }
  addAudit('system.seed', 'SYSTEM', 'INIT_REGISTRY', 'SUCCESS', 'Loaded 4 initial sample student records');
}
seedSampleGrades();

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyScryptPassword(password: string, saltHex: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyPasscodeConstantTime(candidate: string, configured: string): boolean {
  const h1 = crypto.createHash('sha256').update(candidate).digest();
  const h2 = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function validatePasswordPolicy(password: unknown): string {
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    throw new Error('Password must be between 10 and 128 characters.');
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Password must contain uppercase, lowercase, and numeric characters.');
  }
  return password;
}

function validateStudentInput(
  rawId: unknown,
  rawName: unknown,
  rawMarks: unknown
): { studentId: number; fullName: string; subjectMarks: number[] } {
  const idNum = typeof rawId === 'number' ? rawId : Number(sanitizeText(String(rawId ?? '')));
  if (!Number.isInteger(idNum) || idNum < 1 || idNum > 999999) {
    throw new Error('Student ID must be a whole number between 1 and 999999.');
  }

  const fullName = sanitizeText(rawName);
  if (!NAME_REGEX.test(fullName)) {
    throw new Error(
      'Name must be 2–60 characters using letters, spaces, periods, hyphens, or apostrophes.'
    );
  }

  if (!Array.isArray(rawMarks) || rawMarks.length < 1 || rawMarks.length > 15) {
    throw new Error('Provide between 1 and 15 subject marks.');
  }

  const subjectMarks = rawMarks.map((m, idx) => {
    const val = typeof m === 'number' ? m : Number(sanitizeText(String(m ?? '')));
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      throw new Error(`Subject ${idx + 1} mark must be a finite number between 0 and 100.`);
    }
    return Math.round(val * 100) / 100;
  });

  return { studentId: idNum, fullName, subjectMarks };
}

function signToken(username: string, role: Role): string {
  const now = Date.now();
  const payload: SessionPayload = {
    jti: crypto.randomUUID(),
    sub: username,
    role,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.sub || !payload.jti || !ALLOWED_ROLES.has(payload.role)) return null;
    if (Date.now() > payload.exp) return null;
    if (revokedTokens.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  req.user = { username: payload.sub, role: payload.role, jti: payload.jti };
  next();
}

function requireRoles(...roles: Role[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      if (req.user) {
        addAudit(
          req.user.username,
          req.user.role,
          'ACCESS_CONTROL',
          'DENIED',
          `Blocked access to ${req.method} ${req.path}`
        );
      }
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

function escapeCsvCell(raw: string): string {
  let val = raw ?? '';
  if (val.length > 0 && ['=', '+', '-', '@', '\t', '\r'].includes(val[0])) {
    val = "'" + val;
  }
  if (val.includes(',') || val.includes('"') || val.includes('\n') || val.includes('\r')) {
    val = `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Hardened security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Auth status (determines whether first-run Admin Claim is shown)
  app.get('/api/auth/status', (_req, res) => {
    const passcodeConfigured = ADMIN_PASSCODE.length > 0;
    const firstRunRequired = !passcodeConfigured && users.size === 0;
    res.json({ firstRunRequired, passcodeConfigured });
  });

  // One-time atomic first-run administrator claim
  app.post('/api/auth/claim', (req, res) => {
    if (ADMIN_PASSCODE.length > 0 || users.size > 0) {
      res.status(409).json({ error: 'Administrator account has already been claimed or configured.' });
      return;
    }
    try {
      const username = sanitizeText(req.body?.username).toLowerCase();
      if (!USERNAME_REGEX.test(username)) {
        res.status(400).json({
          error: 'Username must be 3–32 characters (letters, numbers, ., _, -).',
        });
        return;
      }
      const password = validatePasswordPolicy(req.body?.password);
      const { salt, hash } = hashPassword(password);
      users.set(username, {
        username,
        role: 'ADMIN',
        salt,
        hash,
        createdAt: new Date().toISOString(),
      });
      const token = signToken(username, 'ADMIN');
      addAudit(username, 'ADMIN', 'ADMIN_CLAIM', 'SUCCESS', 'Initial administrator claimed');
      res.status(201).json({ token, user: { username, role: 'ADMIN' } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid request.' });
    }
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const username = sanitizeText(req.body?.username).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!USERNAME_REGEX.test(username) || !password) {
      res.status(400).json({ error: 'Enter a valid username and password.' });
      return;
    }

    const lockKey = `${req.ip}:${username}`;
    const lockTime = lockedUntil.get(lockKey);
    if (lockTime && Date.now() < lockTime) {
      addAudit(username, 'NONE', 'LOGIN', 'LOCKED', 'Blocked login during lockout window');
      res.status(429).json({
        error: 'Too many failed attempts. Account temporarily locked for 5 minutes.',
      });
      return;
    }

    // Configured ADMIN_PASSCODE overrides any claimed fallback for username 'admin'
    if (ADMIN_PASSCODE.length > 0 && username === 'admin') {
      if (verifyPasscodeConstantTime(password, ADMIN_PASSCODE)) {
        failedLogins.delete(lockKey);
        lockedUntil.delete(lockKey);
        const token = signToken('admin', 'ADMIN');
        addAudit('admin', 'ADMIN', 'LOGIN', 'SUCCESS', 'Signed in via configured server passcode');
        res.json({ token, user: { username: 'admin', role: 'ADMIN' } });
        return;
      }
    }

    const stored = users.get(username);
    let valid = false;
    if (stored) {
      valid = verifyScryptPassword(password, stored.salt, stored.hash);
    } else {
      // Equalize timing on unknown usernames
      hashPassword(password, '00000000000000000000000000000000');
    }

    if (!valid || !stored) {
      const count = (failedLogins.get(lockKey) ?? 0) + 1;
      failedLogins.set(lockKey, count);
      if (count >= MAX_FAILED_LOGINS) {
        lockedUntil.set(lockKey, Date.now() + LOCKOUT_MS);
        failedLogins.delete(lockKey);
      }
      addAudit(username, 'NONE', 'LOGIN', 'FAILED', 'Invalid credentials');
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    failedLogins.delete(lockKey);
    lockedUntil.delete(lockKey);
    const token = signToken(stored.username, stored.role);
    addAudit(stored.username, stored.role, 'LOGIN', 'SUCCESS', 'Authenticated session started');
    res.json({ token, user: { username: stored.username, role: stored.role } });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.user) {
      revokedTokens.add(req.user.jti);
      addAudit(req.user.username, req.user.role, 'LOGOUT', 'SUCCESS', 'Session token revoked');
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: { username: req.user!.username, role: req.user!.role } });
  });

  // User account management (Admin only)
  app.get('/api/users', requireAuth, requireRoles('ADMIN'), (_req, res) => {
    const list = Array.from(users.values()).map((u) => ({
      username: u.username,
      role: u.role,
      createdAt: u.createdAt,
    }));
    res.json({ users: list });
  });

  app.post('/api/users', requireAuth, requireRoles('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const username = sanitizeText(req.body?.username).toLowerCase();
      const role = req.body?.role as Role;
      if (!USERNAME_REGEX.test(username)) {
        res.status(400).json({ error: 'Invalid username format (3–32 safe characters).' });
        return;
      }
      if (!ALLOWED_ROLES.has(role)) {
        res.status(400).json({ error: 'Role must be ADMIN, INSTRUCTOR, or VIEWER.' });
        return;
      }
      if (users.has(username) || (ADMIN_PASSCODE.length > 0 && username === 'admin')) {
        res.status(409).json({ error: 'Username already exists.' });
        return;
      }
      const password = validatePasswordPolicy(req.body?.password);
      const { salt, hash } = hashPassword(password);
      const createdAt = new Date().toISOString();
      users.set(username, { username, role, salt, hash, createdAt });
      addAudit(
        req.user!.username,
        req.user!.role,
        'CREATE_USER',
        'SUCCESS',
        `Provisioned ${username} (${role})`
      );
      res.status(201).json({ user: { username, role, createdAt } });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid user data.' });
    }
  });

  // Student grade records
  app.get('/api/students', requireAuth, (req, res) => {
    const query = sanitizeText(req.query.q).toLowerCase();
    const all = Array.from(studentsById.values()).sort((a, b) => a.studentId - b.studentId);
    const filtered = query
      ? all.filter(
          (s) =>
            String(s.studentId).includes(query) ||
            s.fullName.toLowerCase().includes(query) ||
            s.letterGrade.toLowerCase() === query
        )
      : all;

    const distribution: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
    let sumAvg = 0;
    let high = 0;
    let low = all.length > 0 ? 100 : 0;

    for (const s of all) {
      sumAvg += s.averageMarks;
      if (s.averageMarks > high) high = s.averageMarks;
      if (s.averageMarks < low) low = s.averageMarks;
      distribution[s.letterGrade] = (distribution[s.letterGrade] ?? 0) + 1;
    }

    res.json({
      students: filtered,
      summary: {
        totalStudents: all.length,
        classAverage: all.length > 0 ? Math.round((sumAvg / all.length) * 100) / 100 : 0,
        highestAverage: high,
        lowestAverage: low,
        gradeDistribution: distribution,
      },
    });
  });

  app.post(
    '/api/students',
    requireAuth,
    requireRoles('ADMIN', 'INSTRUCTOR'),
    (req: AuthenticatedRequest, res) => {
      try {
        const { studentId, fullName, subjectMarks } = validateStudentInput(
          req.body?.studentId,
          req.body?.fullName,
          req.body?.subjectMarks
        );
        if (studentsById.has(studentId)) {
          res.status(409).json({
            error: `Student ID ${studentId} already exists. Use Edit to modify existing records.`,
          });
          return;
        }
        const record = buildStudentRecord(studentId, fullName, subjectMarks, req.user!.username);
        studentsById.set(studentId, record);
        addAudit(
          req.user!.username,
          req.user!.role,
          'ADD_STUDENT',
          'SUCCESS',
          `ID=${studentId}, Avg=${record.averageMarks.toFixed(2)}, Grade=${record.letterGrade}`
        );
        res.status(201).json({ student: record });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Validation failed.' });
      }
    }
  );

  app.put(
    '/api/students/:id',
    requireAuth,
    requireRoles('ADMIN', 'INSTRUCTOR'),
    (req: AuthenticatedRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || !studentsById.has(targetId)) {
          res.status(404).json({ error: 'Student record not found.' });
          return;
        }
        const { fullName, subjectMarks } = validateStudentInput(
          targetId,
          req.body?.fullName,
          req.body?.subjectMarks
        );
        const updated = buildStudentRecord(targetId, fullName, subjectMarks, req.user!.username);
        studentsById.set(targetId, updated);
        addAudit(
          req.user!.username,
          req.user!.role,
          'UPDATE_STUDENT',
          'SUCCESS',
          `ID=${targetId}, Avg=${updated.averageMarks.toFixed(2)}, Grade=${updated.letterGrade}`
        );
        res.json({ student: updated });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Validation failed.' });
      }
    }
  );

  app.delete(
    '/api/students/:id',
    requireAuth,
    requireRoles('ADMIN', 'INSTRUCTOR'),
    (req: AuthenticatedRequest, res) => {
      const targetId = Number(req.params.id);
      if (!Number.isInteger(targetId) || !studentsById.has(targetId)) {
        res.status(404).json({ error: 'Student record not found.' });
        return;
      }
      studentsById.delete(targetId);
      addAudit(req.user!.username, req.user!.role, 'DELETE_STUDENT', 'SUCCESS', `Removed ID=${targetId}`);
      res.json({ ok: true });
    }
  );

  // Safe RFC-4180 CSV export with formula-injection neutralization
  app.get('/api/students/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const all = Array.from(studentsById.values()).sort((a, b) => a.studentId - b.studentId);
    const lines = [
      'Student ID,Full Name,Subjects,Total Marks,Average Marks,Letter Grade,Updated By',
    ];
    for (const s of all) {
      lines.push(
        [
          escapeCsvCell(String(s.studentId)),
          escapeCsvCell(s.fullName),
          escapeCsvCell(String(s.subjectMarks.length)),
          escapeCsvCell(s.totalMarks.toFixed(2)),
          escapeCsvCell(s.averageMarks.toFixed(2)),
          escapeCsvCell(s.letterGrade),
          escapeCsvCell(s.updatedBy),
        ].join(',')
      );
    }
    addAudit(
      req.user!.username,
      req.user!.role,
      'EXPORT_CSV',
      'SUCCESS',
      `Exported ${all.length} sanitized rows`
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="student-grades-report.csv"');
    res.send(lines.join('\n'));
  });

  // Security Audit Log (Admin & Instructor)
  app.get(
    '/api/audit',
    requireAuth,
    requireRoles('ADMIN', 'INSTRUCTOR'),
    (_req, res) => {
      res.json({ entries: auditLog });
    }
  );

  // Serve hardened Java source files safely via strict allowlist + path confinement
  app.get('/api/java-files', (_req, res) => {
    const files: Array<{ name: string; content: string; lines: number }> = [];
    for (const fileName of ALLOWED_JAVA_FILES) {
      const resolved = path.resolve(JAVA_DIR, fileName);
      if (!resolved.startsWith(JAVA_DIR + path.sep)) {
        continue;
      }
      if (fs.existsSync(resolved)) {
        const content = fs.readFileSync(resolved, 'utf8');
        files.push({
          name: fileName,
          content,
          lines: content.split('\n').length,
        });
      }
    }
    res.json({ files });
  });

  // Vite dev middleware or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Grade Registry listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
