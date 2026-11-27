'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Camera, CheckCircle2, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { supabase } from '../../src/lib/supabase';
import { extractFaceDescriptor, loadFaceRecognitionModels } from '../../src/lib/faceModels';
import type { College, Department, StudentLevel } from '../../src/types/attendance';

const LEVELS: StudentLevel[] = [100, 200, 300, 400];

export default function StudentRegisterPage() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(true);

  const [fullName, setFullName] = useState('');
  const [matricNo, setMatricNo] = useState('');
  const [email, setEmail] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [level, setLevel] = useState<StudentLevel>(100);

  const [faceVector, setFaceVector] = useState<number[] | null>(null);
  const [modelsReady, setModelsReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      setLoadingUnits(true);
      try {
        const [colRes, deptRes] = await Promise.all([
          supabase.from('colleges').select('*').order('name', { ascending: true }),
          supabase.from('departments').select('*').order('name', { ascending: true }),
        ]);

        if (colRes.error) throw colRes.error;
        if (deptRes.error) throw deptRes.error;

        if (!active) return;

        const loadedColleges = (colRes.data ?? []) as College[];
        const loadedDepartments = (deptRes.data ?? []) as Department[];

        setColleges(loadedColleges);
        setDepartments(loadedDepartments);

        if (loadedColleges.length > 0) {
          const initialCollegeId = loadedColleges[0].id;
          setCollegeId(initialCollegeId);
          const matchingDepts = loadedDepartments.filter(
            (d) => d.college_id === initialCollegeId
          );
          setDepartmentId(matchingDepts[0]?.id ?? '');
        } else {
          setCollegeId('');
          setDepartmentId('');
        }

        await loadFaceRecognitionModels('/models');
        if (active) setModelsReady(true);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to load academic units or AI models.'
          );
        }
      } finally {
        if (active) setLoadingUnits(false);
      }
    }

    init();

    return () => {
      active = false;
      stopCamera();
    };
  }, [stopCamera]);

  const filteredDepartments = departments.filter((dept) => dept.college_id === collegeId);

  function handleCollegeChange(nextCollegeId: string) {
    setCollegeId(nextCollegeId);
    const matchingDepts = departments.filter((d) => d.college_id === nextCollegeId);
    setDepartmentId(matchingDepts[0]?.id ?? '');
  }

  async function startCamera() {
    setErrorMsg(null);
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
    } catch {
      setErrorMsg('Unable to access camera. Please allow camera permissions in your browser.');
    }
  }

  async function handleCaptureFace() {
    if (!videoRef.current || !modelsReady) return;
    setCapturing(true);
    setErrorMsg(null);
    setFaceVector(null);

    try {
      const descriptor = await extractFaceDescriptor(videoRef.current);
      if (!descriptor || descriptor.length !== 128) {
        setErrorMsg(
          'No clear face detected. Ensure good lighting, face the camera directly, and try again.'
        );
        return;
      }

      setFaceVector(descriptor);
      stopCamera();
    } catch {
      setErrorMsg('Error extracting facial features. Please try again.');
    } finally {
      setCapturing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !matricNo.trim() || !collegeId || !departmentId) {
      setErrorMsg('Please complete all required student and academic fields.');
      return;
    }

    if (!faceVector || faceVector.length !== 128) {
      setErrorMsg('Please scan and capture your face before completing registration.');
      return;
    }

    setSubmitting(true);

    try {
      const normalizedMatric = matricNo.trim().toUpperCase();

      const { error } = await supabase.from('students').insert({
        matric_no: normalizedMatric,
        full_name: fullName.trim(),
        email: email.trim() ? email.trim().toLowerCase() : null,
        college_id: collegeId,
        department_id: departmentId,
        level,
        face_vector: faceVector,
      });

      if (error) {
        if (error.code === '23505') {
          throw new Error('A student with this Matriculation Number or Email is already registered.');
        }
        throw new Error(error.message);
      }

      const selectedCollege = colleges.find((c) => c.id === collegeId);
      const selectedDept = departments.find((d) => d.id === departmentId);

      const query = new URLSearchParams({
        name: fullName.trim(),
        matric: normalizedMatric,
        level: String(level),
        college: selectedCollege ? `${selectedCollege.name} (${selectedCollege.acronym})` : '',
        department: selectedDept ? selectedDept.name : '',
      });

      router.push(`/success?${query.toString()}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-50">
      <AppNavbar />

      <main className="flex-1 py-6 px-4 sm:py-10">
        <div className="mx-auto max-w-3xl rounded-2xl bg-white p-5 sm:p-8 shadow-sm border border-slate-200">
          <div className="mb-6 flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Mountain Top University • Student Enrollment
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">Student Face Registration</h1>
              <p className="mt-1 text-sm text-slate-600">
                Complete your details and capture your face vector once. Only administrators can edit
                or delete profiles afterward.
              </p>
            </div>
            <Link
              href="/login"
              className="text-xs font-semibold text-emerald-700 hover:underline shrink-0"
            >
              Staff Login →
            </Link>
          </div>

          {errorMsg && (
            <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="full-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Adebayo Toluwani"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="matric-no" className="block text-sm font-medium text-slate-700 mb-1">
                  Matriculation Number *
                </label>
                <input
                  id="matric-no"
                  type="text"
                  required
                  value={matricNo}
                  onChange={(e) => setMatricNo(e.target.value)}
                  placeholder="e.g., MTU/23/0412"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="college-select" className="block text-sm font-medium text-slate-700 mb-1">
                  College *
                </label>
                <select
                  id="college-select"
                  value={collegeId}
                  disabled={loadingUnits || colleges.length === 0}
                  onChange={(e) => handleCollegeChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100"
                >
                  {loadingUnits ? (
                    <option value="">Loading colleges...</option>
                  ) : colleges.length === 0 ? (
                    <option value="">No colleges available</option>
                  ) : (
                    colleges.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name} ({col.acronym})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="department-select" className="block text-sm font-medium text-slate-700 mb-1">
                  Department *
                </label>
                <select
                  id="department-select"
                  value={departmentId}
                  disabled={loadingUnits || filteredDepartments.length === 0}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100"
                >
                  {loadingUnits ? (
                    <option value="">Loading departments...</option>
                  ) : filteredDepartments.length === 0 ? (
                    <option value="">No departments for this college</option>
                  ) : (
                    filteredDepartments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="level-select" className="block text-sm font-medium text-slate-700 mb-1">
                  Level *
                </label>
                <select
                  id="level-select"
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value) as StudentLevel)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl} Level
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="student-email" className="block text-sm font-medium text-slate-700 mb-1">
                  Student Email (Optional)
                </label>
                <input
                  id="student-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@mtu.edu.ng"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Biometric Face Vector</h2>
                  <p className="text-xs text-slate-500">
                    {modelsReady
                      ? 'On-device AI ready. Only a 128-point vector is stored.'
                      : 'Loading facial recognition weights...'}
                  </p>
                </div>
                {faceVector && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" /> Vector Captured
                  </span>
                )}
              </div>

              <div className="relative overflow-hidden rounded-lg bg-slate-900 aspect-video max-h-72 mx-auto flex items-center justify-center">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`h-full w-full object-cover scale-x-[-1] ${
                    cameraActive ? 'block' : 'hidden'
                  }`}
                />

                {!cameraActive && !faceVector && (
                  <button
                    type="button"
                    disabled={!modelsReady}
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    {modelsReady ? 'Enable Camera' : 'Loading AI...'}
                  </button>
                )}

                {!cameraActive && faceVector && (
                  <div className="text-center text-white p-4">
                    <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-2" />
                    <p className="text-sm font-medium">128-Dimension Face Descriptor Ready</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFaceVector(null);
                        startCamera();
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Retake Scan
                    </button>
                  </div>
                )}
              </div>

              {cameraActive && (
                <div className="mt-4 flex flex-col sm:flex-row justify-center gap-3">
                  <button
                    type="button"
                    disabled={capturing}
                    onClick={handleCaptureFace}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {capturing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Scanning Face...
                      </>
                    ) : (
                      'Capture Face Descriptor'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || !faceVector}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving Registration...
                </>
              ) : (
                'Complete Registration'
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}