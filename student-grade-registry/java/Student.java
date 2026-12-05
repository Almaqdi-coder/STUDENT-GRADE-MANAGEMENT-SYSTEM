import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.ArrayList;
import java.util.Objects;

/**
 * Immutable-view domain model representing a student and their validated subject marks.
 * Replaces unsafe parallel primitive arrays from the legacy implementation.
 */
public final class Student {
    private final int studentId;
    private final String fullName;
    private final List<Double> subjectMarks;
    private final double totalMarks;
    private final double averageMarks;
    private final String letterGrade;
    private final String updatedBy;
    private final Instant updatedAt;

    public Student(
            int studentId,
            String fullName,
            List<Double> subjectMarks,
            String updatedBy,
            Instant updatedAt) {
        if (subjectMarks == null || subjectMarks.isEmpty()) {
            throw new IllegalArgumentException("Student must have at least one subject mark.");
        }
        this.studentId = studentId;
        this.fullName = Objects.requireNonNull(fullName, "fullName");
        this.subjectMarks = Collections.unmodifiableList(new ArrayList<>(subjectMarks));

        double sum = 0.0;
        for (Double mark : this.subjectMarks) {
            if (mark == null || !Double.isFinite(mark)) {
                throw new IllegalArgumentException("Marks must be finite numbers.");
            }
            sum += mark;
        }
        this.totalMarks = sum;
        this.averageMarks = sum / this.subjectMarks.size();
        this.letterGrade = calculateLetterGrade(this.averageMarks);
        this.updatedBy = Objects.requireNonNull(updatedBy, "updatedBy");
        this.updatedAt = Objects.requireNonNull(updatedAt, "updatedAt");
    }

    public static String calculateLetterGrade(double score) {
        if (score >= 90.0) return "A";
        if (score >= 80.0) return "B";
        if (score >= 70.0) return "C";
        if (score >= 60.0) return "D";
        return "F";
    }

    public int getStudentId() {
        return studentId;
    }

    public String getFullName() {
        return fullName;
    }

    public List<Double> getSubjectMarks() {
        return subjectMarks;
    }

    public int getSubjectCount() {
        return subjectMarks.size();
    }

    public double getTotalMarks() {
        return totalMarks;
    }

    public double getAverageMarks() {
        return averageMarks;
    }

    public String getLetterGrade() {
        return letterGrade;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
