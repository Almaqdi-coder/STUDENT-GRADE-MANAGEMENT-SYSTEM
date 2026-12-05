import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Thread-safe service managing student grade records, RBAC enforcement,
 * duplicate ID prevention, and aggregate class analytics.
 */
public final class GradeService {
    public record ClassSummary(
            int totalStudents,
            double classAverage,
            double highestAverage,
            double lowestAverage,
            Map<String, Integer> gradeDistribution) {}

    private final Map<Integer, Student> studentsById = new LinkedHashMap<>();
    private final AuthService authService;
    private final AuditLogger auditLogger;

    public GradeService(AuthService authService, AuditLogger auditLogger) {
        this.authService = authService;
        this.auditLogger = auditLogger;
    }

    public synchronized Student addOrUpdateStudent(
            int studentId, String fullName, List<Double> marks, boolean allowOverwrite) {
        AuthService.UserSession session = authService.requireActiveSession();
        if (!session.canWriteGrades()) {
            auditLogger.log(
                    session.username(),
                    session.role().name(),
                    "WRITE_STUDENT",
                    "DENIED",
                    "Viewer attempted to modify student ID " + studentId);
            throw new SecurityException("Read-only accounts cannot add or modify grade records.");
        }

        if (!allowOverwrite && studentsById.containsKey(studentId)) {
            throw new IllegalArgumentException(
                    "Student ID " + studentId + " already exists. Select Edit to update an existing record.");
        }

        Student student = new Student(studentId, fullName, marks, session.username(), Instant.now());
        boolean existed = studentsById.containsKey(studentId);
        studentsById.put(studentId, student);

        auditLogger.log(
                session.username(),
                session.role().name(),
                existed ? "UPDATE_STUDENT" : "ADD_STUDENT",
                "SUCCESS",
                "ID=" + studentId + ", avg=" + String.format("%.2f", student.getAverageMarks()));
        return student;
    }

    public synchronized boolean deleteStudent(int studentId) {
        AuthService.UserSession session = authService.requireActiveSession();
        if (!session.canWriteGrades()) {
            auditLogger.log(
                    session.username(),
                    session.role().name(),
                    "DELETE_STUDENT",
                    "DENIED",
                    "Unauthorized delete attempt for ID " + studentId);
            throw new SecurityException("Read-only accounts cannot delete grade records.");
        }

        Student removed = studentsById.remove(studentId);
        if (removed != null) {
            auditLogger.log(
                    session.username(),
                    session.role().name(),
                    "DELETE_STUDENT",
                    "SUCCESS",
                    "Deleted student ID=" + studentId);
            return true;
        }
        return false;
    }

    public synchronized List<Student> listStudents(String searchQuery) {
        authService.requireActiveSession();
        String query = searchQuery == null ? "" : searchQuery.trim().toLowerCase();

        List<Student> result = new ArrayList<>();
        for (Student s : studentsById.values()) {
            if (query.isEmpty()
                    || String.valueOf(s.getStudentId()).contains(query)
                    || s.getFullName().toLowerCase().contains(query)
                    || s.getLetterGrade().equalsIgnoreCase(query)) {
                result.add(s);
            }
        }
        result.sort(Comparator.comparingInt(Student::getStudentId));
        return result;
    }

    public synchronized ClassSummary getSummary() {
        authService.requireActiveSession();
        Map<String, Integer> dist = new LinkedHashMap<>();
        dist.put("A", 0);
        dist.put("B", 0);
        dist.put("C", 0);
        dist.put("D", 0);
        dist.put("F", 0);

        if (studentsById.isEmpty()) {
            return new ClassSummary(0, 0.0, 0.0, 0.0, dist);
        }

        double sumAvg = 0.0;
        double maxAvg = Double.NEGATIVE_INFINITY;
        double minAvg = Double.POSITIVE_INFINITY;

        for (Student s : studentsById.values()) {
            double avg = s.getAverageMarks();
            sumAvg += avg;
            if (avg > maxAvg) maxAvg = avg;
            if (avg < minAvg) minAvg = avg;
            dist.computeIfPresent(s.getLetterGrade(), (k, v) -> v + 1);
        }

        return new ClassSummary(
                studentsById.size(),
                sumAvg / studentsById.size(),
                maxAvg,
                minAvg,
                dist);
    }
}
