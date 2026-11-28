'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CalendarPlus,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  Square,
  Users,
} from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import StartSessionModal from '../components/StartSessionModal';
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
  auto_close_at?: string | null;
  closed_at?: string | null;
  created_at?: string | null;
}

interface AttendanceRecord {
  id: string;
  session_id: string;
  student_name?: string | null;
  matric_number?: string | null;
  status?: string | null;
  marked_at?: string | null;
  created_at?: string | null;
}

const DEFAULT_INSTRUCTOR_ID = '6356d1c8-77d7-4512-8586-db986a954d63';

export default function InstructorDashboardPage() {
  const router = useRouter();

  const [instructorId, setInstructorId] = useState<string>(DEFAULT_INSTRUCTOR_ID);
  const [defaultCollegeId, setDefaultCollegeId] = useState<string | null>(null);
  const [defaultDepartmentId, setDefaultDepartmentId] = useState<string | null>(null);

  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);

  const [isStartModalOpen, setIsStartModalOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [closingSessionId, setClosingSessionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAttendanceForSession = useCallback(async (sessionId: string) => {
    const { data, error } = await supabase
      .from('attendance')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setAttendanceRows((data ?? []) as AttendanceRecord[]);
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const { data: authData } = await supabase.auth.getUser();
      const resolvedInstructorId = authData.user?.id || DEFAULT_INSTRUCTOR_ID;
      setInstructorId(resolvedInstructorId);

      const [collegesRes, departmentsRes, coursesRes, sessionsRes] = await Promise.all([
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
          .limit(25),
      ]);

      if (collegesRes.error) throw new Error(collegesRes.error.message);
      if (departmentsRes.error) throw new Error(departmentsRes.error.message);
      if (coursesRes.error) throw new Error(coursesRes.error.message);
      if (sessionsRes.error) throw new Error(sessionsRes.error.message);

      const loadedColleges = (collegesRes.data ?? []) as College[];
      const loadedDepartments = (departmentsRes.data ?? []) as Department[];
      const loadedCourses = (coursesRes.data ?? []) as Course[];
      const loadedSessions = (sessionsRes.data ?? []) as AttendanceSession[];

      setColleges(loadedColleges);
      setDepartments(loadedDepartments);
      setCourses(loadedCourses);
      setSessions(loadedSessions);

      const assignedCourse = loadedCourses.find(
        (c) => c.assigned_instructor_id === resolvedInstructorId
      );
      const fallbackDept = loadedDepartments[0] ?? null;
      const resolvedDeptId = assignedCourse?.department_id ?? fallbackDept?.id ?? null;
      const matchedDept = loadedDepartments.find((d) => d.id === resolvedDeptId);
      const resolvedCollegeId =
        assignedCourse?.college_id ??
        matchedDept?.college_id ??
        loadedColleges[0]?.id ??
        null;

      setDefaultCollegeId(resolvedCollegeId);
      setDefaultDepartmentId(resolvedDeptId);

      const openSession =
        loadedSessions.find((s) => s.status === 'open') ?? loadedSessions[0] ?? null;

      if (openSession) {
        setActiveSessionId(openSession.id);
        await loadAttendanceForSession(openSession.id);
      } else {
        setActiveSessionId(null);
        setAttendanceRows([]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load instructor dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, [loadAttendanceForSession]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handleSessionStarted = async (session: AttendanceSession) => {
    setIsStartModalOpen(false);
    setSessions((prev) => [session, ...prev.filter((item) => item.id !== session.id)]);
    setActiveSessionId(session.id);
    await loadAttendanceForSession(session.id);
  };

  const handleCloseSession = async (sessionId: string) => {
    setClosingSessionId(sessionId);
    setErrorMessage(null);

    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('sessions')
      .update({ status: 'closed', closed_at: nowIso })
      .eq('id', sessionId);

    setClosingSessionId(null);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, status: 'closed', closed_at: nowIso } : s
      )
    );
  };

  const getCourseLabel = (session: AttendanceSession) => {
    if (session.course_code) return session.course_code;
    const matched = courses.find((c) => c.id === session.course_id);
    return matched ? `${matched.code} — ${matched.title}` : 'Attendance Session';
  };

  const getDepartmentLabel = (departmentId: string | null) => {
    if (!departmentId) return 'All Departments';
    const dept = departments.find((d) => d.id === departmentId);
    if (!dept) return 'Department';
    return dept.code ? `${dept.code} (${dept.name})` : dept.name;
  };

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <AppNavbar />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Instructor Attendance Console
            </h1>
            <p className="text-sm text-slate-400">
              Launch sessions, open live kiosk scanners, and monitor real-time check-ins.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => setIsStartModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <CalendarPlus className="h-4 w-4" />
              Start Attendance Session
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Assigned Courses</span>
              <Users className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{courses.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              {colleges.length} colleges • {departments.length} departments
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Recent Sessions</span>
              <Clock className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{sessions.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              {sessions.filter((s) => s.status === 'open').length} currently open
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Selected Session Check-Ins</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{attendanceRows.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              {activeSession ? getCourseLabel(activeSession) : 'No session selected'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Sessions</h2>
              <span className="text-xs text-slate-400">Click a row to inspect</span>
            </div>

            {loading ? (
              <p className="text-sm text-slate-400">Loading sessions...</p>
            ) : sessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                No sessions found. Click <span className="text-white">Start Attendance Session</span> to open one.
              </div>
            ) : (
              <div className="space-y-3">
                {sessions.map((session) => {
                  const isSelected = activeSession?.id === session.id;
                  const isOpen = session.status === 'open';

                  return (
                    <div
                      key={session.id}
                      onClick={() => {
                        setActiveSessionId(session.id);
                        void loadAttendanceForSession(session.id);
                      }}
                      className={`cursor-pointer rounded-xl border p-4 transition ${
                        isSelected
                          ? 'border-emerald-500/70 bg-slate-800/80'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-white">
                            {getCourseLabel(session)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {getDepartmentLabel(session.department_id)}
                            {session.level ? ` • ${session.level} Level` : ''}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isOpen
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {session.status}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/kiosk/${session.id}`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Open Kiosk
                        </button>

                        {isOpen && (
                          <button
                            type="button"
                            disabled={closingSessionId === session.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCloseSession(session.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-900/50 disabled:opacity-50"
                          >
                            <Square className="h-3.5 w-3.5" />
                            {closingSessionId === session.id ? 'Closing...' : 'Close Session'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Attendance Log</h2>
              {activeSession && (
                <Link
                  href={`/kiosk/${activeSession.id}`}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Launch Scanner →
                </Link>
              )}
            </div>

            {!activeSession ? (
              <p className="text-sm text-slate-400">
                Select or start a session to view recorded attendance.
              </p>
            ) : attendanceRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                No check-ins recorded yet for <span className="text-white">{getCourseLabel(activeSession)}</span>.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
                {attendanceRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {row.student_name || 'Student'}
                      </p>
                      <p className="text-slate-400">
                        {row.matric_number || 'Matric N/A'}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                      {row.status || 'present'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <StartSessionModal
        isOpen={isStartModalOpen}
        onClose={() => setIsStartModalOpen(false)}
        instructorId={instructorId}
        defaultCollegeId={defaultCollegeId}
        defaultDepartmentId={defaultDepartmentId}
        departments={departments}
        courses={courses}
        onSessionStarted={(session: AttendanceSession) => {
          void handleSessionStarted(session);
        }}
      />
    </div>
  );
}