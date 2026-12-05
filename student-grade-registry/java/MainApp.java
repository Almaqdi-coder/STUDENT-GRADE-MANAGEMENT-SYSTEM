import javax.swing.*;
import javax.swing.border.EmptyBorder;
import javax.swing.border.LineBorder;
import javax.swing.table.DefaultTableModel;
import java.awt.*;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Modern Java Swing interface for the Student Grade Management System.
 * Replaces the single-file Scanner CLI with a structured desktop application
 * featuring role-based sign-in, first-run Admin setup, validated grade entry,
 * live class analytics, audit log inspection, and safe CSV report export.
 */
public final class MainApp extends JFrame {
    private static final Color BG_CANVAS = new Color(248, 250, 252);
    private static final Color BG_SURFACE = Color.WHITE;
    private static final Color BORDER_HAIRLINE = new Color(226, 232, 240);
    private static final Color TEXT_PRIMARY = new Color(15, 23, 42);
    private static final Color TEXT_MUTED = new Color(100, 116, 139);
    private static final Color ACCENT_NAVY = new Color(30, 58, 138);

    private final AuditLogger auditLogger;
    private final AuthService authService;
    private final GradeService gradeService;
    private final Path exportDir = Path.of("exports");

    private final CardLayout rootLayout = new CardLayout();
    private final JPanel rootContainer = new JPanel(rootLayout);

    private JLabel userBadgeLabel;
    private JLabel summaryStatsLabel;
    private DefaultTableModel studentTableModel;
    private DefaultTableModel auditTableModel;
    private JTextField searchField;
    private JTextField idField;
    private JTextField nameField;
    private JSpinner subjectCountSpinner;
    private JPanel marksFieldsPanel;
    private final List<JTextField> markInputs = new ArrayList<>();

    public MainApp() throws Exception {
        super("Student Grade Management System");
        Path dataDir = Path.of("data");
        this.auditLogger = new AuditLogger(dataDir);
        this.authService = new AuthService(auditLogger);
        this.gradeService = new GradeService(authService, auditLogger);

        setDefaultCloseOperation(WindowConstants.EXIT_ON_CLOSE);
        setMinimumSize(new Dimension(1120, 720));
        setLocationRelativeTo(null);

        rootContainer.add(buildAuthScreen(), "AUTH");
        rootContainer.add(buildWorkspaceScreen(), "WORKSPACE");
        setContentPane(rootContainer);

        rootLayout.show(rootContainer, "AUTH");
    }

