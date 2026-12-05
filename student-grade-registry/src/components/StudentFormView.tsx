import React, { useEffect, useState } from 'react';
import { StudentRecord } from '../types';

interface StudentFormViewProps {
  editingStudent: StudentRecord | null;
  onCancel: () => void;
  onSave: (payload: {
    studentId: number;
    fullName: string;
    subjectMarks: number[];
    isEdit: boolean;
  }) => Promise<string | null>;
}

function computeLetter(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

export const StudentFormView: React.FC<StudentFormViewProps> = ({
  editingStudent,
  onCancel,
  onSave,
}) => {
  const [studentId, setStudentId] = useState(
    editingStudent ? String(editingStudent.studentId) : ''
  );
  const [fullName, setFullName] = useState(editingStudent?.fullName ?? '');
  const [subjectCount, setSubjectCount] = useState(
    editingStudent ? editingStudent.subjectMarks.length : 4
  );
  const [marks, setMarks] = useState<string[]>(
    editingStudent
      ? editingStudent.subjectMarks.map((m) => String(m))
      : ['85', '88', '90', '82']
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingStudent) {
      setStudentId(String(editingStudent.studentId));
      setFullName(editingStudent.fullName);
      setSubjectCount(editingStudent.subjectMarks.length);
      setMarks(editingStudent.subjectMarks.map((m) => String(m)));
    }
  }, [editingStudent]);

  const handleSubjectCountChange = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(15, nextCount));
    setSubjectCount(clamped);
    setMarks((prev) => {
      if (clamped > prev.length) {
        return [...prev, ...Array(clamped - prev.length).fill('')];
      }
      return prev.slice(0, clamped);
    });
  };

  const parsedNumeric = marks.slice(0, subjectCount).map((m) => {
    const val = Number(m);
    return Number.isFinite(val) && m.trim() !== '' ? val : null;
  });
  const allValidPreview = parsedNumeric.every((v) => v !== null && v >= 0 && v <= 100);
  const previewTotal: number = allValidPreview
    ? parsedNumeric.reduce<number>((acc, v) => acc + (v ?? 0), 0)
    : 0;
  const previewAvg: number = allValidPreview ? previewTotal / subjectCount : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const idNum = Number(studentId.trim());
    if (!Number.isInteger(idNum) || idNum < 1 || idNum > 999999) {
      setError('Student ID must be a whole number between 1 and 999,999.');
      return;
    }

    const numericMarks: number[] = [];
    for (let i = 0; i < subjectCount; i++) {
      const raw = (marks[i] ?? '').trim();
      const val = Number(raw);
      if (raw === '' || !Number.isFinite(val) || val < 0 || val > 100) {
        setError(`Subject ${i + 1} mark must be a finite number between 0 and 100.`);
        return;
      }
      numericMarks.push(val);
    }

    setSaving(true);
    const serverError = await onSave({
      studentId: idNum,
      fullName: fullName.trim(),
      subjectMarks: numericMarks,
      isEdit: Boolean(editingStudent),
    });
    setSaving(false);

    if (serverError) {
      setError(serverError);
    }
  };

  return (
    <div className="max-w-3xl bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
      <div className="pb-5 border-b border-slate-200 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {editingStudent ? `Edit Student #${editingStudent.studentId}` : 'Record New Student'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            All fields are strictly validated on both client and server before saving.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="student-id" className="block text-sm font-medium text-slate-700 mb-1.5">
              Student ID (1–999999)
            </label>
            <input
              id="student-id"
              type="number"
              min={1}
              max={999999}
              required
              disabled={Boolean(editingStudent)}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g. 104205"
              className="w-full px-3.5 py-2 text-sm font-mono bg-white disabled:bg-slate-100 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-800"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="student-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              id="student-name"
              type="text"
              required
              maxLength={60}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Nurul Huda"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-800"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="subject-count" className="block text-sm font-medium text-slate-700">
              Number of Subjects (1–15)
            </label>
            <p className="text-xs text-slate-500">
              Prevents division-by-zero and fixed-array overflow crashes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSubjectCountChange(subjectCount - 1)}
              className="w-9 h-9 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-mono cursor-pointer"
            >
              -
            </button>
            <input
              id="subject-count"
              type="number"
              min={1}
              max={15}
              value={subjectCount}
              onChange={(e) => handleSubjectCountChange(Number(e.target.value) || 1)}
              className="w-16 text-center py-1.5 font-mono text-sm border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => handleSubjectCountChange(subjectCount + 1)}
              className="w-9 h-9 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-mono cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {marks.slice(0, subjectCount).map((val, idx) => (
            <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <label
                htmlFor={`subj-${idx}`}
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Subject {idx + 1} (0–100)
              </label>
              <input
                id={`subj-${idx}`}
                type="number"
                step="0.01"
                min={0}
                max={100}
                required
                value={val}
                onChange={(e) => {
                  const next = [...marks];
                  next[idx] = e.target.value;
                  setMarks(next);
                }}
                placeholder="0.00"
                className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-blue-800"
              />
            </div>
          ))}
        </div>

        {/* Live Calculation Summary */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-6">
            <span>
              Total Marks:{' '}
              <strong className="font-mono text-slate-900">
                {allValidPreview ? previewTotal.toFixed(2) : '—'}
              </strong>
            </span>
            <span>
              Average:{' '}
              <strong className="font-mono text-slate-900">
                {allValidPreview ? `${previewAvg.toFixed(2)}%` : '—'}
              </strong>
            </span>
            <span>
              Projected Grade:{' '}
              <strong className="font-mono text-slate-900">
                {allValidPreview ? computeLetter(previewAvg) : '—'}
              </strong>
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {saving ? 'Saving...' : editingStudent ? 'Update Record' : 'Save Student Record'}
          </button>
        </div>
      </form>
    </div>
  );
};
