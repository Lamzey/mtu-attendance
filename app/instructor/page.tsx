'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Building2, BookOpen, CalendarPlus, Loader2, LogOut, Play, Users } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import StartSessionModal from '../components/StartSessionModal';
import { supabase } from '../../src/lib/supabase';
import type {
  AttendanceSession,
  College,
  Course,
  Department,
  Profile,
} from '../../src/types/attendance';

interface ScopedStudentSummary {
  id: string;
  matric_no: string;
  full_name: string;
  level: number;
}

export default function InstructorDashboardPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<ScopedStudentSummary[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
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
          throw new Error('Could not load your instructor profile.');
        }

        const instructorProfile = profData as Profile;
        if (!active) return;
        setProfile(instructorProfile);

        const [colRes, deptRes, courseRes, sessRes] = await Promise.all([
          supabase.from('colleges').select('*').order('name'),
          supabase.from('departments').select('*').order('name'),
          supabase.from('courses').select('*').order('code'),
          supabase
            .from('sessions')
            .select('*')
            .eq('instructor_id', instructorProfile.id)
            .order('started_at', { ascending: false })
            .limit(10),
        ]);

        if (colRes.error) throw colRes.error;
        if (deptRes.error) throw deptRes.error;
        if (courseRes.error) throw courseRes.error;
        if (sessRes.error) throw sessRes.error;

        if (!active) return;

        setColleges((colRes.data ?? []) as College[]);
        setDepartments((deptRes.data ?? []) as Department[]);
        setCourses((courseRes.data ?? []) as Course[]);
        setSessions((sessRes.data ?? []) as AttendanceSession[]);

        let studentQuery = supabase
          .from('students')
          .select('id, matric_no, full_name, level')
          .order('level', { ascending: true })
          .order('matric_no', { ascending: true });

        if (instructorProfile.college_id) {
          studentQuery = studentQuery.eq('college_id', instructorProfile.college_id);
        }
        if (instructorProfile.department_id) {
          studentQuery = studentQuery.eq('department_id', instructorProfile.department_id);
        }

        const { data: studentData, error: studentError } = await studentQuery;
        if (studentError) throw studentError;
        if (active) {
          setStudents((studentData ?? []) as ScopedStudentSummary[]);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load Instructor Dashboard.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  function handleSessionStarted(session: AttendanceSession) {
    setSessions((currentSessions) => [session, ...currentSessions].slice(0, 10));
  }

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <AppNavbar />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            Loading Instructor Dashboard...
          </div>
        </main>
      </div>
    );
  }

  const assignedCollege = colleges.find((c) => c.id === profile?.college_id);
  const assignedDepartment = departments.find((d) => d.id === profile?.department_id);
  const scopedCourses = courses.filter(
    (c) =>
      (!profile?.department_id || c.department_id === profile.department_id) &&
      (!profile?.college_id || c.college_id === profile.college_id)
  );

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-50">
      <AppNavbar />

      <main className="flex-1 py-6 px-4 sm:py-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="flex flex-col gap-4 rounded-2xl bg-white p-5 sm:p-6 shadow-sm border border-slate-200 md:flex-row md:items-center md:justify-between">
            <div>
              <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Mountain Top University • Instructor Workspace
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                Welcome, {profile?.full_name ?? 'Lecturer'}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                <span>
                  {assignedCollege
                    ? `${assignedCollege.name} (${assignedCollege.acronym})`
                    : 'All Colleges'}
                </span>
                <span>•</span>
                <span className="font-medium text-slate-800">
                  {assignedDepartment ? assignedDepartment.name : 'All Departments'}
                </span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <CalendarPlus className="h-4 w-4" /> Start Attendance Session
              </button>

              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Student Register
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
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Department Students</span>
                <Users className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{students.length}</p>
              <p className="mt-1 text-xs text-slate-500">100L–400L in your assigned unit</p>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Department Courses</span>
                <BookOpen className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{scopedCourses.length}</p>
              <p className="mt-1 text-xs text-slate-500">Available in session dropdown</p>
            </div>

            <div className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                <span>Recent Sessions</span>
                <CalendarPlus className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{sessions.length}</p>
              <p className="mt-1 text-xs text-slate-500">Started by your account</p>
            </div>
          </section>

          {/* Recent Sessions Quick Launch */}
          {sessions.length > 0 && (
            <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-3">Recent Sessions</h2>
              <div className="divide-y divide-slate-100">
                {sessions.map((sess) => {
                  const crs = courses.find((c) => c.id === sess.course_id);
                  return (
                    <div
                      key={sess.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {crs?.code ?? 'Course'} ({sess.level}L)
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          {new Date(sess.started_at).toLocaleString()} • {sess.status.toUpperCase()}
                        </span>
                      </div>
                      <Link
                        href={`/kiosk/${sess.id}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Play className="h-3.5 w-3.5" /> Open Kiosk
                      </Link>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Registered Students ({assignedDepartment?.name ?? 'Assigned Department'})
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Showing only students enrolled under your assigned College and Department.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4 whitespace-nowrap">Matric No</th>
                    <th className="py-2.5 pr-4 whitespace-nowrap">Full Name</th>
                    <th className="py-2.5 whitespace-nowrap">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-slate-500">
                        No students registered yet for this department.
                      </td>
                    </tr>
                  ) : (
                    students.map((st) => (
                      <tr key={st.id}>
                        <td className="py-3 pr-4 font-medium text-slate-900 whitespace-nowrap">
                          {st.matric_no}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{st.full_name}</td>
                        <td className="py-3 text-slate-700 whitespace-nowrap">{st.level}L</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {profile && (
          <StartSessionModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            instructorId={profile.id}
            defaultCollegeId={profile.college_id}
            defaultDepartmentId={profile.department_id}
            onSessionCreated={(session: AttendanceSession) => {
              handleSessionStarted(session);
            }}
          />
        )}
      </main>
    </div>
  );
}