    private JPanel buildAuthScreen() {
        JPanel outer = new JPanel(new GridBagLayout());
        outer.setBackground(BG_CANVAS);

        JPanel card = new JPanel();
        card.setLayout(new BoxLayout(card, BoxLayout.Y_AXIS));
        card.setBackground(BG_SURFACE);
        card.setBorder(BorderFactory.createCompoundBorder(
                new LineBorder(BORDER_HAIRLINE, 1),
                new EmptyBorder(32, 36, 32, 36)));
        card.setPreferredSize(new Dimension(440, 400));

        JLabel title = new JLabel(authService.isFirstRunSetupRequired()
                ? "Claim Administrator Account"
                : "Sign In to Grade Registry");
        title.setFont(new Font("SansSerif", Font.BOLD, 20));
        title.setForeground(TEXT_PRIMARY);
        title.setAlignmentX(Component.LEFT_ALIGNMENT);

        JLabel subtitle = new JLabel(authService.isFirstRunSetupRequired()
                ? "Create the initial administrator credentials (min 10 chars, mixed case + digit)."
                : "Authenticate with your institutional username and password.");
        subtitle.setFont(new Font("SansSerif", Font.PLAIN, 12));
        subtitle.setForeground(TEXT_MUTED);
        subtitle.setAlignmentX(Component.LEFT_ALIGNMENT);

        JTextField usernameField = new JTextField();
        usernameField.setMaximumSize(new Dimension(Integer.MAX_VALUE, 36));
        JPasswordField passwordField = new JPasswordField();
        passwordField.setMaximumSize(new Dimension(Integer.MAX_VALUE, 36));
        JLabel errorLabel = new JLabel(" ");
        errorLabel.setForeground(new Color(220, 38, 38));
        errorLabel.setFont(new Font("SansSerif", Font.PLAIN, 12));

        JButton submitBtn = new JButton(authService.isFirstRunSetupRequired()
                ? "Create Admin & Enter"
                : "Sign In");
        submitBtn.setBackground(ACCENT_NAVY);
        submitBtn.setForeground(Color.WHITE);
        submitBtn.setFocusPainted(false);
        submitBtn.setMaximumSize(new Dimension(Integer.MAX_VALUE, 38));

        submitBtn.addActionListener(e -> {
            try {
                char[] pw = passwordField.getPassword();
                AuthService.UserSession session = authService.isFirstRunSetupRequired()
                        ? authService.claimInitialAdmin(usernameField.getText(), pw)
                        : authService.login(usernameField.getText(), pw);
                passwordField.setText("");
                errorLabel.setText(" ");
                userBadgeLabel.setText(session.username() + " · " + session.role().name());
                refreshWorkspaceTables();
                rootLayout.show(rootContainer, "WORKSPACE");
            } catch (Exception ex) {
                errorLabel.setText(ex.getMessage());
            }
        });

        card.add(title);
        card.add(Box.createVerticalStrut(6));
        card.add(subtitle);
        card.add(Box.createVerticalStrut(20));
        card.add(new JLabel("Username"));
        card.add(Box.createVerticalStrut(4));
        card.add(usernameField);
        card.add(Box.createVerticalStrut(12));
        card.add(new JLabel("Password"));
        card.add(Box.createVerticalStrut(4));
        card.add(passwordField);
        card.add(Box.createVerticalStrut(10));
        card.add(errorLabel);
        card.add(Box.createVerticalStrut(12));
        card.add(submitBtn);

        outer.add(card);
        return outer;
    }

    private JPanel buildWorkspaceScreen() {
        JPanel workspace = new JPanel(new BorderLayout());
        workspace.setBackground(BG_CANVAS);

        // Top Bar
        JPanel topBar = new JPanel(new BorderLayout());
        topBar.setBackground(BG_SURFACE);
        topBar.setBorder(BorderFactory.createCompoundBorder(
                BorderFactory.createMatteBorder(0, 0, 1, 0, BORDER_HAIRLINE),
                new EmptyBorder(14, 24, 14, 24)));

        JLabel brand = new JLabel("Academic Grade Registry");
        brand.setFont(new Font("SansSerif", Font.BOLD, 17));
        brand.setForeground(TEXT_PRIMARY);

        JPanel rightActions = new JPanel(new FlowLayout(FlowLayout.RIGHT, 12, 0));
        rightActions.setOpaque(false);
        userBadgeLabel = new JLabel("Signed out");
        userBadgeLabel.setForeground(TEXT_MUTED);
        JButton exportBtn = new JButton("Export Safe CSV");
        exportBtn.addActionListener(e -> handleExportCsv());
        JButton lockBtn = new JButton("Lock Session");
        lockBtn.addActionListener(e -> {
            authService.logout();
            rootContainer.add(buildAuthScreen(), "AUTH");
            rootLayout.show(rootContainer, "AUTH");
        });
        rightActions.add(userBadgeLabel);
        rightActions.add(exportBtn);
        rightActions.add(lockBtn);

        topBar.add(brand, BorderLayout.WEST);
        topBar.add(rightActions, BorderLayout.EAST);

        // Tabs for Gradebook, Entry, and Audit Log
        JTabbedPane tabs = new JTabbedPane();
        tabs.addTab("Gradebook & Summary", buildGradebookPanel());
        tabs.addTab("Record Student Marks", buildEntryPanel());
        tabs.addTab("Security Audit Log", buildAuditPanel());

        workspace.add(topBar, BorderLayout.NORTH);
        workspace.add(tabs, BorderLayout.CENTER);
        return workspace;
    }

