# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing Authentication & Access Control | `java/AuthService.java`, `server.ts` | 15, 290 | Original `project.java` allowed unrestricted access to read or overwrite student marks with no sign-in or roles. | High | Fixed | Added `PBKDF2WithHmacSHA256` / `scrypt` salted hashing, constant-time verification, first-run Admin claim, brute-force lockout, and `ADMIN`/`INSTRUCTOR`/`VIEWER` role enforcement. |
| Unchecked Array Bounds & Crash on Bad Input | `java/InputValidator.java`, `server.ts` | 24, 159 | Original `scan.nextInt()`/`nextFloat()` crashed on non-numeric input, and exceeding 10 subjects or 100 students caused out-of-bounds crashes. | High | Fixed | Replaced fixed arrays with dynamic collections and added strict allowlist validation for IDs (`1–999999`), names, subject counts (`1–15`), and finite marks (`0–100`). |
| Division by Zero & Duplicate Student IDs | `java/Student.java`, `java/GradeService.java`, `server.ts` | 18, 42, 367 | Entering `0` subjects caused `NaN` averages, and duplicate student IDs silently collided. | Medium | Fixed | Enforced at least 1 subject mark (`1–15`) and blocked duplicate IDs on creation. |
| Spreadsheet Formula Injection in Exports | `java/CsvExporter.java`, `server.ts` | 38, 250 | Student names or fields starting with `=`, `+`, `-`, or `@` could execute formulas when opened in spreadsheet software. | Medium | Fixed | Prefixed leading formula trigger characters with a single quote (`'`) and applied RFC-4180 CSV quoting. |
| Path Traversal in File Operations | `java/CsvExporter.java`, `server.ts` | 19, 439 | Unconstrained file names in export or source-reading paths could escape the intended directory. | High | Fixed | Normalized paths, stripped unsafe filename characters, and enforced strict base-directory boundary checks plus an explicit filename allowlist. |
| Log Forging via Newlines | `java/AuditLogger.java`, `server.ts` | 53, 84 | Raw user strings written to audit logs could inject fake log lines using `\r` or `\n`. | Low | Fixed | Stripped carriage returns, newlines, pipe delimiters, and ASCII control characters from all audit fields. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Password Storage & Secrets | `java/AuthService.java`, `server.ts` | Passwords are salted per user with cryptographic randomness and hashed with PBKDF2 (`120,000` iterations) in Java and `scrypt` in Node.js; `ADMIN_PASSCODE` and `SESSION_SECRET` stay strictly on the server. |
| Session Handling | `server.ts`, `src/App.tsx` | Signed HMAC-SHA256 tokens are held strictly in React state memory and sent via `Authorization: Bearer` headers, never stored in `localStorage` or `sessionStorage`. |
| Role-Based Access Control | `java/GradeService.java`, `server.ts` | Server routes and Java service methods verify active sessions and require `ADMIN` or `INSTRUCTOR` privileges before creating, editing, or deleting student records. |
| Input Validation | `java/InputValidator.java`, `server.ts` | Rejects `NaN`/`Infinity`, out-of-range scores, malformed IDs, and disallowed name characters before data reaches storage. |

## PoC Verification

### Unauthenticated Access & Role Escalation Prevention

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Sign-In & Role Enforcement |
| Impact | High |
| Affected File | `server.ts:218-246`, `java/GradeService.java:25-35` |
| Test Scenario | `POST /api/students` sent without a Bearer token, or sent with a `VIEWER` token. |

#### How It Was Fixed
Protected grade mutation routes run through `requireAuth` and `requireRoles('ADMIN', 'INSTRUCTOR')` middleware before reaching `validateStudentInput`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/students` (`server.ts:357`) | Enters `requireAuth` |
| 2 | `requireAuth` (`server.ts:218`) checks `Authorization: Bearer` and verifies HMAC signature with `crypto.timingSafeEqual` | Missing/invalid token returns HTTP `401` |
| 3 | `requireRoles('ADMIN', 'INSTRUCTOR')` (`server.ts:233`) checks `req.user.role` | `VIEWER` role is logged to `auditLog` and rejected with HTTP `403` |

#### Conclusion
**Fix Verified** - Unauthenticated callers and read-only `VIEWER` accounts cannot add, modify, or delete grade records.

---

### Spreadsheet Formula Injection & Path Traversal in Exports

#### Summary
| Field | Value |
|---|---|
| Issue Type | CSV Formula Injection & Directory Escape |
| Impact | High |
| Affected File | `java/CsvExporter.java:18-48`, `server.ts:250-258` |
| Test Scenario | Student name `=CMD\|'/C calc'!A0` exported to CSV, or export filename `../../etc/passwd` passed to `CsvExporter.exportReport`. |

#### How It Was Fixed
`CsvExporter.sanitizeFileName` strips non-alphanumeric path characters and `targetPath.startsWith(normalizedRoot)` verifies directory confinement; `escapeCsvCell` prefixes leading `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Filename `../../etc/passwd` enters `CsvExporter.exportReport` (`java/CsvExporter.java:13`) | Normalized via `sanitizeFileName` to `.._.._etc_passwd.csv` |
| 2 | `targetPath.startsWith(normalizedRoot)` and `normalizedRoot.equals(targetPath.getParent())` execute (`java/CsvExporter.java:21`) | Path stays confined inside `exports/` |
| 3 | Student name `=CMD...` enters `escapeCsvCell` (`java/CsvExporter.java:36`, `server.ts:250`) | Prefixed with `'` and quoted so spreadsheets render literal text |

#### Conclusion
**Fix Verified** - Exported filenames cannot escape the target directory and spreadsheet cells cannot execute injected formulas.
