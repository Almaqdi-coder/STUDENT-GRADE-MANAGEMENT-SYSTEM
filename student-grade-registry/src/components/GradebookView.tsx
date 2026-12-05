import React, { useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Eye } from 'lucide-react';
import { ClassSummary, Role, StudentRecord } from '../types';

interface GradebookViewProps {
  students: StudentRecord[];
  summary: ClassSummary;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  userRole: Role;
  loading: boolean;
  onAddNew: () => void;
  onEditStudent: (student: StudentRecord) => void;
  onDeleteStudent: (studentId: number) => void;
  onExportCsv: () => void;
}

function getGradeDisplay(grade: string): { textClass: string; label: string } {
  switch (grade) {
    case 'A':
      return { textClass: 'text-emerald-700', label: 'A · Distinction' };
    case 'B':
      return { textClass: 'text-blue-700', label: 'B · Merit' };
    case 'C':
      return { textClass: 'text-slate-700', label: 'C · Pass' };
    case 'D':
      return { textClass: 'text-amber-700', label: 'D · Marginal' };
    default:
      return { textClass: 'text-red-700', label: 'F · Failing' };
  }
}

export const GradebookView: React.FC<GradebookViewProps> = ({
  students,
  summary,
  searchQuery,
  onSearchChange,
  userRole,
  loading,
  onAddNew,
  onEditStudent,
  onDeleteStudent,
  onExportCsv,
}) => {
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const canWrite = userRole === 'ADMIN' || userRole === 'INSTRUCTOR';

  const passingCount =
    (summary.gradeDistribution.A ?? 0) +
    (summary.gradeDistribution.B ?? 0) +
    (summary.gradeDistribution.C ?? 0) +
    (summary.gradeDistribution.D ?? 0);
  const passingRate =
    summary.totalStudents > 0
      ? Math.round((passingCount / summary.totalStudents) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* 4-Column Summary Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Enrolled Students</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.totalStudents}
          </p>
          <p className="mt-1 text-xs text-slate-500">Active validated records</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Class Average</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.totalStudents > 0 ? `${summary.classAverage.toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Mean across all subjects</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Score Range</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.totalStudents > 0
              ? `${summary.lowestAverage.toFixed(1)} – ${summary.highestAverage.toFixed(1)}`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Lowest to highest average</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Passing Rate (A–D)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900">
            {summary.totalStudents > 0 ? `${passingRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            A:{summary.gradeDistribution.A ?? 0} · B:{summary.gradeDistribution.B ?? 0} · C:{summary.gradeDistribution.C ?? 0} · D:{summary.gradeDistribution.D ?? 0} · F:{summary.gradeDistribution.F ?? 0}
          </p>
        </div>
      </div>

      {/* Main Gradebook Surface */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by ID, name, or grade (A–F)..."
              aria-label="Search students"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-blue-800"
            />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Safe CSV</span>
            </button>
            {canWrite && (
              <button
                type="button"
                onClick={onAddNew}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Student</span>
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-900">
              {searchQuery ? 'No matching student records found' : 'No student records recorded yet'}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {searchQuery
                ? 'Try clearing or adjusting your search query.'
                : 'Add a student record to calculate subject grades and class statistics.'}
            </p>
            {canWrite && !searchQuery && (
              <button
                type="button"
                onClick={onAddNew}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Record First Student</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Student ID</th>
                  <th className="py-3 px-5">Full Name</th>
                  <th className="py-3 px-5 text-right">Subjects</th>
                  <th className="py-3 px-5 text-right">Total Marks</th>
                  <th className="py-3 px-5 text-right">Average</th>
                  <th className="py-3 px-5">Standing</th>
                  <th className="py-3 px-5">Updated By</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {students.map((s) => {
                  const gradeInfo = getGradeDisplay(s.letterGrade);
                  return (
                    <tr
                      key={s.studentId}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-5 font-mono text-slate-900 font-medium">
                        {s.studentId}
                      </td>
                      <td className="py-3 px-5 font-medium text-slate-900">
                        {s.fullName}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-slate-600">
                        {s.subjectMarks.length}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-slate-700">
                        {s.totalMarks.toFixed(2)}
                      </td>
                      <td className="py-3 px-5 text-right font-mono font-semibold text-slate-900">
                        {s.averageMarks.toFixed(2)}%
                      </td>
                      <td className={`py-3 px-5 font-medium ${gradeInfo.textClass}`}>
                        {gradeInfo.label}
                      </td>
                      <td className="py-3 px-5 text-slate-500 text-xs">
                        {s.updatedBy}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(s)}
                            title="View subject breakdown"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditStudent(s)}
                                title="Edit student marks"
                                className="p-1.5 text-slate-500 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStudent(s.studentId)}
                                title="Delete student record"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Subject Breakdown Drawer/Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-detail-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  ID {selectedStudent.studentId} · Updated by {selectedStudent.updatedBy}
                </p>
                <h2
                  id="student-detail-title"
                  className="font-display text-lg font-bold text-slate-900 mt-1"
                >
                  {selectedStudent.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {selectedStudent.subjectMarks.map((mark, idx) => {
                const subjGrade =
                  mark >= 90 ? 'A' : mark >= 80 ? 'B' : mark >= 70 ? 'C' : mark >= 60 ? 'D' : 'F';
                return (
                  <div key={idx} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="text-slate-700">Subject {idx + 1}</span>
                    <div className="flex items-center gap-4 font-mono">
                      <span className="text-slate-900">{mark.toFixed(2)} / 100</span>
                      <span className="w-6 text-right font-semibold text-slate-800">
                        {subjGrade}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
              <span className="text-slate-600">
                Total: <strong className="font-mono text-slate-900">{selectedStudent.totalMarks.toFixed(2)}</strong>
              </span>
              <span className="text-slate-600">
                Average: <strong className="font-mono text-slate-900">{selectedStudent.averageMarks.toFixed(2)}%</strong> ({selectedStudent.letterGrade})
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