    private JPanel buildGradebookPanel() {
        JPanel panel = new JPanel(new BorderLayout(16, 16));
        panel.setBackground(BG_CANVAS);
        panel.setBorder(new EmptyBorder(20, 24, 20, 24));

        JPanel headerRow = new JPanel(new BorderLayout(12, 0));
        headerRow.setOpaque(false);
        summaryStatsLabel = new JLabel("0 Students · Class Average: —");
        summaryStatsLabel.setFont(new Font("SansSerif", Font.BOLD, 14));
        summaryStatsLabel.setForeground(TEXT_PRIMARY);

        searchField = new JTextField(22);
        searchField.setToolTipText("Filter by Student ID, Name, or Letter Grade");
        JButton filterBtn = new JButton("Filter");
        filterBtn.addActionListener(e -> refreshWorkspaceTables());
        JButton deleteBtn = new JButton("Delete Selected");
        deleteBtn.addActionListener(e -> handleDeleteSelected());

        JPanel controls = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        controls.setOpaque(false);
        controls.add(searchField);
        controls.add(filterBtn);
        controls.add(deleteBtn);

        headerRow.add(summaryStatsLabel, BorderLayout.WEST);
        headerRow.add(controls, BorderLayout.EAST);

        studentTableModel = new DefaultTableModel(
                new String[]{"Student ID", "Full Name", "Subjects", "Total Marks", "Average", "Grade", "Updated By"}, 0) {
            @Override
            public boolean isCellEditable(int row, int col) {
                return false;
            }
        };
        JTable table = new JTable(studentTableModel);
        table.setRowHeight(34);
        table.setFont(new Font("Monospaced", Font.PLAIN, 13));

        panel.add(headerRow, BorderLayout.NORTH);
        panel.add(new JScrollPane(table), BorderLayout.CENTER);
        return panel;
    }

    private JPanel buildEntryPanel() {
        JPanel panel = new JPanel(new BorderLayout(16, 16));
        panel.setBackground(BG_CANVAS);
        panel.setBorder(new EmptyBorder(24, 24, 24, 24));

        JPanel form = new JPanel(new GridLayout(0, 2, 12, 12));
        form.setBackground(BG_SURFACE);
        form.setBorder(BorderFactory.createCompoundBorder(
                new LineBorder(BORDER_HAIRLINE, 1),
                new EmptyBorder(20, 20, 20, 20)));

        idField = new JTextField();
        nameField = new JTextField();
        subjectCountSpinner = new JSpinner(new SpinnerNumberModel(3, InputValidator.MIN_SUBJECTS, InputValidator.MAX_SUBJECTS, 1));
        marksFieldsPanel = new JPanel(new GridLayout(0, 3, 8, 8));
        marksFieldsPanel.setOpaque(false);

        subjectCountSpinner.addChangeListener(e -> rebuildMarkInputs((Integer) subjectCountSpinner.getValue()));
        rebuildMarkInputs(3);

        form.add(new JLabel("Student ID (1 - 999999):"));
        form.add(idField);
        form.add(new JLabel("Student Full Name:"));
        form.add(nameField);
        form.add(new JLabel("Number of Subjects (1 - 15):"));
        form.add(subjectCountSpinner);

        JButton saveBtn = new JButton("Validate & Save Student Record");
        saveBtn.setBackground(ACCENT_NAVY);
        saveBtn.setForeground(Color.WHITE);
        saveBtn.addActionListener(e -> handleSaveStudent());

        panel.add(form, BorderLayout.NORTH);
        panel.add(new JScrollPane(marksFieldsPanel), BorderLayout.CENTER);
        panel.add(saveBtn, BorderLayout.SOUTH);
        return panel;
    }

    private void rebuildMarkInputs(int count) {
        marksFieldsPanel.removeAll();
        markInputs.clear();
        for (int i = 0; i < count; i++) {
            JTextField field = new JTextField();
            field.setBorder(BorderFactory.createTitledBorder("Subject " + (i + 1) + " (0 - 100)"));
            markInputs.add(field);
            marksFieldsPanel.add(field);
        }
        marksFieldsPanel.revalidate();
        marksFieldsPanel.repaint();
    }

