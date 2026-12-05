export type Role = 'ADMIN' | 'INSTRUCTOR' | 'VIEWER';

export interface AuthUser {
  username: string;
  role: Role;
}

export interface StudentRecord {
  studentId: number;
  fullName: string;
  subjectMarks: number[];
  totalMarks: number;
  averageMarks: number;
  letterGrade: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ClassSummary {
  totalStudents: number;
  classAverage: number;
  highestAverage: number;
  lowestAverage: number;
  gradeDistribution: Record<string, number>;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  outcome: string;
  details: string;
}

export interface ManagedUser {
  username: string;
  role: Role;
  createdAt: string;
}

export interface JavaFileItem {
  name: string;
  content: string;
  lines: number;
}
