# Student Grade Management System (Hardened Java Edition)

Upgraded Java implementation of [STUDENT-GRADE-MANAGEMENT-SYSTEM](https://github.com/Almaqdi-coder/STUDENT-GRADE-MANAGEMENT-SYSTEM.git), replacing the legacy single-file `Scanner` console app (`project.java`) with a modular Java 17+ Swing desktop application and security layer.

## Architecture

- `MainApp.java` — Java Swing desktop UI with first-run Administrator claim, sign-in view, filterable Gradebook table, validated grade entry form, and security audit log viewer.
- `AuthService.java` — `PBKDF2WithHmacSHA256` (120,000 iterations + 16-byte `SecureRandom` salt), `MessageDigest.isEqual` constant-time digest verification, brute-force lockout, idle session expiration, and RBAC (`ADMIN`, `INSTRUCTOR`, `VIEWER`).
- `InputValidator.java` — Allowlist validation for names, bounded IDs (`1–999999`), subject counts (`1–15`), finite decimal marks (`0–100`), and password complexity.
- `GradeService.java` — Thread-safe grade management with duplicate ID protection and class analytics.
- `CsvExporter.java` — RFC-4180 CSV export with formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) and path confinement.
- `AuditLogger.java` — Append-only audit trail with CRLF log-injection sanitization.
- `Student.java` — Encapsulated domain record replacing parallel arrays.

## Compile & Run (JDK 17+)

```bash
javac -d out java/*.java
java -cp out MainApp
```
