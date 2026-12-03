'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, RefreshCw, UserCheck } from 'lucide-react';
import AppNavbar from '../../components/AppNavbar';
import { supabase } from '../../../src/lib/supabase';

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

function KioskSessionContent() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId ?? '';

  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [studentName, setStudentName] = useState<string>('');
  const [matricNumber, setMatricNumber] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadKioskData = useCallback(async () => {
    if (!sessionId) {
      setErrorMessage('Missing session ID in URL.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const [sessionRes, attendanceRes] = await Promise.all([
        supabase.from('sessions').select('*').eq('id', sessionId).single(),
        supabase.from('attendance').select('*').eq('session_id', sessionId),
      ]);

      if (sessionRes.error) {
        throw new Error(sessionRes.error.message);
      }
      if (attendanceRes.error) {
        throw new Error(attendanceRes.error.message);
      }

      setSession((sessionRes.data ?? null) as AttendanceSession | null);
      setRecords((attendanceRes.data ?? []) as AttendanceRecord[]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load kiosk session.'
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadKioskData();
  }, [loadKioskData]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const cleanName = studentName.trim();
    const cleanMatric = matricNumber.trim().toUpperCase();

    if (!cleanName || !cleanMatric) {
      setErrorMessage('Enter both student full name and matric number.');
      return;
    }

    if (!sessionId) {
      setErrorMessage('Session ID is missing.');
      return;
    }

    setSubmitting(true);

    const { data, error } = await supabase
      .from('attendance')
      .insert({
        session_id: sessionId,
        student_name: cleanName,
        matric_number: cleanMatric,
        status: 'present',
      })
      .select()
      .single();

    setSubmitting(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    if (data) {
      setRecords((prev) => [data as AttendanceRecord, ...prev]);
    }

    setStudentName('');
    setMatricNumber('');
    setStatusMessage(`Attendance marked for ${cleanName} (${cleanMatric}).`);
  };

  const isSessionClosed = session?.status === 'closed';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/instructor"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Instructor Console
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Attendance Kiosk
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Session ID: {sessionId || 'Not provided'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {session && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                session.status === 'open'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {session.status}
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadKioskData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-4 w-4" />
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
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          Loading session details...
        </div>
      ) : !session ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <p className="text-sm text-slate-300">
            Session not found or unavailable.
          </p>
          <button
            type="button"
            onClick={() => router.push('/instructor')}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            Return to Instructor Console
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Student Check-In</h2>
              <span className="text-xs text-slate-400">
                {session.course_code || 'Session'}
                {session.level ? ` • ${session.level}L` : ''}
              </span>
            </div>

            {isSessionClosed ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-sm text-amber-200">
                This attendance session is closed. New check-ins are disabled.
              </div>
            ) : (
              <form onSubmit={handleCheckIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="e.g. Tunde Adeyemi"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Matric Number
                  </label>
                  <input
                    type="text"
                    value={matricNumber}
                    onChange={(e) => setMatricNumber(e.target.value)}
                    placeholder="e.g. MTU/23/0012"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4" />
                  {submitting ? 'Recording Attendance...' : 'Mark Present'}
                </button>
              </form>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Recorded Check-Ins</h2>
              <span className="text-xs font-semibold text-emerald-400">
                {records.length} present
              </span>
            </div>

            {records.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                No students checked in yet for this session.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60 max-h-96 overflow-y-auto">
                {records.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {item.student_name || 'Student'}
                      </p>
                      <p className="text-slate-400">
                        {item.matric_number || 'Matric N/A'}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                      {item.status || 'present'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function AttendanceKioskPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
        <AppNavbar />
      </Suspense>
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
              Loading kiosk session...
            </div>
          }
        >
          <KioskSessionContent />
        </Suspense>
      </main>
    </div>
  );
}