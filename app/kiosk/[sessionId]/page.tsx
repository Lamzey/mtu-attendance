'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  ScanFace,
  StopCircle,
  UserX,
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

async function waitForVideoReady(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Camera stream timed out before frames were ready.'));
    }, 8000);

    const onReady = () => {
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        cleanup();
        resolve();
      }
    };

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('playing', onReady);
    };

    video.addEventListener('loadedmetadata', onReady);
    video.addEventListener('canplay', onReady);
    video.addEventListener('playing', onReady);
  });
}

export async function extractFaceDescriptor(
  videoElement: HTMLVideoElement
): Promise<number[] | null> {
  if (typeof window === 'undefined') return null;

  await waitForVideoReady(videoElement);
  const faceapi = await getFaceApi();

  const detection = await faceapi
    .detectSingleFace(
      videoElement,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.35 })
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
  if (Array.isArray(raw)) {
    const nums = raw.filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n)
    );
    return nums.length === 128 ? nums : null;
  }

  if (raw && typeof raw === 'object') {
    const entries: unknown[] = Object.values(raw as Record<string, unknown>);
    const nums = entries.filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n)
    );
    return nums.length === 128 ? nums : null;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parseDescriptor(parsed);
    } catch {
      const parts = trimmed
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => Number(s.trim()));
      const valid = parts.filter((n) => Number.isFinite(n));
      return valid.length === 128 ? valid : null;
    }
  }

  return null;
}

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

interface AttendanceRecord {
  id: string;
  session_id: string;
  student_name?: string | null;
  matric_number?: string | null;
  matric_no?: string | null;
  student_id?: string | null;
  status?: string | null;
  marked_at?: string | null;
}

interface EnrolledStudentFace {
  id: string;
  full_name?: string | null;
  student_name?: string | null;
  name?: string | null;
  matric_number?: string | null;
  matric_no?: string | null;
  department_id?: string | null;
  college_id?: string | null;
  level?: number | string | null;
  face_vector?: unknown;
  face_descriptor?: unknown;
  descriptor?: unknown;
  embedding?: unknown;
  face_embedding?: unknown;
}

// Strict threshold so unknown faces are rejected rather than falsely matched
const MATCH_THRESHOLD = 0.48;
const SESSION_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours

function getStudentStoredVector(student: EnrolledStudentFace): number[] | null {
  return parseDescriptor(
    student.face_vector ??
      student.face_descriptor ??
      student.descriptor ??
      student.embedding ??
      student.face_embedding
  );
}

function getStudentName(student: EnrolledStudentFace): string | null {
  const val = (
    student.full_name ||
    student.student_name ||
    student.name ||
    ''
  ).trim();
  return val || null;
}

function getStudentMatric(student: EnrolledStudentFace): string {
  return String(student.matric_number ?? student.matric_no ?? '')
    .trim()
    .toUpperCase();
}

