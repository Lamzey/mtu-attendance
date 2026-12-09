'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Barcode,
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
      new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.3 })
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
  let candidate: unknown[] | null = null;

  if (Array.isArray(raw)) {
    candidate = raw;
  } else if (raw && typeof raw === 'object') {
    candidate = Object.values(raw as Record<string, unknown>);
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        candidate = parsed;
      } else if (parsed && typeof parsed === 'object') {
        candidate = Object.values(parsed as Record<string, unknown>);
      }
    } catch {
      const parts = trimmed
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => Number(s.trim()));
      const valid = parts.filter((n) => Number.isFinite(n));
      return valid.length === 128 ? valid : null;
    }
  }

  if (!candidate) return null;

  const nums = candidate.filter(
    (n): n is number => typeof n === 'number' && Number.isFinite(n)
  );
  return nums.length === 128 ? nums : null;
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

interface CourseInfo {
  id: string;
  college_id?: string | null;
  department_id?: string | null;
  level?: number | string | null;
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
  barcode?: string | null;
  student_code?: string | null;
  department_id?: string | null;
  college_id?: string | null;
  level?: number | string | null;
  face_vector?: unknown;
  face_descriptor?: unknown;
  descriptor?: unknown;
  embedding?: unknown;
  face_embedding?: unknown;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

type ScanMode = 'face' | 'barcode';

const MATCH_THRESHOLD = 0.62;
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

function getStudentName(student: EnrolledStudentFace): string {
  return (
    student.full_name ||
    student.student_name ||
    student.name ||
    'Registered Student'
  ).trim();
}

function getStudentMatric(student: EnrolledStudentFace): string {
  return String(student.matric_number ?? student.matric_no ?? '')
    .trim()
    .toUpperCase();
}

function getStudentBarcodeTokens(student: EnrolledStudentFace): string[] {
  return [
    student.matric_number,
    student.matric_no,
    student.barcode,
    student.student_code,
    student.id,
  ]
    .filter((v): v is string => Boolean(v && String(v).trim()))
    .map((v) => String(v).trim().toUpperCase());
}

function getRecordIdentifier(record: AttendanceRecord): string {
  const raw =
    record.matric_number ??
    record.matric_no ??
    record.student_id ??
    '';
  return String(raw).trim().toUpperCase();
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
  const [courseMeta, setCourseMeta] = useState<CourseInfo | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [enrolledFaces, setEnrolledFaces] = useState<EnrolledStudentFace[]>([]);

  // Face ID is default; barcode scanning is an optional mode
  const [scanMode, setScanMode] = useState<ScanMode>('face');
  const [manualBarcode, setManualBarcode] = useState<string>('');
  const [barcodeSupported, setBarcodeSupported] = useState<boolean>(false);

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
    if (typeof window !== 'undefined') {
      const win = window as unknown as { BarcodeDetector?: BarcodeDetectorConstructorLike };
      setBarcodeSupported(Boolean(win.BarcodeDetector));
    }
  }, []);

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
      if (scanMode === 'face') {
        await loadFaceRecognitionModels('/models');
        setModelsReady(true);
      }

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
  }, [scanMode]);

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

      const loadedSession = (sessionRes.data ?? null) as AttendanceSession | null;
      setSession(loadedSession);
      setRecords((attendanceRes.data ?? []) as AttendanceRecord[]);

      if (loadedSession?.course_id) {
        const courseRes = await supabase
          .from('courses')
          .select('id, college_id, department_id, level')
          .eq('id', loadedSession.course_id)
          .single();
        if (!courseRes.error && courseRes.data) {
          setCourseMeta(courseRes.data as CourseInfo);
        } else {
          setCourseMeta(null);
        }
      } else {
        setCourseMeta(null);
      }

      if (!studentsRes.error) {
        const loadedStudents = (studentsRes.data ?? []) as EnrolledStudentFace[];
        setEnrolledFaces(loadedStudents);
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

  // Filter students using session options, falling back to enrolledFaces if no cohort rows match
  const eligibleStudents = React.useMemo(() => {
    if (!session) return [];

    const targetCollegeId = String(
      session.college_id ?? courseMeta?.college_id ?? ''
    ).trim();
    const targetDeptId = String(
      session.department_id ?? courseMeta?.department_id ?? ''
    ).trim();
    const targetLevel = normalizeLevel(session.level ?? courseMeta?.level ?? null);

    if (!targetCollegeId && !targetDeptId && targetLevel === null) {
      return enrolledFaces;
    }

    const filtered = enrolledFaces.filter((student) => {
      if (targetCollegeId && student.college_id) {
        if (String(student.college_id).trim() !== targetCollegeId) return false;
      }
      if (targetDeptId && student.department_id) {
        if (String(student.department_id).trim() !== targetDeptId) return false;
      }
      if (targetLevel !== null && student.level != null) {
        const studentLevel = normalizeLevel(student.level);
        if (studentLevel !== null && studentLevel !== targetLevel) return false;
      }
      return true;
    });

    return filtered.length > 0 ? filtered : enrolledFaces;
  }, [courseMeta, enrolledFaces, session]);

  const isStudentInEligibleCohort = useCallback(
    (student: EnrolledStudentFace): boolean =>
      eligibleStudents.some((s) => s.id === student.id),
    [eligibleStudents]
  );

  const resolveStudentForRecord = useCallback(
    (record: AttendanceRecord): EnrolledStudentFace | undefined => {
      return eligibleStudents.find((s) => {
        if (record.student_id && s.id === record.student_id) return true;
        const recMatric = String(record.matric_number ?? record.matric_no ?? '')
          .trim()
          .toUpperCase();
        const stuMatric = getStudentMatric(s);
        return Boolean(recMatric && stuMatric && recMatric === stuMatric);
      });
    },
    [eligibleStudents]
  );

  const eligibleRecords = React.useMemo(() => {
    return records.filter((r) => {
      if (r.student_id) {
        return eligibleStudents.some((s) => s.id === r.student_id);
      }
      const recMatric = String(r.matric_number ?? r.matric_no ?? '')
        .trim()
        .toUpperCase();
      if (!recMatric) return false;
      return eligibleStudents.some((s) => getStudentMatric(s) === recMatric);
    });
  }, [eligibleStudents, records]);

  const presentRecords = eligibleRecords.filter(
    (r) => (r.status || 'present').toLowerCase() === 'present'
  );
  const absentRecords = eligibleRecords.filter(
    (r) => (r.status || '').toLowerCase() === 'absent'
  );

  const isStudentAccountedFor = useCallback(
    (student: EnrolledStudentFace): boolean => {
      const stuMatric = getStudentMatric(student);
      return eligibleRecords.some((r) => {
        if (r.student_id && r.student_id === student.id) return true;
        const recMatric = String(r.matric_number ?? r.matric_no ?? '')
          .trim()
          .toUpperCase();
        return Boolean(stuMatric && recMatric && recMatric === stuMatric);
      });
    },
    [eligibleRecords]
  );

  const remainingStudents = eligibleStudents.filter(
    (student) => !isStudentAccountedFor(student)
  );

  const openedAtMs = session?.opened_at ? Date.parse(session.opened_at) : Number.NaN;
  const deadlineMs = Number.isFinite(openedAtMs)
    ? openedAtMs + SESSION_DURATION_MS
    : Number.NaN;
  const timeLeftMs = Number.isFinite(deadlineMs) ? deadlineMs - nowMs : Number.NaN;
  const isTwoHoursElapsed = Number.isFinite(timeLeftMs) && timeLeftMs <= 0;

  const recordStudentCheckIn = useCallback(
    async (student: EnrolledStudentFace, methodLabel: 'Face ID' | 'Barcode') => {
      if (!session || !sessionId) return;

      if (!isStudentInEligibleCohort(student)) {
        setErrorMessage(
          `${getStudentName(student)} does not match the department/level selected for this session.`
        );
        return;
      }

      const studentName = getStudentName(student);
      const matricNumber = getStudentMatric(student);

      const alreadyCheckedIn = eligibleRecords.some((r) => {
        const recId = getRecordIdentifier(r);
        return (
          (matricNumber && recId === matricNumber) ||
          recId === student.id.toUpperCase() ||
          (r.student_id && r.student_id === student.id)
        );
      });

      if (alreadyCheckedIn) {
        setStatusMessage(
          `${studentName}${matricNumber ? ` (${matricNumber})` : ''} is already marked present.`
        );
        return;
      }

      const candidatePayload: Record<string, unknown> = {
        session_id: sessionId,
        student_id: student.id,
        student_name: studentName,
        matric_number: matricNumber || 'N/A',
        matric_no: matricNumber || 'N/A',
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

      setErrorMessage(null);
      setStatusMessage(
        `${methodLabel} matched: ${studentName}${matricNumber ? ` (${matricNumber})` : ''} marked present.`
      );
    },
    [eligibleRecords, isStudentInEligibleCohort, session, sessionId]
  );

  const markRemainingAsAbsent = useCallback(
    async (isAutomatic: boolean) => {
      if (!session || !sessionId || markingAbsent) return;
      if (remainingStudents.length === 0) {
        if (!isAutomatic) {
          setStatusMessage('All eligible session students are already accounted for.');
        }
        return;
      }

      setMarkingAbsent(true);
      if (!isAutomatic) setErrorMessage(null);

      try {
        const insertedRows: AttendanceRecord[] = [];

        for (const student of remainingStudents) {
          const studentName = getStudentName(student);
          const matric = getStudentMatric(student);

          const candidatePayload: Record<string, unknown> = {
            session_id: sessionId,
            student_id: student.id,
            student_name: studentName,
            matric_number: matric || 'N/A',
            matric_no: matric || 'N/A',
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
    [markingAbsent, remainingStudents, session, sessionId, stopCamera]
  );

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

  const matchBarcodeValue = useCallback(
    async (rawCode: string, silentIfEmpty: boolean) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) {
        if (!silentIfEmpty) {
          setErrorMessage('Enter or scan a student barcode or matric number.');
        }
        return;
      }

      if (!session || session.status === 'closed' || isTwoHoursElapsed) {
        setErrorMessage('This attendance session is closed.');
        return;
      }

      const matched = eligibleStudents.find((student) =>
        getStudentBarcodeTokens(student).includes(normalized)
      );

      if (!matched) {
        const outsideCohort = enrolledFaces.find((student) =>
          getStudentBarcodeTokens(student).includes(normalized)
        );
        setErrorMessage(
          outsideCohort
            ? `${getStudentName(outsideCohort)} belongs to a different department or level than this session.`
            : `No eligible student found matching code "${normalized}".`
        );
        return;
      }

      await recordStudentCheckIn(matched, 'Barcode');
      setManualBarcode('');
    },
    [eligibleStudents, enrolledFaces, isTwoHoursElapsed, recordStudentCheckIn, session]
  );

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
        if (scanMode === 'barcode') {
          const win = window as unknown as {
            BarcodeDetector?: BarcodeDetectorConstructorLike;
          };
          if (!win.BarcodeDetector) {
            if (!silentIfNoFace) {
              setErrorMessage(
                'Browser BarcodeDetector is not supported here. Use the barcode input box below.'
              );
            }
            return;
          }

          await waitForVideoReady(videoEl);
          const detector = new win.BarcodeDetector({
            formats: [
              'code_128',
              'code_39',
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'qr_code',
            ],
          });
          const detected = await detector.detect(videoEl);
          const codeValue = detected.find((d) => d.rawValue?.trim())?.rawValue ?? '';
          if (!codeValue) {
            if (!silentIfNoFace) {
              setErrorMessage('No barcode detected in camera frame.');
            }
            return;
          }
          await matchBarcodeValue(codeValue, true);
          return;
        }

        await loadFaceRecognitionModels('/models');
        setModelsReady(true);

        const liveDescriptor = await extractFaceDescriptor(videoEl);
        if (!liveDescriptor) {
          if (!silentIfNoFace) {
            setErrorMessage('No face detected. Move closer and face the camera directly.');
          }
          return;
        }

        let bestStudent: EnrolledStudentFace | null = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        let validDescriptorCount = 0;

        for (const student of eligibleStudents) {
          const storedDescriptor = getStudentStoredVector(student);
          if (!storedDescriptor) continue;
          validDescriptorCount += 1;

          if (storedDescriptor.length !== liveDescriptor.length) {
            continue;
          }

          const dist = euclideanDistance(liveDescriptor, storedDescriptor);
          if (dist < bestDistance) {
            bestDistance = dist;
            bestStudent = student;
          }
        }

        if (Number.isFinite(bestDistance)) {
          setLastDistance(Number(bestDistance.toFixed(3)));
        }

        const allVectorsCount = enrolledFaces.filter((s) =>
          Boolean(getStudentStoredVector(s))
        ).length;

        if (!bestStudent || bestDistance > MATCH_THRESHOLD) {
          if (!silentIfNoFace) {
            setErrorMessage(
              validDescriptorCount === 0
                ? allVectorsCount > 0
                  ? `No 128-D vectors matched the session's dept/level filter (${allVectorsCount} total enrolled with vectors).`
                  : 'No valid 128-D face vectors found for registered students.'
                : `Face did not match eligible students (closest distance: ${
                    Number.isFinite(bestDistance) ? bestDistance.toFixed(3) : 'N/A'
                  }).`
            );
          }
          return;
        }

        await recordStudentCheckIn(bestStudent, 'Face ID');
      } catch (err) {
        if (!silentIfNoFace) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Attendance check-in failed.'
          );
        }
      } finally {
        scanBusyRef.current = false;
        setScanning(false);
      }
    },
    [
      cameraActive,
      eligibleStudents,
      enrolledFaces,
      isTwoHoursElapsed,
      matchBarcodeValue,
      recordStudentCheckIn,
      scanMode,
      session,
    ]
  );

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

  const parsedVectorsCount = eligibleStudents.filter((s) =>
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
            Attendance Kiosk
          </h1>
          <p className="text-xs font-mono text-slate-400 mt-1">
            Session ID: {sessionId || 'Not provided'} • Mode:{' '}
            {scanMode === 'face' ? 'Face ID (Default)' : 'Barcode (Optional)'} • Vectors:{' '}
            {parsedVectorsCount}/{eligibleStudents.length}
            {lastDistance !== null && scanMode === 'face'
              ? ` • Last Dist: ${lastDistance}`
              : ''}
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
            {presentRecords.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">People Left</p>
          <p className="mt-1 text-2xl font-bold text-amber-300">
            {remainingStudents.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Marked Absent</p>
          <p className="mt-1 text-2xl font-bold text-rose-400">
            {absentRecords.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Session Students</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {eligibleStudents.length}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                {scanMode === 'face' ? 'Live Face Scanner' : 'Barcode Scanner (Optional)'}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setScanMode('face');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    scanMode === 'face'
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <ScanFace className="h-3.5 w-3.5" />
                  <span>Face ID</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScanMode('barcode');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    scanMode === 'barcode'
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Barcode className="h-3.5 w-3.5" />
                  <span>Barcode</span>
                </button>
              </div>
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
                    ? scanMode === 'face'
                      ? 'Scanning face...'
                      : 'Scanning barcode...'
                    : autoScanEnabled
                      ? scanMode === 'face'
                        ? 'Auto-scanning face'
                        : 'Auto-scanning barcode'
                      : 'Auto-scan paused'}
                </div>
              )}
            </div>

            {scanMode === 'barcode' && !isSessionClosed && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void matchBarcodeValue(manualBarcode, false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={manualBarcode}
                  onChange={(e) => setManualBarcode(e.target.value)}
                  placeholder={
                    barcodeSupported
                      ? 'Scan barcode or type matric / code...'
                      : 'Type or scan matric / barcode...'
                  }
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  Match Code
                </button>
              </form>
            )}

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
                      {scanMode === 'face' ? (
                        <ScanFace className="h-4 w-4" />
                      ) : (
                        <Barcode className="h-4 w-4" />
                      )}
                      {scanning
                        ? 'Scanning...'
                        : scanMode === 'face'
                          ? 'Scan Face Now'
                          : 'Scan Barcode Now'}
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

            {remainingStudents.length > 0 && (
              <button
                type="button"
                disabled={markingAbsent}
                onClick={() => void markRemainingAsAbsent(false)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/40 disabled:opacity-50"
              >
                <UserX className="h-4 w-4" />
                {markingAbsent
                  ? 'Marking Remaining Absent...'
                  : `Mark ${remainingStudents.length} Remaining Student(s) Absent Now`}
              </button>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">
                Attendance Log ({presentRecords.length} marked • {remainingStudents.length} left)
              </h2>
              <span className="text-xs font-semibold text-emerald-400">
                {eligibleRecords.length} total
              </span>
            </div>

            {eligibleRecords.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                No attendance records logged yet. {remainingStudents.length} session student(s) left.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60 max-h-96 overflow-y-auto">
                {eligibleRecords.map((item) => {
                  const matchedStudent = resolveStudentForRecord(item);
                  const displayName =
                    (matchedStudent ? getStudentName(matchedStudent) : '') ||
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