'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  FolderGit2,
  GraduationCap,
  RefreshCw,
  Users,
} from 'lucide-react';
import AppNavbar from '../../components/AppNavbar';
import { supabase } from '../../../src/lib/supabase';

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

interface StudentRow {
  id: string;
  full_name?: string | null;
  name?: string | null;
  matric_number?: string | null;
  matric_no?: string | null;
  email?: string | null;
  college_id?: string | null;
  department_id?: string | null;
  level?: number | string | null;
}

type CategoryTab = 'college' | 'department' | 'level';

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

function CategorizedStudentsContent() {
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('college');
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [collegesRes, departmentsRes, studentsRes] = await Promise.all([
        supabase.from('colleges').select('id, acronym, name').order('name'),
        supabase.from('departments').select('id, college_id, code, name').order('name'),
        supabase.from('students').select('*'),
      ]);

      if (collegesRes.error) throw new Error(collegesRes.error.message);
      if (departmentsRes.error) throw new Error(departmentsRes.error.message);
      if (studentsRes.error) throw new Error(studentsRes.error.message);

      setColleges((collegesRes.data ?? []) as College[]);
      setDepartments((departmentsRes.data ?? []) as Department[]);
      setStudents((studentsRes.data ?? []) as StudentRow[]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load categorized students.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const deptMap = useMemo(() => {
    const map = new Map<string, Department>();
    for (const d of departments) map.set(d.id, d);
    return map;
  }, [departments]);

  const collegeMap = useMemo(() => {
    const map = new Map<string, College>();
    for (const c of colleges) map.set(c.id, c);
    return map;
  }, [colleges]);

  const groupedByCollege = useMemo(() => {
    const groups = new Map<string, { label: string; items: StudentRow[] }>();

    for (const c of colleges) {
      groups.set(c.id, {
        label: `${c.name}${c.acronym ? ` (${c.acronym})` : ''}`,
        items: [],
      });
    }
    groups.set('unassigned', { label: 'Unassigned College', items: [] });

    for (const s of students) {
      const dept = s.department_id ? deptMap.get(s.department_id) : undefined;
      const effectiveCollegeId = s.college_id || dept?.college_id || 'unassigned';
      if (!groups.has(effectiveCollegeId)) {
        const c = collegeMap.get(effectiveCollegeId);
        groups.set(effectiveCollegeId, {
          label: c ? `${c.name}${c.acronym ? ` (${c.acronym})` : ''}` : effectiveCollegeId,
          items: [],
        });
      }
      groups.get(effectiveCollegeId)!.items.push(s);
    }

    return Array.from(groups.values()).filter((g) => g.items.length > 0);
  }, [collegeMap, colleges, deptMap, students]);

  const groupedByDepartment = useMemo(() => {
    const groups = new Map<string, { label: string; items: StudentRow[] }>();

    for (const d of departments) {
      groups.set(d.id, {
        label: `${d.name}${d.code ? ` (${d.code})` : ''}`,
        items: [],
      });
    }
    groups.set('unassigned', { label: 'Unassigned Department', items: [] });

    for (const s of students) {
      const key = s.department_id || 'unassigned';
      if (!groups.has(key)) {
        const d = deptMap.get(key);
        groups.set(key, {
          label: d ? `${d.name}${d.code ? ` (${d.code})` : ''}` : key,
          items: [],
        });
      }
      groups.get(key)!.items.push(s);
    }

    return Array.from(groups.values()).filter((g) => g.items.length > 0);
  }, [departments, deptMap, students]);

  const groupedByLevel = useMemo(() => {
    const levels = [100, 200, 300, 400];
    const result: { label: string; items: StudentRow[] }[] = levels.map((lvl) => ({
      label: `${lvl} Level`,
      items: students.filter((s) => normalizeLevel(s.level) === lvl),
    }));

    const otherOrUnset = students.filter((s) => {
      const n = normalizeLevel(s.level);
      return n === null || !levels.includes(n);
    });
    if (otherOrUnset.length > 0) {
      result.push({ label: 'Other / Unset Level', items: otherOrUnset });
    }

    return result.filter((g) => g.items.length > 0);
  }, [students]);

  const activeGroups =
    categoryTab === 'college'
      ? groupedByCollege
      : categoryTab === 'department'
        ? groupedByDepartment
        : groupedByLevel;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/super-admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Super Admin Console</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Students by Category
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Total registered students: {students.length}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Category Switcher: College, Department, Level */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setCategoryTab('college')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            categoryTab === 'college'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>By College</span>
        </button>
        <button
          type="button"
          onClick={() => setCategoryTab('department')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            categoryTab === 'department'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <FolderGit2 className="h-3.5 w-3.5" />
          <span>By Department</span>
        </button>
        <button
          type="button"
          onClick={() => setCategoryTab('level')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            categoryTab === 'level'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          <span>By Level (100–400)</span>
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          Loading student categories...
        </div>
      ) : activeGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          No students found in this category.
        </div>
      ) : (
        <div className="space-y-5">
          {activeGroups.map((group) => (
            <section
              key={group.label}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-400" />
                  <h2 className="text-base font-semibold text-white">
                    {group.label}
                  </h2>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                  {group.items.length} {group.items.length === 1 ? 'student' : 'students'}
                </span>
              </div>

              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
                {group.items.map((student) => {
                  const dept = student.department_id
                    ? deptMap.get(student.department_id)
                    : undefined;
                  const col =
                    (student.college_id && collegeMap.get(student.college_id)) ||
                    (dept?.college_id && collegeMap.get(dept.college_id)) ||
                    undefined;
                  const lvl = normalizeLevel(student.level);

                  return (
                    <div
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {student.full_name || student.name || 'Unnamed Student'}
                        </p>
                        <p className="text-slate-400 mt-0.5">
                          Matric: {student.matric_number || student.matric_no || 'N/A'}
                          {col ? ` • ${col.acronym || col.name}` : ''}
                          {dept ? ` • ${dept.code || dept.name}` : ''}
                          {lvl ? ` • ${lvl} Level` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-medium text-slate-300">
                        {lvl ? `${lvl}L` : 'Level N/A'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CategorizedStudentsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
        <AppNavbar />
      </Suspense>
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
              Loading students...
            </div>
          }
        >
          <CategorizedStudentsContent />
        </Suspense>
      </main>
    </div>
  );
}