import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Code2,
  FilePlus2,
  History,
  LogOut,
  Shield,
  ArrowLeft,
} from 'lucide-react';
import {
  AuditEntry,
  AuthUser,
  ClassSummary,
  JavaFileItem,
  ManagedUser,
  Role,
  StudentRecord,
} from './types';
import { AuthView } from './components/AuthView';
import { GradebookView } from './components/GradebookView';
import { StudentFormView } from './components/StudentFormView';
import { AuditAccessView } from './components/AuditAccessView';
import { JavaSourceView } from './components/JavaSourceView';

type ActiveTab = 'gradebook' | 'entry' | 'audit' | 'access' | 'java';

const EMPTY_SUMMARY: ClassSummary = {
  totalStudents: 0,
  classAverage: 0,
  highestAverage: 0,
  lowestAverage: 0,
  gradeDistribution: { A: 0, B: 0, C: 0, D: 0, F: 0 },
};

export default function App() {
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [firstRunRequired, setFirstRunRequired] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState(false);

  // In-memory session token (never stored in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [guestJavaMode, setGuestJavaMode] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('gradebook');
  const [searchQuery, setSearchQuery] = useState('');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [summary, setSummary] = useState<ClassSummary>(EMPTY_SUMMARY);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);

  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [javaFiles, setJavaFiles] = useState<JavaFileItem[]>([]);
  const [javaLoading, setJavaLoading] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const refreshAuthStatus = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      setFirstRunRequired(Boolean(data.firstRunRequired));
      setPasscodeConfigured(Boolean(data.passcodeConfigured));
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  const loadJavaFiles = useCallback(async () => {
    setJavaLoading(true);
    try {
      const res = await fetch('/api/java-files');
      if (res.ok) {
        const data = await res.json();
        setJavaFiles(data.files ?? []);
      }
    } finally {
      setJavaLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
    loadJavaFiles();
  }, [refreshAuthStatus, loadJavaFiles]);

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!token) throw new Error('Not authenticated');
      const headers = new Headers(options.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        setToken(null);
        setUser(null);
        refreshAuthStatus();
      }
      return res;
    },
    [token, refreshAuthStatus]
  );

  const fetchStudents = useCallback(
    async (q = searchQuery) => {
      if (!token) return;
      setStudentsLoading(true);
      try {
        const res = await authFetch(`/api/students?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setStudents(data.students ?? []);
          setSummary(data.summary ?? EMPTY_SUMMARY);
        }
      } finally {
        setStudentsLoading(false);
      }
    },
    [token, searchQuery, authFetch]
  );

  const fetchSecurityData = useCallback(async () => {
    if (!token || !user) return;
    if (user.role === 'ADMIN' || user.role === 'INSTRUCTOR') {
      const auditRes = await authFetch('/api/audit');
      if (auditRes.ok) {
        const data = await auditRes.json();
        setAuditEntries(data.entries ?? []);
      }
    }
    if (user.role === 'ADMIN') {
      const usersRes = await authFetch('/api/users');
      if (usersRes.ok) {
        const data = await usersRes.json();
        setManagedUsers(data.users ?? []);
      }
    }
  }, [token, user, authFetch]);

  useEffect(() => {
    if (token && user) {
      fetchStudents(searchQuery);
      fetchSecurityData();
    }
  }, [token, user, searchQuery, fetchStudents, fetchSecurityData]);

  const handleLogout = async () => {
    try {
      if (token) {
        await authFetch('/api/auth/logout', { method: 'POST' });
      }
    } finally {
      setToken(null);
      setUser(null);
      setActiveTab('gradebook');
      setEditingStudent(null);
      refreshAuthStatus();
    }
  };

  const handleSaveStudent = async (payload: {
    studentId: number;
    fullName: string;
    subjectMarks: number[];
    isEdit: boolean;
  }): Promise<string | null> => {
    const url = payload.isEdit ? `/api/students/${payload.studentId}` : '/api/students';
    const method = payload.isEdit ? 'PUT' : 'POST';
    const res = await authFetch(url, {
      method,
      body: JSON.stringify({
        studentId: payload.studentId,
        fullName: payload.fullName,
        subjectMarks: payload.subjectMarks,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      return data.error || 'Failed to save student record.';
    }
    setEditingStudent(null);
    setActiveTab('gradebook');
    setBannerNotice(
      `${payload.isEdit ? 'Updated' : 'Saved'} ${data.student.fullName} (Average ${data.student.averageMarks.toFixed(2)}% · Grade ${data.student.letterGrade}).`
    );
    await fetchStudents(searchQuery);
    await fetchSecurityData();
    return null;
  };

  const handleDeleteStudent = async (studentId: number) => {
    const res = await authFetch(`/api/students/${studentId}`, { method: 'DELETE' });
    if (res.ok) {
      setBannerNotice(`Removed student record #${studentId}.`);
      await fetchStudents(searchQuery);
      await fetchSecurityData();
    }
  };

  const handleExportCsv = async () => {
    const res = await authFetch('/api/students/export');
    if (!res.ok) return;
    const csvText = await res.text();
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'student-grades-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    await fetchSecurityData();
  };

  const handleCreateUser = async (payload: {
    username: string;
    password: string;
    role: Role;
  }): Promise<string | null> => {
    const res = await authFetch('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      return data.error || 'Failed to create user.';
    }
    await fetchSecurityData();
    return null;
  };

  if (authStatusLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Initializing Student Grade Registry...
      </div>
    );
  }

  if (!token || !user) {
    if (guestJavaMode) {
      return (
        <div className="min-h-screen bg-slate-50 p-6 lg:p-10">
          <div className="max-w-6xl mx-auto space-y-6">
            <header className="flex items-center justify-between gap-8 pb-5 border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
                Student Grade Registry
              </span>
              <button
                type="button"
                onClick={() => setGuestJavaMode(false)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Sign In</span>
              </button>
            </header>
            <JavaSourceView files={javaFiles} loading={javaLoading} />
          </div>
        </div>
      );
    }

    return (
      <AuthView
        firstRunRequired={firstRunRequired}
        passcodeConfigured={passcodeConfigured}
        onAuthenticated={(newToken, authUser) => {
          setToken(newToken);
          setUser(authUser);
          setGuestJavaMode(false);
        }}
        onRefreshAuthStatus={refreshAuthStatus}
        onInspectJava={() => setGuestJavaMode(true)}
      />
    );
  }

  const canWrite = user.role === 'ADMIN' || user.role === 'INSTRUCTOR';
  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'gradebook', label: 'Gradebook', icon: <BookOpen className="w-4 h-4" />, visible: true },
    { id: 'entry', label: editingStudent ? 'Edit Student' : 'Record Marks', icon: <FilePlus2 className="w-4 h-4" />, visible: canWrite },
    { id: 'audit', label: 'Audit Log', icon: <History className="w-4 h-4" />, visible: canWrite },
    { id: 'access', label: 'Access Control', icon: <Shield className="w-4 h-4" />, visible: user.role === 'ADMIN' },
    { id: 'java', label: 'Java Source', icon: <Code2 className="w-4 h-4" />, visible: true },
  ];

  const tabTitles: Record<ActiveTab, string> = {
    gradebook: 'Gradebook & Summary',
    entry: editingStudent ? 'Edit Student Record' : 'Record Student Marks',
    audit: 'Security Audit Log',
    access: 'Role-Based Access Control',
    java: 'Hardened Java Source Code',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-60 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Grade Registry
            </span>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id !== 'entry') setEditingStudent(null);
                      setBannerNotice(null);
                      setActiveTab(item.id);
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-900 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">{user.username}</p>
          <p>Role: {user.role}</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 lg:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-400 hidden sm:inline">Registry</span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <h1 className="font-display font-semibold text-slate-900 truncate">
              {tabTitles[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
              {user.username} · {user.role}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {bannerNotice && (
            <div className="mb-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-4 text-sm text-emerald-900">
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'gradebook' && (
            <GradebookView
              students={students}
              summary={summary}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              userRole={user.role}
              loading={studentsLoading}
              onAddNew={() => {
                setEditingStudent(null);
                setActiveTab('entry');
              }}
              onEditStudent={(s) => {
                setEditingStudent(s);
                setActiveTab('entry');
              }}
              onDeleteStudent={handleDeleteStudent}
              onExportCsv={handleExportCsv}
            />
          )}

          {activeTab === 'entry' && canWrite && (
            <StudentFormView
              editingStudent={editingStudent}
              onCancel={() => {
                setEditingStudent(null);
                setActiveTab('gradebook');
              }}
              onSave={handleSaveStudent}
            />
          )}

          {activeTab === 'audit' && canWrite && (
            <AuditAccessView
              mode="audit"
              auditEntries={auditEntries}
              users={managedUsers}
              currentUserRole={user.role}
              onCreateUser={handleCreateUser}
            />
          )}

          {activeTab === 'access' && user.role === 'ADMIN' && (
            <AuditAccessView
              mode="access"
              auditEntries={auditEntries}
              users={managedUsers}
              currentUserRole={user.role}
              onCreateUser={handleCreateUser}
            />
          )}

          {activeTab === 'java' && (
            <JavaSourceView files={javaFiles} loading={javaLoading} />
          )}
        </main>
      </div>
    </div>
  );
}
