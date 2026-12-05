import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { JavaFileItem } from '../types';

interface JavaSourceViewProps {
  files: JavaFileItem[];
  loading: boolean;
}

const SECURITY_UPGRADES = [
  {
    area: 'Interface',
    legacy: 'Single-file Scanner console loop (project.java)',
    upgraded: 'Modular Java Swing GUI (MainApp.java) with CardLayout auth, JTable gradebook, and live forms',
  },
  {
    area: 'Authentication',
    legacy: 'None — anyone executing the JAR could read or overwrite grades',
    upgraded: 'PBKDF2WithHmacSHA256 (120k iterations), constant-time digest check, first-run Admin claim, RBAC & lockout',
  },
  {
    area: 'Input Bounds',
    legacy: 'scan.nextInt()/nextFloat() crashes on bad input; array overflow >100 students or >10 subjects',
    upgraded: 'Allowlist regex & numeric bounds in InputValidator.java; dynamic collections in GradeService.java',
  },
  {
    area: 'Math & Integrity',
    legacy: 'Division by zero if numSubjects == 0; duplicate student IDs silently accepted',
    upgraded: 'Enforces 1–15 subjects, finite 0–100 marks, and unique student ID enforcement',
  },
  {
    area: 'Export & Audit',
    legacy: 'No persistence, no audit log, no file export',
    upgraded: 'CsvExporter.java neutralizes spreadsheet formula injection (=, +, -, @) with path confinement + AuditLogger.java',
  },
];

export const JavaSourceView: React.FC<JavaSourceViewProps> = ({ files, loading }) => {
  const [selectedName, setSelectedName] = useState<string>('MainApp.java');
  const [copied, setCopied] = useState(false);

  const activeFile = files.find((f) => f.name === selectedName) ?? files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleDownloadFile = (file: JavaFileItem) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Architecture & Security Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Java Source Architecture & Security Upgrades
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Zero-dependency JDK 17+ implementation stored in <code className="font-mono text-slate-700">/java/</code>. Compile with{' '}
              <code className="font-mono text-slate-700">javac -d out java/*.java &amp;&amp; java -cp out MainApp</code>.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Layer</th>
                <th className="py-2.5 px-5">Original project.java</th>
                <th className="py-2.5 px-5">Hardened Java Implementation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SECURITY_UPGRADES.map((row) => (
                <tr key={row.area}>
                  <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">{row.area}</td>
                  <td className="py-3 px-5 text-slate-600">{row.legacy}</td>
                  <td className="py-3 px-5 text-slate-900">{row.upgraded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive File Browser */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/50 p-4">
          <p className="text-xs font-medium text-slate-500 px-2 mb-2">
            Java Modules ({files.length})
          </p>
          <div className="space-y-1">
            {files.map((file) => {
              const isSelected = activeFile?.name === file.name;
              return (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => setSelectedName(file.name)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-900 text-white font-medium'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileCode2 className="w-4 h-4 shrink-0" />
                    <span className="truncate font-mono text-xs">{file.name}</span>
                  </span>
                  <span className={`font-mono text-xs shrink-0 ${isSelected ? 'text-blue-200' : 'text-slate-400'}`}>
                    {file.lines}L
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-9 flex flex-col min-w-0">
          {loading || !activeFile ? (
            <div className="p-8 text-sm text-slate-500">Loading Java source files...</div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div className="font-mono text-xs text-slate-700">
                  java/{activeFile.name} · {activeFile.lines} lines
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadFile(activeFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {activeFile.name}</span>
                  </button>
                </div>
              </div>

              <pre className="p-5 overflow-x-auto max-h-[540px] text-xs font-mono leading-relaxed text-slate-800 bg-slate-50/40">
                <code>{activeFile.content}</code>
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
