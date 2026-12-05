import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/**
 * RFC-4180 CSV exporter with spreadsheet formula-injection neutralization
 * and strict path confinement inside the designated exports directory.
 */
public final class CsvExporter {
    private CsvExporter() {}

    public static Path exportReport(Path exportRoot, String requestedFileName, List<Student> students)
            throws IOException {
        Path normalizedRoot = exportRoot.toAbsolutePath().normalize();
        Files.createDirectories(normalizedRoot);

        String safeName = sanitizeFileName(requestedFileName);
        Path targetPath = normalizedRoot.resolve(safeName).normalize();
        if (!targetPath.startsWith(normalizedRoot) || !normalizedRoot.equals(targetPath.getParent())) {
            throw new SecurityException("Blocked path traversal attempt in export file name.");
        }

        StringBuilder sb = new StringBuilder();
        sb.append("Student ID,Full Name,Subjects,Total Marks,Average Marks,Letter Grade,Updated By\n");
        for (Student s : students) {
            sb.append(escapeCsvCell(String.valueOf(s.getStudentId()))).append(',');
            sb.append(escapeCsvCell(s.getFullName())).append(',');
            sb.append(escapeCsvCell(String.valueOf(s.getSubjectCount()))).append(',');
            sb.append(escapeCsvCell(String.format("%.2f", s.getTotalMarks()))).append(',');
            sb.append(escapeCsvCell(String.format("%.2f", s.getAverageMarks()))).append(',');
            sb.append(escapeCsvCell(s.getLetterGrade())).append(',');
            sb.append(escapeCsvCell(s.getUpdatedBy())).append('\n');
        }

        Files.writeString(targetPath, sb.toString(), StandardCharsets.UTF_8);
        return targetPath;
    }

    /**
     * Neutralizes Excel/LibreOffice formula injection (=, +, -, @, tab, CR)
     * and quotes special CSV characters safely.
     */
    public static String escapeCsvCell(String raw) {
        String value = raw == null ? "" : raw;
        if (!value.isEmpty()) {
            char first = value.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@'
                    || first == '\t' || first == '\r') {
                value = "'" + value;
            }
        }
        boolean needsQuotes = value.contains(",") || value.contains("\"")
                || value.contains("\n") || value.contains("\r");
        if (needsQuotes) {
            value = "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    private static String sanitizeFileName(String raw) {
        String cleaned = InputValidator.sanitizeText(raw)
                .replaceAll("[^a-zA-Z0-9._-]", "_");
        if (cleaned.isEmpty() || cleaned.equals(".") || cleaned.equals("..")) {
            cleaned = "grade_report";
        }
        if (!cleaned.toLowerCase().endsWith(".csv")) {
            cleaned += ".csv";
        }
        return cleaned;
    }
}
