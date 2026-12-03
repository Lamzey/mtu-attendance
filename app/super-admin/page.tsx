'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  ClipboardList,
  Database,
  FolderGit2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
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
  level: number | null;
  assigned_instructor_id?: string | null;
}

interface AttendanceSession {
  id: string;
  course_id: string | null;
  course_code?: string | null;
  college_id: string | null;
  department_id: string | null;
  level: number | null;
  instructor_id: string | null;
  status: string;
  opened_at?: string | null;
  closed_at?: string | null;
}

interface AttendanceRecord {
  id: string;
  session_id: string;
  student_name?: string | null;
  matric_number?: string | null;
  status?: string | null;
  marked_at?: string | null;
}

type ActiveTab = 'overview' | 'colleges' | 'departments' | 'courses' | 'sessions';

function SuperAdminContent() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [attendanceCount, setAttendanceCount] = useState<number>(0);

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

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadAllSystemData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [collegesRes, departmentsRes, coursesRes, sessionsRes, attendanceRes] =
        await Promise.all([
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
            .limit(50),
          supabase.from('attendance').select('id', { count: 'exact', head: true }),
        ]);

      if (collegesRes.error) throw new Error(collegesRes.error.message);
      if (departmentsRes.error) throw new Error(departmentsRes.error.message);
      if (coursesRes.error) throw new Error(coursesRes.error.message);
      if (sessionsRes.error) throw new Error(sessionsRes.error.message);

      const loadedColleges = (collegesRes.data ?? []) as College[];
      const loadedDepts = (departmentsRes.data ?? []) as Department[];
      const loadedCourses = (coursesRes.data ?? []) as Course[];
      const loadedSessions = (sessionsRes.data ?? []) as AttendanceSession[];

      setColleges(loadedColleges);
      setDepartments(loadedDepts);
      setCourses(loadedCourses);
      setSessions(loadedSessions);
      setAttendanceCount(attendanceRes.count ?? 0);

      if (loadedColleges[0] && !deptCollegeId) {
        setDeptCollegeId(loadedColleges[0].id);
      }
      if (loadedColleges[0] && !courseCollegeId) {
        setCourseCollegeId(loadedColleges[0].id);
      }
      if (loadedDepts[0] && !courseDeptId) {
        setCourseDeptId(loadedDepts[0].id);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load super admin system data.'
      );
    } finally {
      setLoading(false);
    }
  }, [deptCollegeId, courseCollegeId, courseDeptId]);

  useEffect(() => {
    void loadAllSystemData();
  }, [loadAllSystemData]);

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
      .insert({
        name: collegeName.trim(),
        acronym: collegeAcronym.trim() || null,
      })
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
    setStatusMessage('College added to database.');
  };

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
    setStatusMessage('Department added to database.');
  };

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
    setStatusMessage('Course created and linked.');
  };

  const handleDeleteRow = async (
    table: 'colleges' | 'departments' | 'courses',
    id: string
  ) => {
    setErrorMessage(null);
    setStatusMessage(null);

    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }

    if (table === 'colleges') {
      setColleges((prev) => prev.filter((item) => item.id !== id));
    } else if (table === 'departments') {
      setDepartments((prev) => prev.filter((item) => item.id !== id));
    } else {
      setCourses((prev) => prev.filter((item) => item.id !== id));
    }
    setStatusMessage(`Removed record from ${table}.`);
  };

  const handleToggleSessionStatus = async (session: AttendanceSession) => {
    setErrorMessage(null);
    setStatusMessage(null);

    const nextStatus = session.status === 'open' ? 'closed' : 'open';
    const patch =
      nextStatus === 'closed'
        ? { status: 'closed', closed_at: new Date().toISOString() }
        : { status: 'open', closed_at: null };

    const { error } = await supabase.from('sessions').update(patch).eq('id', session.id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSessions((prev) =>
      prev.map((s) => (s.id === session.id ? { ...s, ...patch } : s))
    );
    setStatusMessage(`Session ${session.id.slice(0, 8)} set to ${nextStatus}.`);
  };

  const getCollegeName = (collegeId: string | null) => {
    if (!collegeId) return 'Unassigned';
    const found = colleges.find((c) => c.id === collegeId);
    return found ? found.acronym || found.name : collegeId.slice(0, 8);
  };

  const getDeptName = (deptId: string | null) => {
    if (!deptId) return 'Unassigned';
    const found = departments.find((d) => d.id === deptId);
    return found ? found.code || found.name : deptId.slice(0, 8);
  };

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'System Overview', icon: <Database className="h-3.5 w-3.5" /> },
    { id: 'colleges', label: 'Colleges', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'departments', label: 'Departments', icon: <FolderGit2 className="h-3.5 w-3.5" /> },
    { id: 'courses', label: 'Courses', icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { id: 'sessions', label: 'Sessions & Overrides', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-semibold text-amber-300 mb-2">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Super Admin Backend Control</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            MTU Attendance Super Admin Console
          </h1>
          <p className="text-sm text-slate-400">
            Master backend management for colleges, departments, courses, lecturer assignments, and live sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Standard Admin View
          </Link>
          <Link
            href="/instructor"
            className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Lecturer Console
          </Link>
          <button
            type="button"
            onClick={() => void loadAllSystemData()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Data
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

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Colleges</p>
          <p className="mt-1.5 text-2xl font-bold text-white">{colleges.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Departments</p>
          <p className="mt-1.5 text-2xl font-bold text-white">{departments.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Courses</p>
          <p className="mt-1.5 text-2xl font-bold text-white">{courses.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Sessions</p>
          <p className="mt-1.5 text-2xl font-bold text-white">{sessions.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-400">Total Check-Ins</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-400">{attendanceCount}</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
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
          Loading master backend records...
        </div>
      ) : activeTab === 'overview' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">Recent Sessions</h2>
            {sessions.slice(0, 8).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {s.course_code || s.course_id || 'Session'}
                  </p>
                  <p className="text-slate-400">
                    {getDeptName(s.department_id)} {s.level ? `• ${s.level}L` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-medium ${
                    s.status === 'open'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {s.status}
                </span>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">Academic Structure Summary</h2>
            <p className="text-xs text-slate-400">
              Use the tabs above to add or remove colleges, departments, and courses, assign lecturer IDs, or open/close sessions. Your existing <code className="text-slate-200">/admin</code> page remains untouched for day-to-day admin tasks.
            </p>
            <div className="space-y-2 pt-2">
              {colleges.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs"
                >
                  <span className="font-medium text-white">{c.name}</span>
                  <span className="text-slate-400">{c.acronym || 'College'}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : activeTab === 'colleges' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCollege}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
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
            {colleges.map((college) => (
              <div
                key={college.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{college.name}</p>
                  <p className="text-slate-400">{college.acronym || 'No acronym'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRow('colleges', college.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'departments' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateDepartment}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4"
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
                placeholder="Computer Science & Mathematics"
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
                placeholder="CMS"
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
            <h2 className="text-base font-semibold text-white">
              Departments ({departments.length})
            </h2>
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {dept.name} {dept.code ? `(${dept.code})` : ''}
                  </p>
                  <p className="text-slate-400">College: {getCollegeName(dept.college_id)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRow('departments', dept.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'courses' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCourse}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3.5"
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
                Assigned Lecturer User UID (Optional)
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
            {courses.map((course) => (
              <div
                key={course.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {course.code} — {course.title}
                  </p>
                  <p className="text-slate-400">
                    {course.level ? `${course.level}L • ` : ''}
                    {getDeptName(course.department_id)} •{' '}
                    {course.assigned_instructor_id
                      ? `Lecturer: ${course.assigned_instructor_id.slice(0, 8)}...`
                      : 'Unassigned'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRow('courses', course.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">
            Session Status Overrides ({sessions.length})
          </h2>
          {sessions.map((session) => (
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
                onClick={() => void handleToggleSessionStatus(session)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-white hover:bg-slate-700"
              >
                {session.status === 'open' ? 'Force Close Session' : 'Reopen Session'}
              </button>
            </div>
          ))}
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