function formatRemainingTime(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
    2,
    '0'
  )}:${String(seconds).padStart(2, '0')}`;
}

function KioskSessionContent() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId ?? '';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanBusyRef = useRef<boolean>(false);
  const autoAbsentRanRef = useRef<boolean>(false);

  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [enrolledFaces, setEnrolledFaces] = useState<EnrolledStudentFace[]>([]);

  const [modelsReady, setModelsReady] = useState<boolean>(modelsLoaded);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [autoScanEnabled, setAutoScanEnabled] = useState<boolean>(true);
  const [scanning, setScanning] = useState<boolean>(false);
  const [markingAbsent, setMarkingAbsent] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastDistance, setLastDistance] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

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

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Camera API is unavailable in this browser or context.');
      return;
    }

    try {
      await loadFaceRecognitionModels('/models');
      setModelsReady(true);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        await waitForVideoReady(videoRef.current);
      }
      setCameraActive(true);
    } catch (err) {
      setCameraActive(false);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not start camera or load face recognition models.'
      );
    }
  }, []);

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

  // Registered students eligible for this session (strictly from `students` table)
  const registeredStudents = React.useMemo(() => {
    if (!session) return enrolledFaces;
    const sessionLevel = normalizeLevel(session.level);

    return enrolledFaces.filter((student) => {
      if (session.department_id && student.department_id) {
        if (student.department_id !== session.department_id) return false;
      }
      if (sessionLevel !== null && student.level != null) {
        if (normalizeLevel(student.level) !== sessionLevel) return false;
      }
      return true;
    });
  }, [enrolledFaces, session]);

  const findRegisteredStudentForRecord = useCallback(
    (record: AttendanceRecord): EnrolledStudentFace | undefined => {
      return registeredStudents.find((s) => {
        if (record.student_id && s.id === record.student_id) return true;
        const recMatric = String(record.matric_number ?? record.matric_no ?? '')
          .trim()
          .toUpperCase();
        const stuMatric = getStudentMatric(s);
        return Boolean(recMatric && stuMatric && recMatric === stuMatric);
      });
    },
    [registeredStudents]
  );

  // Only count present records that match an actual registered student
  const presentRecords = React.useMemo(() => {
    return records.filter((r) => {
      if ((r.status || 'present').toLowerCase() !== 'present') return false;
      return Boolean(findRegisteredStudentForRecord(r));
    });
  }, [findRegisteredStudentForRecord, records]);

  const absentRecords = React.useMemo(() => {
    return records.filter(
      (r) => (r.status || '').toLowerCase() === 'absent'
    );
  }, [records]);

  const isStudentMarkedPresent = useCallback(
    (student: EnrolledStudentFace): boolean => {
      const stuMatric = getStudentMatric(student);
      return presentRecords.some((r) => {
        if (r.student_id && r.student_id === student.id) return true;
        const recMatric = String(r.matric_number ?? r.matric_no ?? '')
          .trim()
          .toUpperCase();
        return Boolean(stuMatric && recMatric && stuMatric === stuMatric);
      });
    },
    [presentRecords]
  );

  const markedStudentsCount = React.useMemo(() => {
    return registeredStudents.filter((s) => isStudentMarkedPresent(s)).length;
  }, [isStudentMarkedPresent, registeredStudents]);

  // People left starts at registeredStudents.length and decreases as students are marked present
  const remainingStudents = React.useMemo(() => {
    return registeredStudents.filter((s) => !isStudentMarkedPresent(s));
  }, [isStudentMarkedPresent, registeredStudents]);

  const peopleLeftCount = Math.max(
    0,
    registeredStudents.length - markedStudentsCount
  );

  const openedAtMs = session?.opened_at ? Date.parse(session.opened_at) : Number.NaN;
  const deadlineMs = Number.isFinite(openedAtMs)
    ? openedAtMs + SESSION_DURATION_MS
    : Number.NaN;
  const timeLeftMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : Number.NaN;
  const isTwoHoursElapsed = Number.isFinite(timeLeftMs) && timeLeftMs <= 0;

  const markRemainingAsAbsent = useCallback(
    async (isAutomatic: boolean) => {
      if (!session || !sessionId || markingAbsent) return;
      if (remainingStudents.length === 0) {
        if (!isAutomatic) {
          setStatusMessage('All registered students are already marked.');
        }
        return;
      }

      setMarkingAbsent(true);
      if (!isAutomatic) setErrorMessage(null);

      try {
        const insertedRows: AttendanceRecord[] = [];

        for (const student of remainingStudents) {
          const alreadyHasAnyRecord = records.some((r) => {
            if (r.student_id && r.student_id === student.id) return true;
            const recMatric = String(r.matric_number ?? r.matric_no ?? '')
              .trim()
              .toUpperCase();
            const stuMatric = getStudentMatric(student);
            return Boolean(recMatric && stuMatric && recMatric === stuMatric);
          });
          if (alreadyHasAnyRecord) continue;

          const studentName = getStudentName(student);
          const matric = getStudentMatric(student);
          if (!studentName || !matric) continue;

          const candidatePayload: Record<string, unknown> = {
            session_id: sessionId,
            student_id: student.id,
            student_name: studentName,
            matric_number: matric,
            matric_no: matric,
            status: 'absent',
          };

          let insertRes = await supabase
            .from('attendance')
            .insert(candidatePayload)
            .select()
            .single();

          let attempts = 0;
          while (insertRes.error && attempts < 4) {
            const match = insertRes.error.message.match(
              /Could not find the '([^']+)' column of 'attendance'/
            );
            const missingCol = match?.[1];
            if (!missingCol || !(missingCol in candidatePayload)) {
              break;
            }
            delete candidatePayload[missingCol];
            attempts += 1;
            insertRes = await supabase
              .from('attendance')
              .insert(candidatePayload)
              .select()
              .single();
          }

          if (insertRes.error) {
            throw new Error(insertRes.error.message);
          }

          if (insertRes.data) {
            insertedRows.push(insertRes.data as AttendanceRecord);
          }
        }

        if (insertedRows.length > 0) {
          setRecords((prev) => [...insertedRows, ...prev]);
        }

        if (session.status === 'open') {
          await supabase
            .from('sessions')
            .update({ status: 'closed', closed_at: new Date().toISOString() })
            .eq('id', sessionId);
          setSession((prev) => (prev ? { ...prev, status: 'closed' } : prev));
        }

        stopCamera();
        setStatusMessage(
          `2-hour session ended: marked ${insertedRows.length} remaining student(s) as absent.`
        );
      } catch (err) {
        if (!isAutomatic) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to mark remaining students absent.'
          );
        }
      } finally {
        setMarkingAbsent(false);
      }
    },
    [markingAbsent, records, remainingStudents, session, sessionId, stopCamera]
  );

  // Automatically mark remaining students absent once 2 hours from session open have elapsed
  useEffect(() => {
    if (
      loading ||
      !session ||
      !isTwoHoursElapsed ||
      autoAbsentRanRef.current ||
      remainingStudents.length === 0
    ) {
      return;
    }
    autoAbsentRanRef.current = true;
    void markRemainingAsAbsent(true);
  }, [isTwoHoursElapsed, loading, markRemainingAsAbsent, remainingStudents.length, session]);

  const runFaceCheck = useCallback(
    async (silentIfNoFace: boolean) => {
      if (scanBusyRef.current) return;
      if (!session || session.status === 'closed' || isTwoHoursElapsed) {
        if (!silentIfNoFace) {
          setErrorMessage('This attendance session is closed.');
        }
        return;
      }

      const videoEl = videoRef.current;
      if (!videoEl || !cameraActive) {
        if (!silentIfNoFace) {
          setErrorMessage('Camera is not active.');
        }
        return;
      }

      scanBusyRef.current = true;
      setScanning(true);

      try {
        await loadFaceRecognitionModels('/models');
        setModelsReady(true);

        const liveDescriptor = await extractFaceDescriptor(videoEl);
        if (!liveDescriptor || liveDescriptor.length !== 128) {
          if (!silentIfNoFace) {
            setErrorMessage('No face detected. Move closer and face the camera directly.');
          }
          return;
        }

        let bestStudent: EnrolledStudentFace | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        let validDescriptorCount = 0;

        for (const student of registeredStudents) {
          const studentName = getStudentName(student);
          const studentMatric = getStudentMatric(student);
          if (!studentName || !studentMatric) continue;

          const storedDescriptor = getStudentStoredVector(student);
          if (!storedDescriptor) continue;
          validDescriptorCount += 1;

          const dist = euclideanDistance(liveDescriptor, storedDescriptor);
          if (dist < bestDistance) {
            bestDistance = dist;
            bestStudent = student;
          }
        }

        if (Number.isFinite(bestDistance)) {
          setLastDistance(Number(bestDistance.toFixed(3)));
        }

        // Strictly reject unknown or unverified faces
        if (!bestStudent || bestDistance > MATCH_THRESHOLD) {
          if (!silentIfNoFace) {
            setErrorMessage(
              validDescriptorCount === 0
                ? 'No valid 128-D face vectors found for registered students.'
                : `Unrecognized face — not in registered students (closest distance: ${
                    Number.isFinite(bestDistance) ? bestDistance.toFixed(3) : 'N/A'
                  }, max allowed: ${MATCH_THRESHOLD}).`
            );
          }
          return;
        }

        const studentName = getStudentName(bestStudent);
        const matricNumber = getStudentMatric(bestStudent);
        if (!studentName || !matricNumber) {
          if (!silentIfNoFace) {
            setErrorMessage('Matched student record is missing name or matric number.');
          }
          return;
        }

        setErrorMessage(null);

        if (isStudentMarkedPresent(bestStudent)) {
          setStatusMessage(`${studentName} (${matricNumber}) is already marked present.`);
          return;
        }

        const candidatePayload: Record<string, unknown> = {
          session_id: sessionId,
          student_id: bestStudent.id,
          student_name: studentName,
          matric_number: matricNumber,
          matric_no: matricNumber,
          status: 'present',
        };

        let insertRes = await supabase
          .from('attendance')
          .insert(candidatePayload)
          .select()
          .single();

        let attempts = 0;
        while (insertRes.error && attempts < 4) {
          const match = insertRes.error.message.match(
            /Could not find the '([^']+)' column of 'attendance'/
          );
          const missingCol = match?.[1];
          if (!missingCol || !(missingCol in candidatePayload)) {
            break;
          }
          delete candidatePayload[missingCol];
          attempts += 1;
          insertRes = await supabase
            .from('attendance')
            .insert(candidatePayload)
            .select()
            .single();
        }

        if (insertRes.error) {
          throw new Error(insertRes.error.message);
        }

        if (insertRes.data) {
          setRecords((prev) => [insertRes.data as AttendanceRecord, ...prev]);
        }

        setStatusMessage(
          `Verified & marked present: ${studentName} (${matricNumber}).`
        );
      } catch (err) {
        if (!silentIfNoFace) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Face ID check-in failed.'
          );
        }
      } finally {
        scanBusyRef.current = false;
        setScanning(false);
      }
    },
    [
      cameraActive,
      isStudentMarkedPresent,
      isTwoHoursElapsed,
      registeredStudents,
      session,
      sessionId,
    ]
  );

  // Start camera automatically once session is loaded, open, and within 2 hours
  useEffect(() => {
    if (
      loading ||
      !session ||
      session.status === 'closed' ||
      isTwoHoursElapsed ||
      cameraActive
    ) {
      return;
    }
    void startCamera();
  }, [cameraActive, isTwoHoursElapsed, loading, session, startCamera]);

  // Continuous automatic face scanning loop by default
  useEffect(() => {
    if (
      !cameraActive ||
      !autoScanEnabled ||
      !session ||
      session.status === 'closed' ||
      isTwoHoursElapsed
    ) {
      return;
    }

    const initialTimer = window.setTimeout(() => {
      void runFaceCheck(true);
    }, 1200);

    const interval = window.setInterval(() => {
      void runFaceCheck(true);
    }, 2200);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [autoScanEnabled, cameraActive, isTwoHoursElapsed, runFaceCheck, session]);

  const parsedVectorsCount = registeredStudents.filter((s) =>
    Boolean(getStudentStoredVector(s))
  ).length;

  const isSessionClosed = session?.status === 'closed' || isTwoHoursElapsed;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/instructor"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Lecturer Console
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Face ID Attendance Kiosk
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Session ID: {sessionId || 'Not provided'} • Models:{' '}
            {modelsReady ? 'Ready' : 'Loading'} • Vectors: {parsedVectorsCount}/
            {registeredStudents.length} • Max Dist: {MATCH_THRESHOLD}
            {lastDistance !== null ? ` • Last Dist: ${lastDistance}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {Number.isFinite(timeLeftMs) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-mono text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {isTwoHoursElapsed
                  ? '2h Window Ended'
                  : `2h Left: ${formatRemainingTime(timeLeftMs)}`}
              </span>
            </span>
          )}
          {session && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                session.status === 'open' && !isTwoHoursElapsed
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {isTwoHoursElapsed ? 'closed (2h)' : session.status}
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

      {/* Attendance Summary Counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Marked Present</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">
            {markedStudentsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">People Left</p>
          <p className="mt-1 text-2xl font-bold text-amber-300">
            {peopleLeftCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Marked Absent</p>
          <p className="mt-1 text-2xl font-bold text-rose-400">
            {absentRecords.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Registered Students</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {registeredStudents.length}
          </p>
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
            Return to Lecturer Console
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
                  {isSessionClosed
                    ? 'Session closed.'
                    : 'Starting camera automatically...'}
                </p>
              )}
              {cameraActive && (
                <div className="absolute bottom-2.5 left-2.5 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-emerald-300 border border-slate-800">
                  {scanning
                    ? 'Scanning face...'
                    : autoScanEnabled
                      ? 'Auto-scanning active'
                      : 'Auto-scan paused'}
                </div>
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
                      onClick={() => void runFaceCheck(false)}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <ScanFace className="h-4 w-4" />
                      {scanning ? 'Scanning Face...' : 'Scan Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoScanEnabled((prev) => !prev)}
                      className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {autoScanEnabled ? 'Pause Auto' : 'Resume Auto'}
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <StopCircle className="h-4 w-4" />
                      Stop
                    </button>
                  </>
                )}
              </div>
            )}

            {peopleLeftCount > 0 && (
              <button
                type="button"
                disabled={markingAbsent}
                onClick={() => void markRemainingAsAbsent(false)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/40 disabled:opacity-50"
              >
                <UserX className="h-4 w-4" />
                {markingAbsent
                  ? 'Marking Remaining Absent...'
                  : `Mark ${peopleLeftCount} Remaining Student(s) Absent Now`}
              </button>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                Attendance Log ({markedStudentsCount} marked • {peopleLeftCount} left)
              </h2>
              <span className="text-xs font-semibold text-emerald-400">
                {records.length} total
              </span>
            </div>

            {records.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                No attendance records logged yet. {peopleLeftCount} registered student(s) left.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60 max-h-96 overflow-y-auto">
                {records.map((item) => {
                  const matchedStudent = findRegisteredStudentForRecord(item);
                  const displayName =
                    (matchedStudent ? getStudentName(matchedStudent) : null) ||
                    item.student_name ||
                    'Student';
                  const displayMatric =
                    (matchedStudent ? getStudentMatric(matchedStudent) : '') ||
                    item.matric_number ||
                    item.matric_no ||
                    'Matric N/A';
                  const displayLevel = matchedStudent?.level
                    ? ` • ${matchedStudent.level}L`
                    : '';
                  const isAbsent = (item.status || '').toLowerCase() === 'absent';

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{displayName}</p>
                        <p className="text-slate-400">
                          {displayMatric}
                          {displayLevel}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ${
                          isAbsent
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {item.status || 'present'}
                      </span>
                    </div>
                  );
                })}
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