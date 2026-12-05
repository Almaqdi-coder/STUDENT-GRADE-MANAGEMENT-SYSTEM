import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Secure authentication and role-based access control service.
 * - Uses PBKDF2WithHmacSHA256 with 120,000 iterations and per-user 16-byte random salt.
 * - Compares password hashes using MessageDigest.isEqual (constant time).
 * - Requires first-run Admin setup instead of shipping hardcoded default credentials.
 * - Enforces brute-force lockout and automatic idle session expiration.
 */
public final class AuthService {
    public enum Role {
        ADMIN,
        INSTRUCTOR,
        VIEWER
    }

    public record UserSession(String username, Role role, Instant authenticatedAt, Instant lastActivityAt) {
        public boolean canWriteGrades() {
            return role == Role.ADMIN || role == Role.INSTRUCTOR;
        }

        public boolean canManageUsers() {
            return role == Role.ADMIN;
        }
    }

    private record StoredUser(String username, Role role, byte[] salt, byte[] hash) {}

    private static final int ITERATIONS = 120_000;
    private static final int KEY_LENGTH_BITS = 256;
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final Duration LOCKOUT_DURATION = Duration.ofMinutes(5);
    private static final Duration SESSION_IDLE_TIMEOUT = Duration.ofMinutes(15);

    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, StoredUser> users = new ConcurrentHashMap<>();
    private final Map<String, Integer> failedAttempts = new ConcurrentHashMap<>();
    private final Map<String, Instant> lockedUntil = new ConcurrentHashMap<>();
    private final AuditLogger auditLogger;

    private UserSession activeSession;

    public AuthService(AuditLogger auditLogger) {
        this.auditLogger = auditLogger;
    }

    public synchronized boolean isFirstRunSetupRequired() {
        return users.isEmpty();
    }

    public synchronized UserSession claimInitialAdmin(String rawUsername, char[] password) {
        if (!users.isEmpty()) {
            throw new IllegalStateException("Initial administrator account has already been claimed.");
        }
        String username = InputValidator.validateUsername(rawUsername);
        InputValidator.validatePasswordStrength(password);

        byte[] salt = generateSalt();
        byte[] hash = pbkdf2(password, salt);
        Arrays.fill(password, '\0');

        users.put(username, new StoredUser(username, Role.ADMIN, salt, hash));
        activeSession = new UserSession(username, Role.ADMIN, Instant.now(), Instant.now());
        auditLogger.log(username, Role.ADMIN.name(), "ADMIN_CLAIM", "SUCCESS", "Initial admin claimed");
        return activeSession;
    }

    public synchronized void createUser(String rawUsername, char[] password, Role role) {
        UserSession current = requireActiveSession();
        if (!current.canManageUsers()) {
            auditLogger.log(current.username(), current.role().name(), "CREATE_USER", "DENIED", "Insufficient role");
            throw new SecurityException("Only administrators can create user accounts.");
        }
        String username = InputValidator.validateUsername(rawUsername);
        if (users.containsKey(username)) {
            throw new IllegalArgumentException("Username already exists.");
        }
        InputValidator.validatePasswordStrength(password);
        byte[] salt = generateSalt();
        byte[] hash = pbkdf2(password, salt);
        Arrays.fill(password, '\0');

        users.put(username, new StoredUser(username, role, salt, hash));
        auditLogger.log(current.username(), current.role().name(), "CREATE_USER", "SUCCESS", "Created " + username + " (" + role + ")");
    }

    public synchronized UserSession login(String rawUsername, char[] password) {
        if (users.isEmpty()) {
            throw new IllegalStateException("Complete first-run administrator setup before signing in.");
        }
        String username = InputValidator.validateUsername(rawUsername);

        Instant lockExpiry = lockedUntil.get(username);
        if (lockExpiry != null && Instant.now().isBefore(lockExpiry)) {
            auditLogger.log(username, "NONE", "LOGIN", "LOCKED", "Account temporarily locked");
            throw new SecurityException("Account temporarily locked due to repeated failed attempts. Try again later.");
        }

        StoredUser user = users.get(username);
        boolean valid = false;
        if (user != null && password != null) {
            byte[] candidate = pbkdf2(password, user.salt());
            valid = MessageDigest.isEqual(candidate, user.hash());
            Arrays.fill(candidate, (byte) 0);
        } else if (password != null) {
            // Constant-work mitigation against username enumeration timing
            pbkdf2(password, new byte[16]);
        }
        if (password != null) {
            Arrays.fill(password, '\0');
        }

        if (!valid) {
            int failures = failedAttempts.getOrDefault(username, 0) + 1;
            failedAttempts.put(username, failures);
            if (failures >= MAX_FAILED_ATTEMPTS) {
                lockedUntil.put(username, Instant.now().plus(LOCKOUT_DURATION));
                failedAttempts.remove(username);
            }
            auditLogger.log(username, "NONE", "LOGIN", "FAILED", "Invalid credentials");
            throw new SecurityException("Invalid username or password.");
        }

        failedAttempts.remove(username);
        lockedUntil.remove(username);
        activeSession = new UserSession(user.username(), user.role(), Instant.now(), Instant.now());
        auditLogger.log(user.username(), user.role().name(), "LOGIN", "SUCCESS", "Session started");
        return activeSession;
    }

    public synchronized UserSession requireActiveSession() {
        if (activeSession == null) {
            throw new SecurityException("Authentication required.");
        }
        if (Duration.between(activeSession.lastActivityAt(), Instant.now()).compareTo(SESSION_IDLE_TIMEOUT) > 0) {
            String user = activeSession.username();
            String role = activeSession.role().name();
            activeSession = null;
            auditLogger.log(user, role, "SESSION_TIMEOUT", "EXPIRED", "Session locked after inactivity");
            throw new SecurityException("Session expired due to inactivity. Please sign in again.");
        }
        activeSession = new UserSession(
                activeSession.username(),
                activeSession.role(),
                activeSession.authenticatedAt(),
                Instant.now());
        return activeSession;
    }

    public synchronized void logout() {
        if (activeSession != null) {
            auditLogger.log(activeSession.username(), activeSession.role().name(), "LOGOUT", "SUCCESS", "Session ended");
            activeSession = null;
        }
    }

    private byte[] generateSalt() {
        byte[] salt = new byte[16];
        secureRandom.nextBytes(salt);
        return salt;
    }

    private static byte[] pbkdf2(char[] password, byte[] salt) {
        PBEKeySpec spec = new PBEKeySpec(password, salt, ITERATIONS, KEY_LENGTH_BITS);
        try {
            SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            return factory.generateSecret(spec).getEncoded();
        } catch (NoSuchAlgorithmException | InvalidKeySpecException e) {
            throw new IllegalStateException("PBKDF2WithHmacSHA256 unavailable", e);
        } finally {
            spec.clearPassword();
        }
    }

    public static String encodeBase64(byte[] bytes) {
        return Base64.getEncoder().encodeToString(bytes);
    }
}
