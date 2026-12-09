'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldAlert,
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
  level: number | string | null;
}

interface AttendanceSession {
  id: string;
  course_id: string | null;
  course_code?: string | null;
  college_id: string | null;
  department_id: string | null;
  level: number | string | null;
  status: string;
  opened_at?: string | null;
  closed_at?: string | null;
  deletion_requested?: boolean | null;
  deletion_confirmed?: boolean | null;
}

function InstructorContent() {
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [localRequestedIds, setLocalRequestedIds] = useState<string[]>([]);

  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<string>('100');

  const [loading, setLoading] = useState<boolean>(true);
  const [creating, setCreating] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadInstructorData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [collegesRes, departmentsRes, coursesRes, sessionsRes] = await Promise.all([
        supabase.from('colleges').select('id, acronym, name').order('name'),
        supabase.from('departments').select('id, college_id, code, name').order('name'),
        supabase
          .from('courses')
          .select('id, code, title, college_id, department_id, level')
          .order('code'),
        supabase
          .from('sessions')
          .select('*')
          .order('opened_at', { ascending: false }),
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

      if (loadedColleges[0]) {
        setSelectedCollegeId((prev) => prev || loadedColleges[0].id);
      }
      if (loadedDepts[0]) {
        setSelectedDeptId((prev) => prev || loadedDepts[0].id);
      }
      if (loadedCourses[0]) {
        setSelectedCourseId((prev) => prev || loadedCourses[0].id);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load lecturer data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInstructorData();
  }, [loadInstructorData]);

  const handleCourseChange = (courseId: string) => {
    setSelectedCourseId(courseId);
    const course = courses.find((c) => c.id === courseId);
    if (course) {
      if (course.college_id) setSelectedCollegeId(course.college_id);
      if (course.department_id) setSelectedDeptId(course.department_id);
      if (course.level != null) setSelectedLevel(String(course.level));
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const course = courses.find((c) => c.id === selectedCourseId) ?? null;
    const parsedLevel = Number.parseInt(selectedLevel, 10);

    const candidatePayload: Record<string, unknown> = {
      course_id: course ? course.id : null,
      course_code: course ? course.code : null,
      college_id: selectedCollegeId || course?.college_id || null,
      department_id: selectedDeptId || course?.department_id || null,
      level: Number.isNaN(parsedLevel) ? null : parsedLevel,
      status: 'open',
      opened_at: new Date().toISOString(),
    };

    setCreating(true);
    let insertRes = await supabase
      .from('sessions')
      .insert(candidatePayload)
      .select('*')
      .single();

    let attempts = 0;
    while (insertRes.error && attempts < 5) {
      const match = insertRes.error.message.match(
        /Could not find the '([^']+)' column of 'sessions'/
      );
      const missingCol = match?.[1];
      if (!missingCol || !(missingCol in candidatePayload)) {
        break;
      }
      delete candidatePayload[missingCol];
      attempts += 1;
      insertRes = await supabase
        .from('sessions')
        .insert(candidatePayload)
        .select('*')
        .single();
    }
    setCreating(false);

    if (insertRes.error) {
      setErrorMessage(insertRes.error.message);
      return;
    }

    if (insertRes.data) {
      const created = insertRes.data as AttendanceSession;
      if (!created.course_code && course) {
        created.course_code = course.code;
      }
      setSessions((prev) => [created, ...prev]);
      setStatusMessage('Attendance session opened.');
    }
  };

  const handleRequestDeletion = async (sessionId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setLocalRequestedIds((prev) =>
      prev.includes(sessionId) ? prev : [...prev, sessionId]
    );

    const { error } = await supabase
      .from('sessions')
      .update({ deletion_requested: true })
      .eq('id', sessionId);

    if (!error) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId ? { ...s, deletion_requested: true } : s
        )
      );
    }

    setStatusMessage(
      'Deletion request sent to Admin / Super Admin for confirmation.'
    );
  };

  const handleDeleteSession = async (targetSession: AttendanceSession) => {
    const isConfirmed = Boolean(targetSession.deletion_confirmed);
    if (!isConfirmed) {
      setErrorMessage(
        'Admin or Super Admin confirmation is required before deleting this session.'
      );
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setDeletingId(targetSession.id);

    await supabase.from('attendance').delete().eq('session_id', targetSession.id);
    const { error } = await supabase
      .from('sessions')
      .delete()
      .eq('id', targetSession.id);

    setDeletingId(null);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSessions((prev) => prev.filter((s) => s.id !== targetSession.id));
    setStatusMessage('Session deleted after Admin/Super Admin confirmation.');
  };

  const getDeptName = (deptId: string | null) => {
    if (!deptId) return 'All Departments';
    const found = departments.find((d) => d.id === deptId);
    return found ? found.name : deptId.slice(0, 8);
  };

  const getCollegeName = (collegeId: string | null) => {
    if (!collegeId) return 'All Colleges';
    const found = colleges.find((c) => c.id === collegeId);
    return found ? found.acronym || found.name : collegeId.slice(0, 8);
  };

  const getCourseCode = (session: AttendanceSession) => {
    if (session.course_code) return session.course_code;
    if (session.course_id) {
      const found = courses.find((c) => c.id === session.course_id);
      if (found) return found.code;
    }
    return getDeptName(session.department_id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Lecturer Attendance Console
          </h1>
          <p className="text-sm text-slate-400">
            Create sessions scoped to college, department, and level, open the kiosk, or delete sessions after Admin/Super Admin confirmation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadInstructorData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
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

      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleCreateSession}
          className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold text-white">Start New Session</h2>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Course (Optional)
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            >
              <option value="">General / Unassigned Course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              College
            </label>
            <select
              value={selectedCollegeId}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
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
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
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
              Level
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            >
              <option value="100">100 Level</option>
              <option value="200">200 Level</option>
              <option value="300">300 Level</option>
              <option value="400">400 Level</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? 'Opening Session...' : 'Open Attendance Session'}</span>
          </button>
        </form>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">
            Sessions ({sessions.length})
          </h2>

          {loading ? (
            <p className="text-sm text-slate-400">Loading sessions...</p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-slate-400">No attendance sessions yet.</p>
          ) : (
            sessions.map((session) => {
              const isConfirmed = Boolean(session.deletion_confirmed);
              const isRequested =
                Boolean(session.deletion_requested) ||
                localRequestedIds.includes(session.id);

              return (
                <div
                  key={session.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-white">
                        {getCourseCode(session)}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          session.status === 'open'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {session.status}
                      </span>
                      {isConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Delete Confirmed
                        </span>
                      ) : isRequested ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          <ShieldAlert className="h-3 w-3" />
                          Awaiting Admin/Super Admin
                        </span>
                      ) : null}
                    </div>
                    <p className="text-slate-400 mt-0.5">
                      {getCollegeName(session.college_id)} •{' '}
                      {getDeptName(session.department_id)}
                      {session.level ? ` • ${session.level}L` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/kiosk/${session.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Open Kiosk</span>
                    </Link>

                    {isConfirmed ? (
                      <button
                        type="button"
                        disabled={deletingId === session.id}
                        onClick={() => void handleDeleteSession(session)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-600/20 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-600/35 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{deletingId === session.id ? 'Deleting...' : 'Delete'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRequestDeletion(session.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-1.5 font-semibold text-amber-200 hover:bg-amber-900/40"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>{isRequested ? 'Requested' : 'Request Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function InstructorPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
        <AppNavbar />
      </Suspense>
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
              Loading Lecturer Console...
            </div>
          }
        >
          <InstructorContent />
        </Suspense>
      </main>
    </div>
  );
}