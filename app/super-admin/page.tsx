'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Check,
  ClipboardList,
  Database,
  FolderGit2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { supabase } from '../../src/lib/supabase';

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

interface Course {
  id: string;
  code: string;
  title: string;
  college_id: string | null;
  department_id: string | null;
  level: number | string | null;
  assigned_instructor_id?: string | null;
}

interface AttendanceSession {
  id: string;
  course_id: string | null;
  course_code?: string | null;
  college_id: string | null;
  department_id: string | null;
  level: number | string | null;
  instructor_id: string | null;
  status: string;
  opened_at?: string | null;
  closed_at?: string | null;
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

type ActiveTab = 'departments' | 'colleges' | 'courses' | 'sessions' | 'overview';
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

function SuperAdminContent() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('departments');
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [attendanceCount, setAttendanceCount] = useState<number>(0);

  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<LevelOption>('ALL');

  // Create forms
  const [collegeName, setCollegeName] = useState('');
  const [collegeAcronym, setCollegeAcronym] = useState('');

  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptCollegeId, setDeptCollegeId] = useState('');

  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [courseLevel, setCourseLevel] = useState('400');
  const [courseDeptId, setCourseDeptId] = useState('');
  const [courseCollegeId, setCourseCollegeId] = useState('');
  const [courseInstructorId, setCourseInstructorId] = useState('');

  // Edit states
  const [editingCollegeId, setEditingCollegeId] = useState<string | null>(null);
  const [editCollegeName, setEditCollegeName] = useState('');
  const [editCollegeAcronym, setEditCollegeAcronym] = useState('');

  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editDeptName, setEditDeptName] = useState('');
  const [editDeptCode, setEditDeptCode] = useState('');
  const [editDeptCollegeId, setEditDeptCollegeId] = useState('');

  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseTitle, setEditCourseTitle] = useState('');
  const [editCourseLevel, setEditCourseLevel] = useState('400');
  const [editCourseCollegeId, setEditCourseCollegeId] = useState('');
  const [editCourseDeptId, setEditCourseDeptId] = useState('');
  const [editCourseInstructorId, setEditCourseInstructorId] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadAllSystemData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [
        collegesRes,
        departmentsRes,
        coursesRes,
        sessionsRes,
        studentsRes,
        attendanceRes,
      ] = await Promise.all([
        supabase.from('colleges').select('id, acronym, name').order('name'),
        supabase.from('departments').select('id, college_id, code, name').order('name'),
        supabase
          .from('courses')
          .select('id, code, title, college_id, department_id, level, assigned_instructor_id')
          .order('code'),
        supabase
          .from('sessions')
          .select('*')
          .order('opened_at', { ascending: false })
          .limit(100),
        supabase.from('students').select('*'),
        supabase.from('attendance').select('id', { count: 'exact', head: true }),
      ]);

      if (collegesRes.error) throw new Error(collegesRes.error.message);
      if (departmentsRes.error) throw new Error(departmentsRes.error.message);
      if (coursesRes.error) throw new Error(coursesRes.error.message);
      if (sessionsRes.error) throw new Error(sessionsRes.error.message);
      if (studentsRes.error) throw new Error(studentsRes.error.message);

      const loadedColleges = (collegesRes.data ?? []) as College[];
      const loadedDepts = (departmentsRes.data ?? []) as Department[];
      const loadedCourses = (coursesRes.data ?? []) as Course[];
      const loadedSessions = (sessionsRes.data ?? []) as AttendanceSession[];
      const loadedStudents = (studentsRes.data ?? []) as StudentRecord[];

      setColleges(loadedColleges);
      setDepartments(loadedDepts);
      setCourses(loadedCourses);
      setSessions(loadedSessions);
      setStudents(loadedStudents);
      setAttendanceCount(attendanceRes.count ?? 0);

      if (loadedColleges[0]) {
        setDeptCollegeId((prev) => prev || loadedColleges[0].id);
        setCourseCollegeId((prev) => prev || loadedColleges[0].id);
      }
      if (loadedDepts[0]) {
        setCourseDeptId((prev) => prev || loadedDepts[0].id);
        setSelectedDeptId((prev) => prev ?? loadedDepts[0].id);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load super admin data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllSystemData();
  }, [loadAllSystemData]);

  // --- COLLEGES ---
  const handleCreateCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!collegeName.trim()) {
      setErrorMessage('College name is required.');
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from('colleges')
      .insert({ name: collegeName.trim(), acronym: collegeAcronym.trim() || null })
      .select('id, acronym, name')
      .single();
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    if (data) {
      const created = data as College;
      setColleges((prev) => [...prev, created]);
      setDeptCollegeId((prev) => prev || created.id);
      setCourseCollegeId((prev) => prev || created.id);
    }
    setCollegeName('');
    setCollegeAcronym('');
    setStatusMessage('College created.');
  };

  const handleSaveCollegeEdit = async (collegeId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!editCollegeName.trim()) {
      setErrorMessage('College name cannot be empty.');
      return;
    }

    setSaving(true);
    const payload = {
      name: editCollegeName.trim(),
      acronym: editCollegeAcronym.trim() || null,
    };
    const { error } = await supabase.from('colleges').update(payload).eq('id', collegeId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setColleges((prev) =>
      prev.map((c) => (c.id === collegeId ? { ...c, ...payload } : c))
    );
    setEditingCollegeId(null);
    setStatusMessage('College updated.');
  };

  // --- DEPARTMENTS ---
  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!deptName.trim()) {
      setErrorMessage('Department name is required.');
      return;
    }

    setSaving(true);
    const { data, error } = await supabase
      .from('departments')
      .insert({
        name: deptName.trim(),
        code: deptCode.trim() || null,
        college_id: deptCollegeId || null,
      })
      .select('id, college_id, code, name')
      .single();
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    if (data) {
      const created = data as Department;
      setDepartments((prev) => [...prev, created]);
      setCourseDeptId((prev) => prev || created.id);
    }
    setDeptName('');
    setDeptCode('');
    setStatusMessage('Department created.');
  };

  const handleSaveDepartmentEdit = async (deptId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!editDeptName.trim()) {
      setErrorMessage('Department name cannot be empty.');
      return;
    }

    setSaving(true);
    const payload = {
      name: editDeptName.trim(),
      code: editDeptCode.trim() || null,
      college_id: editDeptCollegeId || null,
    };
    const { error } = await supabase.from('departments').update(payload).eq('id', deptId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setDepartments((prev) =>
      prev.map((d) => (d.id === deptId ? { ...d, ...payload } : d))
    );
    setEditingDeptId(null);
    setStatusMessage('Department updated.');
  };

  // --- COURSES ---
  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!courseCode.trim() || !courseTitle.trim()) {
      setErrorMessage('Course code and title are required.');
      return;
    }

    const parsedLevel = Number.parseInt(courseLevel, 10);
    setSaving(true);
    const { data, error } = await supabase
      .from('courses')
      .insert({
        code: courseCode.trim().toUpperCase(),
        title: courseTitle.trim(),
        level: Number.isNaN(parsedLevel) ? null : parsedLevel,
        department_id: courseDeptId || null,
        college_id: courseCollegeId || null,
        assigned_instructor_id: courseInstructorId.trim() || null,
      })
      .select('id, code, title, college_id, department_id, level, assigned_instructor_id')
      .single();
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    if (data) {
      setCourses((prev) => [...prev, data as Course]);
    }
    setCourseCode('');
    setCourseTitle('');
    setCourseInstructorId('');
    setStatusMessage('Course created.');
  };

  const handleSaveCourseEdit = async (courseId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (!editCourseCode.trim() || !editCourseTitle.trim()) {
      setErrorMessage('Course code and title cannot be empty.');
      return;
    }

    const parsedLevel = Number.parseInt(editCourseLevel, 10);
    setSaving(true);
    const payload = {
      code: editCourseCode.trim().toUpperCase(),
      title: editCourseTitle.trim(),
      level: Number.isNaN(parsedLevel) ? null : parsedLevel,
      college_id: editCourseCollegeId || null,
      department_id: editCourseDeptId || null,
      assigned_instructor_id: editCourseInstructorId.trim() || null,
    };
    const { error } = await supabase.from('courses').update(payload).eq('id', courseId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, ...payload } : c))
    );
    setEditingCourseId(null);
    setStatusMessage('Course updated.');
  };

  // --- DELETE ---
  const handleDeleteRow = async (
    table: 'colleges' | 'departments' | 'courses' | 'sessions',
    id: string
  ) => {
    setErrorMessage(null);
    setStatusMessage(null);
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    if (table === 'colleges') setColleges((prev) => prev.filter((item) => item.id !== id));
    if (table === 'departments') {
      setDepartments((prev) => prev.filter((item) => item.id !== id));
      if (selectedDeptId === id) {
        setSelectedDeptId(null);
        setSelectedLevel('ALL');
      }
    }
    if (table === 'courses') setCourses((prev) => prev.filter((item) => item.id !== id));
    if (table === 'sessions') setSessions((prev) => prev.filter((item) => item.id !== id));
    setStatusMessage(`Deleted record from ${table}.`);
  };

  const getCollegeLabel = (collegeId: string | null | undefined) => {
    if (!collegeId) return 'Unassigned';
    const found = colleges.find((c) => c.id === collegeId);
    return found ? found.acronym || found.name : collegeId.slice(0, 8);
  };

  const getDeptLabel = (deptId: string | null | undefined) => {
    if (!deptId) return 'Unassigned';
    const found = departments.find((d) => d.id === deptId);
    return found ? found.code || found.name : deptId.slice(0, 8);
  };

  const selectedDepartment = selectedDeptId
    ? departments.find((d) => d.id === selectedDeptId) ?? null
    : null;

  const studentsInSelectedDept = selectedDepartment
    ? students.filter((s) => studentBelongsToDepartment(s, selectedDepartment))
    : [];

  const visibleStudents =
    selectedLevel === 'ALL'
      ? studentsInSelectedDept
      : studentsInSelectedDept.filter((s) => normalizeLevel(s.level) === selectedLevel);

  const levelChoices: { value: LevelOption; label: string }[] = [
    { value: 'ALL', label: 'All Levels' },
    { value: 100, label: '100 Level' },
    { value: 200, label: '200 Level' },
    { value: 300, label: '300 Level' },
    { value: 400, label: '400 Level' },
  ];

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'departments', label: 'Departments & Students', icon: <FolderGit2 className="h-3.5 w-3.5" /> },
    { id: 'colleges', label: 'Colleges', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'courses', label: 'Courses', icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { id: 'sessions', label: 'Sessions', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'overview', label: 'Overview', icon: <Database className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Restored Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-semibold text-amber-300 mb-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Super Admin Backend</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            MTU Attendance Super Admin Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Standard Admin View
          </Link>
          <Link
            href="/instructor"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Lecturer Console
          </Link>
          <Link
            href="/register"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Student Registration
          </Link>
          <button
            type="button"
            onClick={() => void loadAllSystemData()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {statusMessage}
        </div>
      )}

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Colleges</p>
          <p className="mt-1 text-2xl font-bold text-white">{colleges.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Departments</p>
          <p className="mt-1 text-2xl font-bold text-white">{departments.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Courses</p>
          <p className="mt-1 text-2xl font-bold text-white">{courses.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Sessions</p>
          <p className="mt-1 text-2xl font-bold text-white">{sessions.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Students</p>
          <p className="mt-1 text-2xl font-bold text-sky-400">{students.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Check-Ins</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{attendanceCount}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isActive
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          Loading data...
        </div>
      ) : activeTab === 'departments' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateDepartment}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 h-fit"
            >
              <h2 className="text-base font-semibold text-white">Add Department</h2>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Computer Science"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Code
                </label>
                <input
                  type="text"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="CSC"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  College
                </label>
                <select
                  value={deptCollegeId}
                  onChange={(e) => setDeptCollegeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
                >
                  <option value="">Select college</option>
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {saving ? 'Saving...' : 'Create Department'}
              </button>
            </form>

            <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  Departments ({departments.length})
                </h2>
                <span className="text-xs text-slate-400">
                  Click a department to view students by level
                </span>
              </div>

              {departments.map((dept) => {
                const isEditing = editingDeptId === dept.id;
                const isSelected = selectedDeptId === dept.id;
                const countInDept = students.filter((s) =>
                  studentBelongsToDepartment(s, dept)
                ).length;

                return (
                  <div
                    key={dept.id}
                    onClick={() => {
                      if (!isEditing) {
                        setSelectedDeptId(dept.id);
                        setSelectedLevel('ALL');
                      }
                    }}
                    className={`rounded-xl border px-4 py-3 text-xs space-y-2.5 transition ${
                      isSelected
                        ? 'border-emerald-500/60 bg-emerald-950/25'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    } ${!isEditing ? 'cursor-pointer' : ''}`}
                  >
                    {isEditing ? (
                      <div
                        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editDeptName}
                          onChange={(e) => setEditDeptName(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={editDeptCode}
                          onChange={(e) => setEditDeptCode(e.target.value)}
                          placeholder="Code"
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        />
                        <select
                          value={editDeptCollegeId}
                          onChange={(e) => setEditDeptCollegeId(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        >
                          <option value="">Unassigned College</option>
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-3 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSaveDepartmentEdit(dept.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDeptId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-white">
                              {dept.name} {dept.code ? `(${dept.code})` : ''}
                            </p>
                            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                              {countInDept} {countInDept === 1 ? 'student' : 'students'}
                            </span>
                          </div>
                          <p className="text-slate-400 mt-0.5">
                            College: {getCollegeLabel(dept.college_id)} • ID:{' '}
                            <span className="font-mono">{dept.id}</span>
                          </p>
                        </div>
                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeptId(dept.id);
                              setEditDeptName(dept.name);
                              setEditDeptCode(dept.code ?? '');
                              setEditDeptCollegeId(dept.college_id ?? '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRow('departments', dept.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Department Student List + 100/200/300/400 Level Selector */}
          {selectedDepartment && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-400" />
                  <h3 className="text-base font-semibold text-white">
                    {selectedDepartment.name} Students ({visibleStudents.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDeptId(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                  Hide
                </button>
              </div>

              {/* Choose 100, 200, 300, 400 Level */}
              <div className="flex flex-wrap items-center gap-2">
                {levelChoices.map((choice) => {
                  const active = selectedLevel === choice.value;
                  const levelCount =
                    choice.value === 'ALL'
                      ? studentsInSelectedDept.length
                      : studentsInSelectedDept.filter(
                          (s) => normalizeLevel(s.level) === choice.value
                        ).length;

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
                        {levelCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {visibleStudents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-5 text-xs text-slate-400 space-y-2">
                  <p className="text-sm text-slate-300">
                    No students matched for{' '}
                    {selectedLevel === 'ALL'
                      ? selectedDepartment.name
                      : `${selectedLevel} Level in ${selectedDepartment.name}`}
                    .
                  </p>
                  {students.length > 0 && (
                    <p className="font-mono text-[11px] text-amber-300/90">
                      Loaded {students.length} total student row(s) in `students`. Sample dept field on row 1:{' '}
                      {JSON.stringify({
                        department_id: students[0]?.department_id ?? null,
                        dept_id: students[0]?.dept_id ?? null,
                        department: students[0]?.department ?? null,
                        level: students[0]?.level ?? null,
                      })}
                    </p>
                  )}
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
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{displayName}</p>
                          <p className="text-slate-400">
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
      ) : activeTab === 'colleges' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCollege}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 h-fit"
          >
            <h2 className="text-base font-semibold text-white">Add College</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                College Name
              </label>
              <input
                type="text"
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="College of Basic and Applied Sciences"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Acronym
              </label>
              <input
                type="text"
                value={collegeAcronym}
                onChange={(e) => setCollegeAcronym(e.target.value)}
                placeholder="CBAS"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : 'Create College'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">Colleges ({colleges.length})</h2>
            {colleges.map((college) => {
              const isEditing = editingCollegeId === college.id;
              return (
                <div
                  key={college.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs space-y-2.5"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={editCollegeName}
                        onChange={(e) => setEditCollegeName(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={editCollegeAcronym}
                        onChange={(e) => setEditCollegeAcronym(e.target.value)}
                        placeholder="Acronym"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <div className="sm:col-span-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCollegeEdit(college.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCollegeId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{college.name}</p>
                        <p className="text-slate-400">{college.acronym || 'No acronym'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCollegeId(college.id);
                            setEditCollegeName(college.name);
                            setEditCollegeAcronym(college.acronym ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow('colleges', college.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'courses' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCourse}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3.5 h-fit"
          >
            <h2 className="text-base font-semibold text-white">Add Course</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Course Code
              </label>
              <input
                type="text"
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="ICT 401"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Course Title
              </label>
              <input
                type="text"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                placeholder="Artificial Intelligence & Machine Learning"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Level
              </label>
              <select
                value={courseLevel}
                onChange={(e) => setCourseLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                <option value="100">100 Level</option>
                <option value="200">200 Level</option>
                <option value="300">300 Level</option>
                <option value="400">400 Level</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                College
              </label>
              <select
                value={courseCollegeId}
                onChange={(e) => setCourseCollegeId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                <option value="">Select college</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Department
              </label>
              <select
                value={courseDeptId}
                onChange={(e) => setCourseDeptId(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              >
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Assigned Lecturer UID (Optional)
              </label>
              <input
                type="text"
                value={courseInstructorId}
                onChange={(e) => setCourseInstructorId(e.target.value)}
                placeholder="Supabase Auth User UUID"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : 'Create Course'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">Courses ({courses.length})</h2>
            {courses.map((course) => {
              const isEditing = editingCourseId === course.id;
              return (
                <div
                  key={course.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs space-y-2.5"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editCourseCode}
                        onChange={(e) => setEditCourseCode(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <select
                        value={editCourseLevel}
                        onChange={(e) => setEditCourseLevel(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="100">100 Level</option>
                        <option value="200">200 Level</option>
                        <option value="300">300 Level</option>
                        <option value="400">400 Level</option>
                      </select>
                      <input
                        type="text"
                        value={editCourseTitle}
                        onChange={(e) => setEditCourseTitle(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <select
                        value={editCourseCollegeId}
                        onChange={(e) => setEditCourseCollegeId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="">Unassigned College</option>
                        {colleges.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editCourseDeptId}
                        onChange={(e) => setEditCourseDeptId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="">Unassigned Department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editCourseInstructorId}
                        onChange={(e) => setEditCourseInstructorId(e.target.value)}
                        placeholder="Assigned Lecturer UID (optional)"
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <div className="sm:col-span-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCourseEdit(course.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCourseId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">
                          {course.code} — {course.title}
                        </p>
                        <p className="text-slate-400">
                          {course.level ? `${course.level}L • ` : ''}
                          {getCollegeLabel(course.college_id)} • {getDeptLabel(course.department_id)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCourseId(course.id);
                            setEditCourseCode(course.code);
                            setEditCourseTitle(course.title);
                            setEditCourseLevel(
                              course.level ? String(normalizeLevel(course.level) ?? 400) : '400'
                            );
                            setEditCourseCollegeId(course.college_id ?? '');
                            setEditCourseDeptId(course.department_id ?? '');
                            setEditCourseInstructorId(course.assigned_instructor_id ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow('courses', course.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'sessions' ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Sessions ({sessions.length})</h2>
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-400">No sessions available.</p>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {session.course_code || session.course_id || 'Session'}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    ID: {session.id} • Status: {session.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRow('sessions', session.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Session
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">System Overview</h2>
          <p className="text-xs text-slate-400">
            Your existing <code className="text-slate-200">/admin</code> page remains untouched. Use{' '}
            <strong className="text-slate-200">Departments & Students</strong> to click a department and filter by 100, 200, 300, or 400 level.
          </p>
        </div>
      )}
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
        <AppNavbar />
      </Suspense>
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
              Loading Super Admin Console...
            </div>
          }
        >
          <SuperAdminContent />
        </Suspense>
      </main>
    </div>
  );
}