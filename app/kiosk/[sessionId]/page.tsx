'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  ScanFace,
  Square,
  Users,
} from 'lucide-react';
import AppNavbar from '../../components/AppNavbar';
import { supabase } from '../../../src/lib/supabase';
import { extractFaceDescriptor, loadFaceRecognitionModels } from '../../../src/lib/faceModels';
import type {
  AttendanceSession,
  Course,
  MatchedStudentResult,
} from '../../../src/types/attendance';

const MATCH_THRESHOLD = 0.85;
const SCAN_INTERVAL_MS = 650;
const SUCCESS_DISPLAY_MS = 2500;

interface KioskMatchedCard {
  student_id: string;
  matric_no: string;
  full_name: string;
  level: number;
  similarity: number;
  alreadyMarked: boolean;
}

export default function AttendanceKioskPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId ?? '';

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProcessingRef = useRef(false);
  const pausedForMatchRef = useRef(false);

  const [loadingInit, setLoadingInit] = useState(true);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [presentCount, setPresentCount] = useState(0);
  const [matchedCard, setMatchedCard] = useState<KioskMatchedCard | null>(null);
  const [statusNote, setStatusNote] = useState<string>('Initializing scanner...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopScanLoop = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanning(false);
  }, []);

  const stopCamera = useCallback(() => {
    stopScanLoop();
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    pausedForMatchRef.current = false;
    isProcessingRef.current = false;
    setCameraActive(false);
  }, [stopScanLoop]);

  useEffect(() => {
    let active = true;

    async function init() {
      if (!sessionId) return;
      setLoadingInit(true);
      setErrorMsg(null);

      try {
        const { data: sessData, error: sessError } = await supabase
          .from('sessions')
          .select('*')
          .eq('id', sessionId)
          .single();

        if (sessError || !sessData) {
          throw new Error('Attendance session not found.');
        }

        const typedSession = sessData as AttendanceSession;

        const [courseRes, countRes] = await Promise.all([
          supabase.from('courses').select('*').eq('id', typedSession.course_id).single(),
          supabase
            .from('attendance')
            .select('*', { count: 'exact', head: true })
            .eq('session_id', typedSession.id)
            .eq('status', 'present'),
        ]);

        if (courseRes.error || !courseRes.data) {
          throw new Error('Could not load course details for this session.');
        }

        if (!active) return;

        setSession(typedSession);
        setCourse(courseRes.data as Course);
        setPresentCount(countRes.count ?? 0);

        await loadFaceRecognitionModels('/models');
        if (!active) return;

        setModelsReady(true);
        setStatusNote(
          typedSession.status === 'open'
            ? 'Ready. Start camera to scan students.'
            : 'This session is closed.'
        );
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load kiosk session.');
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    }

    init();

    return () => {
      active = false;
      stopCamera();
    };
  }, [sessionId, stopCamera]);

  const runSingleFrameScan = useCallback(async () => {
    if (
      !videoRef.current ||
      !session ||
      session.status !== 'open' ||
      isProcessingRef.current ||
      pausedForMatchRef.current
    ) {
      return;
    }

    isProcessingRef.current = true;
    try {
      const descriptor = await extractFaceDescriptor(videoRef.current);
      if (!descriptor || descriptor.length !== 128) {
        setStatusNote('Scanning for face... Position student clearly in frame.');
        return;
      }

      setStatusNote('Face detected — matching against registered cohort...');

      const { data: rpcData, error: rpcError } = await supabase.rpc('match_student_face', {
        query_embedding: descriptor,
        match_threshold: MATCH_THRESHOLD,
        target_department_id: session.department_id,
        target_level: session.level,
      });

      if (rpcError) throw rpcError;

      const matches = (rpcData ?? []) as MatchedStudentResult[];
      if (matches.length === 0) {
        setStatusNote('Face not matched above threshold — continuing scan...');
        return;
      }

      const match = matches[0];

      const { data: existingRow } = await supabase
        .from('attendance')
        .select('id, status')
        .eq('session_id', session.id)
        .eq('student_id', match.student_id)
        .maybeSingle();

      let alreadyMarked = false;

      if (existingRow) {
        alreadyMarked = true;
      } else {
        const { error: insertError } = await supabase.from('attendance').insert({
          session_id: session.id,
          student_id: match.student_id,
          status: 'present',
          similarity_score: match.similarity,
          marked_by: 'ai_scanner',
        });

        if (insertError) throw insertError;
        setPresentCount((prev) => prev + 1);
      }

      pausedForMatchRef.current = true;
      setMatchedCard({
        student_id: match.student_id,
        matric_no: match.matric_no,
        full_name: match.full_name,
        level: match.level,
        similarity: match.similarity,
        alreadyMarked,
      });
      setStatusNote(
        alreadyMarked
          ? `${match.matric_no} already recorded for this session.`
          : `${match.matric_no} marked PRESENT.`
      );

      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setMatchedCard(null);
        pausedForMatchRef.current = false;
        setStatusNote('Ready for next student...');
      }, SUCCESS_DISPLAY_MS);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error during face scan.');
    } finally {
      isProcessingRef.current = false;
    }
  }, [session]);

  async function startKioskScanner() {
    if (!modelsReady || !session || session.status !== 'open') return;
    setErrorMsg(null);
    setMatchedCard(null);
    pausedForMatchRef.current = false;

    try {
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
      setScanning(true);
      setStatusNote('Scanner active — scanning for next student...');

      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      scanTimerRef.current = setInterval(() => {
        void runSingleFrameScan();
      }, SCAN_INTERVAL_MS);
    } catch {
      setErrorMsg('Camera access failed. Please grant camera permission and try again.');
    }
  }

  async function handleCloseSessionNow() {
    if (!session) return;
    stopCamera();
    try {
      const { error } = await supabase
        .from('sessions')
        .update({ status: 'closed', closed_at: new Date().toISOString() })
        .eq('id', session.id);

      if (error) throw error;
      setSession({ ...session, status: 'closed', closed_at: new Date().toISOString() });
      setStatusNote('Session closed manually.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not close session.');
    }
  }

  if (loadingInit) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        <AppNavbar />
        <main className="flex-1 flex items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 text-sm text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
            Loading Attendance Kiosk...
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-950 text-white">
      <AppNavbar />

      <main className="flex-1 py-6 px-4">
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-800 p-4">
            <div>
              <Link
                href="/instructor"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white mb-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Instructor Dashboard
              </Link>
              <h1 className="text-lg sm:text-xl font-bold">
                {course ? `${course.code} — ${course.title}` : 'Attendance Kiosk'}
              </h1>
              <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                <span>{session ? `${session.level} Level` : ''}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-amber-400" /> Auto-absent after 2 hours
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl bg-slate-800 px-4 py-2 text-left sm:text-right">
                <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                  Marked Present
                </span>
                <span className="inline-flex items-center gap-1.5 text-lg font-bold text-emerald-400">
                  <Users className="h-4 w-4" /> {presentCount}
                </span>
              </div>

              {session?.status === 'open' && (
                <button
                  type="button"
                  onClick={handleCloseSessionNow}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  End Session
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-4 text-sm text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="relative overflow-hidden rounded-2xl bg-slate-900 border border-slate-800 aspect-video max-h-[460px] mx-auto flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`h-full w-full object-cover scale-x-[-1] ${
                cameraActive ? 'block' : 'hidden'
              }`}
            />

            {!cameraActive && (
              <div className="text-center p-6">
                <ScanFace className="h-12 w-12 text-emerald-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-200">{statusNote}</p>
                {session?.status === 'open' && (
                  <button
                    type="button"
                    disabled={!modelsReady}
                    onClick={startKioskScanner}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    {modelsReady ? 'Start Live Scanner' : 'Loading AI Models...'}
                  </button>
                )}
              </div>
            )}

            {matchedCard && (
              <div className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96 rounded-2xl bg-emerald-950/95 border border-emerald-500/50 p-4 shadow-2xl backdrop-blur">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-bold text-white">
                      {matchedCard.alreadyMarked ? 'Already Marked Present' : 'Attendance Recorded'}
                    </p>
                    <p className="mt-1 font-semibold text-emerald-200">{matchedCard.full_name}</p>
                    <p className="text-xs text-emerald-300/90 mt-0.5">
                      Matric: <span className="font-mono font-semibold">{matchedCard.matric_no}</span> •{' '}
                      {matchedCard.level} Level
                    </p>
                    <p className="text-[11px] text-emerald-400/80 mt-1">
                      Match confidence: {(matchedCard.similarity * 100).toFixed(1)}% • Looping to next
                      student...
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  scanning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                }`}
              />
              <span>{statusNote}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cameraActive && (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/90 px-3.5 py-1.5 font-semibold text-white hover:bg-red-600"
                >
                  <Square className="h-3.5 w-3.5" /> Stop Camera
                </button>
              )}
              {session?.status === 'closed' && (
                <button
                  type="button"
                  onClick={() => router.push('/instructor')}
                  className="rounded-lg bg-slate-800 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-700"
                >
                  Return to Dashboard
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}