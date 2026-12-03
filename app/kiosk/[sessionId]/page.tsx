'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  RefreshCw,
  ScanFace,
  StopCircle,
} from 'lucide-react';
import AppNavbar from '../../components/AppNavbar';
import { supabase } from '../../../src/lib/supabase';

let faceapiModule: typeof import('@vladmandic/face-api') | null = null;
let modelsLoaded = false;

async function getFaceApi() {
  if (typeof window === 'undefined') {
    throw new Error('Face recognition must run in the browser.');
  }
  if (!faceapiModule) {
    faceapiModule = await import('@vladmandic/face-api');
  }
  return faceapiModule;
}

export async function loadFaceRecognitionModels(modelPath = '/models'): Promise<void> {
  if (typeof window === 'undefined' || modelsLoaded) return;

  const faceapi = await getFaceApi();

  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(modelPath),
    faceapi.nets.faceLandmark68Net.loadFromUri(modelPath),
    faceapi.nets.faceRecognitionNet.loadFromUri(modelPath),
  ]);

  modelsLoaded = true;
}

export async function extractFaceDescriptor(
  videoElement: HTMLVideoElement
): Promise<number[] | null> {
  if (typeof window === 'undefined') return null;

  const faceapi = await getFaceApi();

  const detection = await faceapi
    .detectSingleFace(
      videoElement,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
    )
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  return Array.from(detection.descriptor);
}

function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function parseDescriptor(raw: unknown): number[] | null {
  if (Array.isArray(raw) && raw.every((n) => typeof n === 'number')) {
    return raw;
  }
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((n) => typeof n === 'number')) {
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return null;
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

interface EnrolledStudentFace {
  id: string;
  full_name?: string | null;
  student_name?: string | null;
  matric_number?: string | null;
  face_descriptor?: unknown;
  descriptor?: unknown;
  embedding?: unknown;
}

const MATCH_THRESHOLD = 0.55;

function KioskSessionContent() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId ?? '';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [enrolledFaces, setEnrolledFaces] = useState<EnrolledStudentFace[]>([]);

  const [modelsReady, setModelsReady] = useState<boolean>(modelsLoaded);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [scanning, setScanning] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Camera API is unavailable in this browser or context.');
      return;
    }

    try {
      await loadFaceRecognitionModels('/models');
      setModelsReady(true);

      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not start camera or load face recognition models.'
      );
    }
  }, [stopCamera]);

  const loadKioskData = useCallback(async () => {
    if (!sessionId) {
      setErrorMessage('Missing session ID in URL.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const [sessionRes, attendanceRes, studentsRes] = await Promise.all([
        supabase.from('sessions').select('*').eq('id', sessionId).single(),
        supabase.from('attendance').select('*').eq('session_id', sessionId),
        supabase.from('students').select('*'),
      ]);

      if (sessionRes.error) {
        throw new Error(sessionRes.error.message);
      }
      if (attendanceRes.error) {
        throw new Error(attendanceRes.error.message);
      }

      setSession((sessionRes.data ?? null) as AttendanceSession | null);
      setRecords((attendanceRes.data ?? []) as AttendanceRecord[]);

      // If students table isn't used or has no rows, fall back gracefully without blocking kiosk
      if (!studentsRes.error) {
        setEnrolledFaces((studentsRes.data ?? []) as EnrolledStudentFace[]);
      }

      if (!modelsLoaded) {
        await loadFaceRecognitionModels('/models');
        setModelsReady(true);
      }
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
    return () => {
      stopCamera();
    };
  }, [loadKioskData, stopCamera]);

  const handleScanAndCheckIn = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!session || session.status === 'closed') {
      setErrorMessage('This attendance session is closed.');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl || !cameraActive) {
      setErrorMessage('Start the camera before scanning a face.');
      return;
    }

    setScanning(true);

    try {
      await loadFaceRecognitionModels('/models');
      setModelsReady(true);

      const liveDescriptor = await extractFaceDescriptor(videoEl);
      if (!liveDescriptor) {
        setErrorMessage('No face detected. Look directly at the camera and try again.');
        return;
      }

      let bestStudent: EnrolledStudentFace | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (const student of enrolledFaces) {
        const storedDescriptor = parseDescriptor(
          student.face_descriptor ?? student.descriptor ?? student.embedding
        );
        if (!storedDescriptor) continue;

        const dist = euclideanDistance(liveDescriptor, storedDescriptor);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestStudent = student;
        }
      }

      if (!bestStudent || bestDistance > MATCH_THRESHOLD) {
        setErrorMessage(
          enrolledFaces.length === 0
            ? 'No registered student face descriptors found in database.'
            : 'Face not recognized. Ensure the student is registered and try again.'
        );
        return;
      }

      const studentName =
        bestStudent.full_name || bestStudent.student_name || 'Registered Student';
      const matricNumber = (bestStudent.matric_number || '').toUpperCase();

      const alreadyCheckedIn =
        matricNumber &&
        records.some((r) => (r.matric_number || '').toUpperCase() === matricNumber);

      if (alreadyCheckedIn) {
        setStatusMessage(`${studentName} (${matricNumber}) is already marked present.`);
        return;
      }

      const { data, error } = await supabase
        .from('attendance')
        .insert({
          session_id: sessionId,
          student_name: studentName,
          matric_number: matricNumber || 'N/A',
          status: 'present',
        })
        .select()
        .single();

      if (error) {
        throw new Error(error.message);
      }

      if (data) {
        setRecords((prev) => [data as AttendanceRecord, ...prev]);
      }

      setStatusMessage(
        `Face ID matched: ${studentName} (${matricNumber || 'N/A'}) marked present.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Face ID check-in failed.'
      );
    } finally {
      setScanning(false);
    }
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
            Face ID Attendance Kiosk
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Session ID: {sessionId || 'Not provided'} • Models:{' '}
            {modelsReady ? 'Ready' : 'Loading'}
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
          <p className="text-sm text-slate-300">Session not found or unavailable.</p>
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
              <h2 className="text-base font-semibold text-white">Live Face Scanner</h2>
              <span className="text-xs text-slate-400">
                {session.course_code || 'Session'}
                {session.level ? ` • ${session.level}L` : ''}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950 aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              {!cameraActive && (
                <p className="text-xs text-slate-400 px-4 text-center">
                  Camera is off. Click <span className="text-white">Start Camera</span> to begin Face ID check-in.
                </p>
              )}
            </div>

            {isSessionClosed ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-sm text-amber-200">
                This attendance session is closed. New check-ins are disabled.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => void handleScanAndCheckIn()}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <ScanFace className="h-4 w-4" />
                      {scanning ? 'Scanning Face...' : 'Scan Face & Mark Present'}
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <StopCircle className="h-4 w-4" />
                      Stop
                    </button>
                  </>
                )}
              </div>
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