    private JPanel buildAuditPanel() {
        JPanel panel = new JPanel(new BorderLayout());
        panel.setBackground(BG_CANVAS);
        panel.setBorder(new EmptyBorder(20, 24, 20, 24));
        auditTableModel = new DefaultTableModel(
                new String[]{"Timestamp (UTC)", "Actor", "Role", "Action", "Outcome", "Details"}, 0) {
            @Override
            public boolean isCellEditable(int row, int col) {
                return false;
            }
        };
        JTable auditTable = new JTable(auditTableModel);
        auditTable.setRowHeight(30);
        panel.add(new JScrollPane(auditTable), BorderLayout.CENTER);
        return panel;
    }

    private void handleSaveStudent() {
        try {
            int studentId = InputValidator.parseStudentId(idField.getText());
            String fullName = InputValidator.validateStudentName(nameField.getText());
            List<String> rawMarks = new ArrayList<>();
            for (JTextField f : markInputs) {
                rawMarks.add(f.getText());
            }
            List<Double> parsedMarks = InputValidator.parseMarkList(rawMarks);
            Student saved = gradeService.addOrUpdateStudent(studentId, fullName, parsedMarks, false);
            refreshWorkspaceTables();
            JOptionPane.showMessageDialog(
                    this,
                    String.format("Saved %s (Avg: %.2f, Grade: %s)",
                            saved.getFullName(), saved.getAverageMarks(), saved.getLetterGrade()),
                    "Record Saved",
                    JOptionPane.INFORMATION_MESSAGE);
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this, ex.getMessage(), "Validation / Security Error", JOptionPane.ERROR_MESSAGE);
        }
    }

    private void handleDeleteSelected() {
        String rawId = JOptionPane.showInputDialog(this, "Enter Student ID to remove:");
        if (rawId == null) return;
        try {
            int id = InputValidator.parseStudentId(rawId);
            boolean deleted = gradeService.deleteStudent(id);
            refreshWorkspaceTables();
            if (!deleted) {
                JOptionPane.showMessageDialog(this, "No record found for Student ID " + id);
            }
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this, ex.getMessage(), "Security Error", JOptionPane.ERROR_MESSAGE);
        }
    }

    private void handleExportCsv() {
        try {
            List<Student> students = gradeService.listStudents("");
            Path out = CsvExporter.exportReport(exportDir, "student_grades_report.csv", students);
            AuthService.UserSession session = authService.requireActiveSession();
            auditLogger.log(session.username(), session.role().name(), "EXPORT_CSV", "SUCCESS", out.getFileName().toString());
            refreshWorkspaceTables();
            JOptionPane.showMessageDialog(this, "Safe CSV report exported to: " + out.toAbsolutePath());
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this, ex.getMessage(), "Export Error", JOptionPane.ERROR_MESSAGE);
        }
    }

    private void refreshWorkspaceTables() {
        try {
            List<Student> students = gradeService.listStudents(searchField != null ? searchField.getText() : "");
            studentTableModel.setRowCount(0);
            for (Student s : students) {
                studentTableModel.addRow(new Object[]{
                        s.getStudentId(),
                        s.getFullName(),
                        s.getSubjectCount(),
                        String.format("%.2f", s.getTotalMarks()),
                        String.format("%.2f", s.getAverageMarks()),
                        s.getLetterGrade(),
                        s.getUpdatedBy()
                });
            }

            GradeService.ClassSummary summary = gradeService.getSummary();
            summaryStatsLabel.setText(String.format(
                    "%d Students · Class Average: %.2f · High: %.2f · Low: %.2f",
                    summary.totalStudents(),
                    summary.classAverage(),
                    summary.totalStudents() == 0 ? 0.0 : summary.highestAverage(),
                    summary.totalStudents() == 0 ? 0.0 : summary.lowestAverage()));

            auditTableModel.setRowCount(0);
            for (AuditLogger.AuditEntry entry : auditLogger.getRecentEntries()) {
                auditTableModel.addRow(new Object[]{
                        entry.timestamp().toString(),
                        entry.actor(),
                        entry.role(),
                        entry.action(),
                        entry.outcome(),
                        entry.details()
                });
            }
        } catch (SecurityException ex) {
            rootLayout.show(rootContainer, "AUTH");
        }
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> {
            try {
                UIManager.setLookAndFeel(UIManager.getSystemLookAndFeelClassName());
                new MainApp().setVisible(true);
            } catch (Exception e) {
                e.printStackTrace();
            }
        });
    }
}
