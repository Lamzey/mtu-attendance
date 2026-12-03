'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, RefreshCw, Search, ShieldCheck, Users } from 'lucide-react';
import AppNavbar from '../../../components/AppNavbar';
import { supabase } from '../../../../src/lib/supabase';

interface College {
  id: string;
  acronym?: string | null;
  name: string;
}

interface Department {
  id: string;
  college_id: string | null;
  code?: string | null;
  name: string;
}

interface StudentRecord {
  id: string;
  full_name?: string | null;
  name?: string | null;
  matric_number?: string | null;
  matric_no?: string | null;
  email?: string | null;
  college_id?: string | null;
  department_id?: string | null;
  department?: string | null;
  dept_id?: string | null;
  level?: number | string | null;
}

type LevelOption = 'ALL' | 100 | 200 | 300 | 400;

function normalizeLevel(value: number | string | null | undefined): number | null {
  if (typeof value === 'number' && !Number.isNaN(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const match = value.match(/\d+/);
    if (match) {
      const parsed = Number.parseInt(match[0], 10);
      return Number.isNaN(parsed) ? null : parsed;
    }
  }
  return null;
}

function getStudentDeptRaw(student: StudentRecord): string {
  return String(
    student.department_id ?? student.dept_id ?? student.department ?? ''
  ).trim();
}

function studentBelongsToDepartment(student: StudentRecord, dept: Department): boolean {
  const rawDeptValue = getStudentDeptRaw(student).toLowerCase();
  if (!rawDeptValue) return false;

  const candidates = [dept.id, dept.code, dept.name]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  return candidates.includes(rawDeptValue);
}

function DepartmentStudentsContent() {
  const params = useParams<{ departmentId: string }>();
  const departmentId = params?.departmentId ?? '';

  const [department, setDepartment] = useState<Department | null>(null);
  const [college, setCollege] = useState<College | null>(null);
  const [deptStudents, setDeptStudents] = useState<StudentRecord[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<LevelOption>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDepartmentStudents = useCallback(async () => {
    if (!departmentId) {
      setErrorMessage('Missing department ID.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const [deptRes, studentsRes] = await Promise.all([
        supabase
          .from('departments')
          .select('id, college_id, code, name')
          .eq('id', departmentId)
          .single(),
        supabase.from('students').select('*'),
      ]);

      if (deptRes.error) throw new Error(deptRes.error.message);
      if (studentsRes.error) throw new Error(studentsRes.error.message);

      const loadedDept = deptRes.data as Department;
      setDepartment(loadedDept);

      if (loadedDept.college_id) {
        const collegeRes = await supabase
          .from('colleges')
          .select('id, acronym, name')
          .eq('id', loadedDept.college_id)
          .single();
        if (!collegeRes.error && collegeRes.data) {
          setCollege(collegeRes.data as College);
        }
      } else {
        setCollege(null);
      }

      const allStudents = (studentsRes.data ?? []) as StudentRecord[];
      const matched = allStudents.filter((s) =>
        studentBelongsToDepartment(s, loadedDept)
      );
      setDeptStudents(matched);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load department students.'
      );
    } finally {
      setLoading(false);
    }
  }, [departmentId]);

  useEffect(() => {
    void loadDepartmentStudents();
  }, [loadDepartmentStudents]);

  const levelChoices: { value: LevelOption; label: string }[] = [
    { value: 'ALL', label: 'All Levels' },
    { value: 100, label: '100 Level' },
    { value: 200, label: '200 Level' },
    { value: 300, label: '300 Level' },
    { value: 400, label: '400 Level' },
  ];

  const levelFiltered =
    selectedLevel === 'ALL'
      ? deptStudents
      : deptStudents.filter((s) => normalizeLevel(s.level) === selectedLevel);

  const query = searchQuery.trim().toLowerCase();
  const visibleStudents = query
    ? levelFiltered.filter((s) => {
        const name = (s.full_name || s.name || '').toLowerCase();
        const matric = (s.matric_number || s.matric_no || '').toLowerCase();
        return name.includes(query) || matric.includes(query);
      })
    : levelFiltered;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
        <div>
          <Link
            href="/super-admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Super Admin Console</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white">
              {department
                ? `${department.name}${department.code ? ` (${department.code})` : ''}`
                : 'Department Students'}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              <ShieldCheck className="h-3 w-3" />
              <span>Super Admin</span>
            </span>
          </div>
          {college && (
            <p className="text-xs text-slate-400 mt-0.5">
              College: {college.name} {college.acronym ? `(${college.acronym})` : ''}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void loadDepartmentStudents()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          Loading department students...
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
          {/* Level Filter Pills + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {levelChoices.map((choice) => {
                const active = selectedLevel === choice.value;
                const count =
                  choice.value === 'ALL'
                    ? deptStudents.length
                    : deptStudents.filter((s) => normalizeLevel(s.level) === choice.value)
                        .length;

                return (
                  <button
                    key={String(choice.value)}
                    type="button"
                    onClick={() => setSelectedLevel(choice.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span>{choice.label}</span>
                    <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[10px]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or matric..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Users className="h-4 w-4 text-sky-400" />
            <span>
              Showing <strong className="text-white">{visibleStudents.length}</strong>{' '}
              {visibleStudents.length === 1 ? 'student' : 'students'}
            </span>
          </div>

          {visibleStudents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
              No students found for{' '}
              {selectedLevel === 'ALL'
                ? 'this department'
                : `${selectedLevel} Level in this department`}
              .
            </div>
          ) : (
            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
              {visibleStudents.map((student) => {
                const displayName =
                  student.full_name || student.name || 'Unnamed Student';
                const displayMatric =
                  student.matric_number || student.matric_no || 'No Matric';
                const parsedLvl = normalizeLevel(student.level);

                return (
                  <div
                    key={student.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{displayName}</p>
                      <p className="text-slate-400 mt-0.5">
                        Matric: {displayMatric}
                        {parsedLvl ? ` • ${parsedLvl} Level` : ''}
                        {student.email ? ` • ${student.email}` : ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 font-medium text-sky-300">
                      {parsedLvl ? `${parsedLvl}L` : 'Level N/A'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function DepartmentStudentsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
        <AppNavbar />
      </Suspense>
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
              Loading department students...
            </div>
          }
        >
          <DepartmentStudentsContent />
        </Suspense>
      </main>
    </div>
  );
}