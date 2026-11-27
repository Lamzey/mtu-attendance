'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  LogOut,
  Pencil,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import AppNavbar from '../components/AppNavbar';

import { supabase } from '../../src/lib/supabase';
import type {
  AttendanceRecord,
  AttendanceSession,
  College,
  Course,
  Department,
  Profile,
  StudentLevel,
} from '../../src/types/attendance';

const LEVELS: StudentLevel[] = [100, 200, 300, 400];

interface AdminStudentRow {
  id: string;
  matric_no: string;
  full_name: string;
  email: string | null;
  college_id: string;
  department_id: string;
  level: StudentLevel;
  registered_at: string;
}

interface RegisterExportRow {
  Matric_Number: string;
  Student_Name: string;
  Email: string;
  College: string;
  Department: string;
  Level: string;
  Course_Code: string;
  Course_Title: string;
  Session_Date: string;
  Status: string;
  Marked_By: string;
  Marked_At: string;
}

export default function SuperAdminDashboardPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [adminProfile, setAdminProfile] = useState<Profile | null>(null);
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCollegeId, setFilterCollegeId] = useState('ALL');
  const [filterDepartmentId, setFilterDepartmentId] = useState('ALL');
  const [filterLevel, setFilterLevel] = useState<'ALL' | StudentLevel>('ALL');

  const [editingStudent, setEditingStudent] = useState<AdminStudentRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editMatric, setEditMatric] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCollegeId, setEditCollegeId] = useState('');
  const [editDepartmentId, setEditDepartmentId] = useState('');
  const [editLevel, setEditLevel] = useState<StudentLevel>(100);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [exportSessionId, setExportSessionId] = useState('ALL');
  const [exportCourseId, setExportCourseId] = useState('ALL');
  const [exportStatus, setExportStatus] = useState<'ALL' | 'present' | 'absent'>('ALL');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function initAdmin() {
      setLoading(true);
      setErrorMsg(null);

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          router.replace('/login');
          return;
        }

        const { data: profData, error: profError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (profError || !profData) {
          throw new Error('Could not load user profile.');
        }

        const prof = profData as Profile;
        if (prof.role !== 'super_admin') {
          router.replace('/instructor');
          return;
        }

        if (!active) return;
        setAdminProfile(prof);

        const [colRes, deptRes, courseRes, stuRes, sessRes, attRes] = await Promise.all([
          supabase.from('colleges').select('*').order('name'),
          supabase.from('departments').select('*').order('name'),
          supabase.from('courses').select('*').order('code'),
          supabase
            .from('students')
            .select('id, matric_no, full_name, email, college_id, department_id, level, registered_at')
            .order('level', { ascending: true })
            .order('matric_no', { ascending: true }),
          supabase.from('sessions').select('*').order('started_at', { ascending: false }),
          supabase.from('attendance').select('*').order('marked_at', { ascending: false }),
        ]);

        if (colRes.error) throw colRes.error;
        if (deptRes.error) throw deptRes.error;
        if (courseRes.error) throw courseRes.error;
        if (stuRes.error) throw stuRes.error;
        if (sessRes.error) throw sessRes.error;
        if (attRes.error) throw attRes.error;

        if (!active) return;

        setColleges((colRes.data ?? []) as College[]);
        setDepartments((deptRes.data ?? []) as Department[]);
        setCourses((courseRes.data ?? []) as Course[]);
        setStudents((stuRes.data ?? []) as AdminStudentRow[]);
        setSessions((sessRes.data ?? []) as AttendanceSession[]);
        setAttendanceRows((attRes.data ?? []) as AttendanceRecord[]);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load Super Admin dashboard.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initAdmin();
    return () => {
      active = false;
    };
  }, [router]);

  const collegeMap = useMemo(() => {
    const map = new Map<string, College>();
    for (const c of colleges) map.set(c.id, c);
    return map;
  }, [colleges]);

  const departmentMap = useMemo(() => {
    const map = new Map<string, Department>();
    for (const d of departments) map.set(d.id, d);
    return map;
  }, [departments]);

  const courseMap = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of courses) map.set(c.id, c);
    return map;
  }, [courses]);

  const studentMap = useMemo(() => {
    const map = new Map<string, AdminStudentRow>();
    for (const s of students) map.set(s.id, s);
    return map;
  }, [students]);

  const sessionMap = useMemo(() => {
    const map = new Map<string, AttendanceSession>();
    for (const s of sessions) map.set(s.id, s);
    return map;
  }, [sessions]);

  const availableFilterDepartments = useMemo(() => {
    if (filterCollegeId === 'ALL') return departments;
    return departments.filter((d) => d.college_id === filterCollegeId);
  }, [departments, filterCollegeId]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (filterCollegeId !== 'ALL' && st.college_id !== filterCollegeId) return false;
      if (filterDepartmentId !== 'ALL' && st.department_id !== filterDepartmentId) return false;
      if (filterLevel !== 'ALL' && st.level !== filterLevel) return false;
      if (!q) return true;
      return (
        st.full_name.toLowerCase().includes(q) ||
        st.matric_no.toLowerCase().includes(q) ||
        (st.email ?? '').toLowerCase().includes(q)
      );
    });
  }, [students, searchQuery, filterCollegeId, filterDepartmentId, filterLevel]);

  const exportRows = useMemo<RegisterExportRow[]>(() => {
    return attendanceRows
      .filter((rec) => {
        if (exportStatus !== 'ALL' && rec.status !== exportStatus) return false;
        const sess = sessionMap.get(rec.session_id);
        if (!sess) return false;
        if (exportSessionId !== 'ALL' && sess.id !== exportSessionId) return false;
        if (exportCourseId !== 'ALL' && sess.course_id !== exportCourseId) return false;

        const stu = studentMap.get(rec.student_id);
        if (filterCollegeId !== 'ALL') {
          const colMatch = (stu?.college_id ?? sess.college_id) === filterCollegeId;
          if (!colMatch) return false;
        }
        if (filterDepartmentId !== 'ALL') {
          const deptMatch = (stu?.department_id ?? sess.department_id) === filterDepartmentId;
          if (!deptMatch) return false;
        }
        if (filterLevel !== 'ALL') {
          const lvlMatch = (stu?.level ?? sess.level) === filterLevel;
          if (!lvlMatch) return false;
        }
        return true;
      })
      .map((rec) => {
        const stu = studentMap.get(rec.student_id);
        const sess = sessionMap.get(rec.session_id);
        const crs = sess ? courseMap.get(sess.course_id) : undefined;
        const col = collegeMap.get(stu?.college_id ?? sess?.college_id ?? '');
        const dept = departmentMap.get(stu?.department_id ?? sess?.department_id ?? '');
        const lvl = stu?.level ?? sess?.level;

        return {
          Matric_Number: stu?.matric_no ?? 'Unknown',
          Student_Name: stu?.full_name ?? 'Unknown',
          Email: stu?.email ?? '',
          College: col ? `${col.name} (${col.acronym})` : '',
          Department: dept ? dept.name : '',
          Level: lvl ? `${lvl}L` : '',
          Course_Code: crs?.code ?? '',
          Course_Title: crs?.title ?? '',
          Session_Date: sess ? new Date(sess.started_at).toLocaleDateString() : '',
          Status: rec.status.toUpperCase(),
          Marked_By: rec.marked_by,
          Marked_At: new Date(rec.marked_at).toLocaleString(),
        };
      });
  }, [
    attendanceRows,
    exportStatus,
    exportSessionId,
    exportCourseId,
    filterCollegeId,
    filterDepartmentId,
    filterLevel,
    sessionMap,
    studentMap,
    courseMap,
    collegeMap,
    departmentMap,
  ]);

  function openEditModal(student: AdminStudentRow) {
    setEditingStudent(student);
    setEditName(student.full_name);
    setEditMatric(student.matric_no);
    setEditEmail(student.email ?? '');
    setEditCollegeId(student.college_id);
    setEditDepartmentId(student.department_id);
    setEditLevel(student.level);
    setErrorMsg(null);
    setNoticeMsg(null);
  }

  async function handleSaveStudentEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    setErrorMsg(null);

    try {
      const normalizedMatric = editMatric.trim().toUpperCase();
      const updatedPayload = {
        full_name: editName.trim(),
        matric_no: normalizedMatric,
        email: editEmail.trim() ? editEmail.trim().toLowerCase() : null,
        college_id: editCollegeId,
        department_id: editDepartmentId,
        level: editLevel,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('students')
        .update(updatedPayload)
        .eq('id', editingStudent.id);

      if (error) throw error;

      setStudents((prev) =>
        prev.map((s) =>
          s.id === editingStudent.id
            ? {
                ...s,
                ...updatedPayload,
              }
            : s
        )
      );

      setNoticeMsg(`Updated profile for ${normalizedMatric}.`);
      setEditingStudent(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update student profile.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteStudent(student: AdminStudentRow) {
    const confirmed = window.confirm(
      `Delete ${student.full_name} (${student.matric_no})? This removes their enrolled face profile.`
    );
    if (!confirmed) return;

    setDeletingId(student.id);
    setErrorMsg(null);
    setNoticeMsg(null);

    try {
      const { error } = await supabase.from('students').delete().eq('id', student.id);
      if (error) throw error;

      setStudents((prev) => prev.filter((s) => s.id !== student.id));
      setNoticeMsg(`Deleted student ${student.matric_no}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete student.');
    } finally {
      setDeletingId(null);
    }
  }

  function handleDownloadRegister(format: 'xlsx' | 'csv') {
    if (exportRows.length === 0) {
      setErrorMsg('No attendance records match the current export filters.');
      return;
    }

    setErrorMsg(null);
    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Register');

    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `MTU_Attendance_Register_${dateStamp}.${format}`;

    if (format === 'xlsx') {
      XLSX.writeFile(workbook, fileName, { bookType: 'xlsx' });
    } else {
      XLSX.writeFile(workbook, fileName, { bookType: 'csv' });
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <AppNavbar />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Loading Super Admin Dashboard...
          </div>
        </main>
      </div>
    );
  }

  const editDepartments = departments.filter((d) => d.college_id === editCollegeId);

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-50">
      <AppNavbar />

      <main className="flex-1 py-6 px-4 sm:py-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <header className="flex flex-col gap-4 rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm md:flex-row md:items-center md:justify-between">
            <div>
              <span className="inline-block rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                Mountain Top University • Super Admin
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                University-Wide Attendance & Student Administration
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Signed in as <span className="font-medium">{adminProfile?.full_name}</span> • Manage
                100L–400L students across all departments and export registers anytime.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <Link
                href="/instructor"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Instructor View
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <UserPlus className="h-4 w-4" /> New Student Form
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </header>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {noticeMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
              {noticeMsg}
            </div>
          )}

          <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600 shrink-0" />
                  Download Attendance Register (Excel / CSV)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {exportRows.length} matching attendance record(s) ready for export.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDownloadRegister('xlsx')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" /> Export Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadRegister('csv')}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" /> Export CSV (.csv)
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Course</label>
                <select
                  value={exportCourseId}
                  onChange={(e) => setExportCourseId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Session</label>
                <select
                  value={exportSessionId}
                  onChange={(e) => setExportSessionId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="ALL">All Sessions</option>
                  {sessions.map((s) => {
                    const crs = courseMap.get(s.course_id);
                    return (
                      <option key={s.id} value={s.id}>
                        {crs?.code ?? 'Session'} ({s.level}L) •{' '}
                        {new Date(s.started_at).toLocaleString()}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  value={exportStatus}
                  onChange={(e) =>
                    setExportStatus(e.target.value as 'ALL' | 'present' | 'absent')
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="ALL">Present & Absent</option>
                  <option value="present">Present Only</option>
                  <option value="absent">Absent Only</option>
                </select>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  All Registered Students ({filteredStudents.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Edit student details or delete profiles across any College, Department, or Level.
                </p>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or matric no..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mb-5">
              <select
                value={filterCollegeId}
                onChange={(e) => {
                  setFilterCollegeId(e.target.value);
                  setFilterDepartmentId('ALL');
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="ALL">All Colleges</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.acronym})
                  </option>
                ))}
              </select>

              <select
                value={filterDepartmentId}
                onChange={(e) => setFilterDepartmentId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="ALL">All Departments</option>
                {availableFilterDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>

              <select
                value={filterLevel}
                onChange={(e) =>
                  setFilterLevel(
                    e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as StudentLevel)
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="ALL">All Levels (100L–400L)</option>
                {LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl} Level
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4 whitespace-nowrap">Matric No</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Full Name</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Department</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">College</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Level</th>
                    <th className="py-2.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No students match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st) => {
                      const dept = departmentMap.get(st.department_id);
                      const col = collegeMap.get(st.college_id);
                      return (
                        <tr key={st.id}>
                          <td className="py-3 pr-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {st.matric_no}
                          </td>
                          <td className="py-3 pr-4 text-slate-800">{st.full_name}</td>
                          <td className="py-3 pr-4 text-slate-600">{dept?.name ?? '—'}</td>
                          <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                            {col?.acronym ?? '—'}
                          </td>
                          <td className="py-3 pr-4 text-slate-700 whitespace-nowrap">{st.level}L</td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(st)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 mr-2"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === st.id}
                              onClick={() => handleDeleteStudent(st)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              {deletingId === st.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {editingStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">Edit Student Profile</h3>
                <button
                  type="button"
                  onClick={() => setEditingStudent(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveStudentEdit} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Matric Number
                    </label>
                    <input
                      type="text"
                      required
                      value={editMatric}
                      onChange={(e) => setEditMatric(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Level</label>
                    <select
                      value={editLevel}
                      onChange={(e) => setEditLevel(Number(e.target.value) as StudentLevel)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    >
                      {LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl} Level
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">College</label>
                  <select
                    value={editCollegeId}
                    onChange={(e) => {
                      const nextCol = e.target.value;
                      setEditCollegeId(nextCol);
                      const nextDept = departments.find((d) => d.college_id === nextCol);
                      setEditDepartmentId(nextDept?.id ?? '');
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  >
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.acronym})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={editDepartmentId}
                    onChange={(e) => setEditDepartmentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  >
                    {editDepartments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingStudent(null)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {savingEdit ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}