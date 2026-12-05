import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Thread-safe, append-only security and grade-mutation audit logger.
 * Strips newlines and control characters to prevent log forging.
 */
public final class AuditLogger {
    public record AuditEntry(
            Instant timestamp,
            String actor,
            String role,
            String action,
            String outcome,
            String details) {}

    private static final DateTimeFormatter ISO_FORMAT =
            DateTimeFormatter.ISO_INSTANT.withZone(ZoneOffset.UTC);

    private final List<AuditEntry> entries = new ArrayList<>();
    private final Path logFile;

    public AuditLogger(Path dataDir) throws IOException {
        Files.createDirectories(dataDir);
        this.logFile = dataDir.resolve("audit.log").normalize();
        if (!this.logFile.startsWith(dataDir.toAbsolutePath().normalize())) {
            throw new SecurityException("Invalid audit log path.");
        }
    }

    public synchronized void log(
            String actor, String role, String action, String outcome, String details) {
        AuditEntry entry = new AuditEntry(
                Instant.now(),
                sanitizeLogField(actor),
                sanitizeLogField(role),
                sanitizeLogField(action),
                sanitizeLogField(outcome),
                sanitizeLogField(details));
        entries.add(0, entry);
        if (entries.size() > 500) {
            entries.remove(entries.size() - 1);
        }

        String line = String.format(
                "%s | actor=%s | role=%s | action=%s | outcome=%s | details=%s%n",
                ISO_FORMAT.format(entry.timestamp()),
                entry.actor(),
                entry.role(),
                entry.action(),
                entry.outcome(),
                entry.details());
        try {
            Files.writeString(
                    logFile,
                    line,
                    StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE,
                    StandardOpenOption.APPEND);
        } catch (IOException ignored) {
            // Keep in-memory audit log authoritative if disk write fails
        }
    }

    public synchronized List<AuditEntry> getRecentEntries() {
        return Collections.unmodifiableList(new ArrayList<>(entries));
    }

    private static String sanitizeLogField(String value) {
        if (value == null || value.isBlank()) {
            return "unknown";
        }
        // Prevent CRLF log injection
        return value.replaceAll("[\\r\\n\\p{Cntrl}|]", " ").trim();
    }
}
