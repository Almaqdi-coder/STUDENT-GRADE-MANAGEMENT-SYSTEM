import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Strict allowlist input validation and sanitization for all user-supplied student,
 * grade, and credential fields. Prevents buffer/array overflows, division by zero,
 * NaN/Infinity values, and control-character injection.
 */
public final class InputValidator {
    public static final int MIN_STUDENT_ID = 1;
    public static final int MAX_STUDENT_ID = 999_999;
    public static final int MIN_SUBJECTS = 1;
    public static final int MAX_SUBJECTS = 15;
    public static final double MIN_MARK = 0.0;
    public static final double MAX_MARK = 100.0;

    private static final Pattern SAFE_NAME_PATTERN =
            Pattern.compile("^[A-Za-z][A-Za-z .'\\-]{1,59}$");
    private static final Pattern USERNAME_PATTERN =
            Pattern.compile("^[a-zA-Z0-9._-]{3,32}$");

    private InputValidator() {}

    public static String sanitizeText(String raw) {
        if (raw == null) {
            return "";
        }
        // Strip ASCII control chars and normalize whitespace
        return raw.replaceAll("[\\p{Cntrl}]", "").trim().replaceAll("\\s+", " ");
    }

    public static int parseStudentId(String raw) {
        String cleaned = sanitizeText(raw);
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Student ID is required.");
        }
        try {
            int id = Integer.parseInt(cleaned);
            if (id < MIN_STUDENT_ID || id > MAX_STUDENT_ID) {
                throw new IllegalArgumentException(
                        "Student ID must be between " + MIN_STUDENT_ID + " and " + MAX_STUDENT_ID + ".");
            }
            return id;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Student ID must be a valid whole number.");
        }
    }

    public static String validateStudentName(String raw) {
        String cleaned = sanitizeText(raw);
        if (!SAFE_NAME_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException(
                    "Name must be 2-60 characters and contain only letters, spaces, periods, hyphens, or apostrophes.");
        }
        return cleaned;
    }

    public static int parseSubjectCount(String raw) {
        String cleaned = sanitizeText(raw);
        try {
            int count = Integer.parseInt(cleaned);
            if (count < MIN_SUBJECTS || count > MAX_SUBJECTS) {
                throw new IllegalArgumentException(
                        "Subject count must be between " + MIN_SUBJECTS + " and " + MAX_SUBJECTS + ".");
            }
            return count;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Subject count must be a whole number.");
        }
    }

    public static double parseMark(String raw, int subjectNumber) {
        String cleaned = sanitizeText(raw);
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Subject " + subjectNumber + " mark is required.");
        }
        try {
            double value = Double.parseDouble(cleaned);
            if (!Double.isFinite(value) || value < MIN_MARK || value > MAX_MARK) {
                throw new IllegalArgumentException(
                        "Subject " + subjectNumber + " mark must be a finite number between 0 and 100.");
            }
            return Math.round(value * 100.0) / 100.0;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException(
                    "Subject " + subjectNumber + " mark must be a valid decimal number.");
        }
    }

    public static List<Double> parseMarkList(List<String> rawMarks) {
        if (rawMarks == null || rawMarks.size() < MIN_SUBJECTS || rawMarks.size() > MAX_SUBJECTS) {
            throw new IllegalArgumentException(
                    "Provide between " + MIN_SUBJECTS + " and " + MAX_SUBJECTS + " subject marks.");
        }
        List<Double> parsed = new ArrayList<>(rawMarks.size());
        for (int i = 0; i < rawMarks.size(); i++) {
            parsed.add(parseMark(rawMarks.get(i), i + 1));
        }
        return parsed;
    }

    public static String validateUsername(String raw) {
        String cleaned = sanitizeText(raw);
        if (!USERNAME_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException(
                    "Username must be 3-32 characters (letters, digits, '.', '_', '-').");
        }
        return cleaned.toLowerCase();
    }

    public static void validatePasswordStrength(char[] password) {
        if (password == null || password.length < 10) {
            throw new IllegalArgumentException("Password must be at least 10 characters long.");
        }
        boolean hasUpper = false;
        boolean hasLower = false;
        boolean hasDigit = false;
        for (char c : password) {
            if (Character.isUpperCase(c)) hasUpper = true;
            else if (Character.isLowerCase(c)) hasLower = true;
            else if (Character.isDigit(c)) hasDigit = true;
        }
        if (!hasUpper || !hasLower || !hasDigit) {
            throw new IllegalArgumentException(
                    "Password must include uppercase, lowercase, and numeric characters.");
        }
    }
}
