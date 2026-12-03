'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Camera,
  Check,
  ClipboardList,
  Database,
  FolderGit2,
  Pencil,
  Plus,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  StopCircle,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import AppNavbar from '../components/AppNavbar';
import { supabase } from '../../src/lib/supabase';

let faceapiModule: typeof import('@vladmandic/face-api') | null = null;
let faceModelsLoaded = false;

async function getFaceApi() {
  if (typeof window === 'undefined') {
    throw new Error('Face recognition must run in the browser.');
  }
  if (!faceapiModule) {
    faceapiModule = await import('@vladmandic/face-api');
  }
  return faceapiModule;
}

async function loadFaceRecognitionModels(modelPath = '/models'): Promise<void> {
  if (typeof window === 'undefined' || faceModelsLoaded) return;

  const faceapi = await getFaceApi();
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(modelPath),
    faceapi.nets.faceLandmark68Net.loadFromUri(modelPath),
    faceapi.nets.faceRecognitionNet.loadFromUri(modelPath),
  ]);
  faceModelsLoaded = true;
}

async function extractFaceDescriptor(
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

function parseDescriptorInput(raw: string): number[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed) && parsed.every((n) => typeof n === 'number')) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function hasFaceDescriptor(student: StudentRecord): boolean {
  const raw = student.face_descriptor;
  if (Array.isArray(raw) && raw.length > 0) return true;
  if (typeof raw === 'string' && raw.trim().length > 2) return true;
  return false;
}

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

interface StudentRecord {
  id: string;
  full_name?: string | null;
  matric_number?: string | null;
  email?: string | null;
  college_id?: string | null;
  department_id?: string | null;
  level?: number | null;
  face_descriptor?: unknown;
}

type ActiveTab =
  | 'overview'
  | 'colleges'
  | 'departments'
  | 'courses'
  | 'sessions'
  | 'students';

type DeptLevelFilter = 'ALL' | 100 | 200 | 300 | 400;

function SuperAdminContent() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [attendanceCount, setAttendanceCount] = useState<number>(0);

  // Selected department & level filter for viewing student list
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [deptLevelFilter, setDeptLevelFilter] = useState<DeptLevelFilter>('ALL');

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

  // Inline edit state for Colleges
  const [editingCollegeId, setEditingCollegeId] = useState<string | null>(null);
  const [editCollegeName, setEditCollegeName] = useState('');
  const [editCollegeAcronym, setEditCollegeAcronym] = useState('');

  // Inline edit state for Departments
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editDeptName, setEditDeptName] = useState('');
  const [editDeptCode, setEditDeptCode] = useState('');
  const [editDeptCollegeId, setEditDeptCollegeId] = useState('');

  // Inline edit state for Courses
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseTitle, setEditCourseTitle] = useState('');
  const [editCourseLevel, setEditCourseLevel] = useState('400');
  const [editCourseCollegeId, setEditCourseCollegeId] = useState('');
  const [editCourseDeptId, setEditCourseDeptId] = useState('');
  const [editCourseInstructorId, setEditCourseInstructorId] = useState('');

  // Student registration form + Face ID capture
  const [studentFullName, setStudentFullName] = useState('');
  const [studentMatricNumber, setStudentMatricNumber] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentLevel, setStudentLevel] = useState('400');
  const [studentCollegeId, setStudentCollegeId] = useState('');
  const [studentDeptId, setStudentDeptId] = useState('');
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [descriptorJsonInput, setDescriptorJsonInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [capturingFace, setCapturingFace] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const loadAllSystemData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [
        collegesRes,
        departmentsRes,
        coursesRes,
        sessionsRes,
        studentsRes,
        attendanceRes,
      ] = await Promise.all([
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
          .limit(100),
        supabase.from('students').select('*'),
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

      if (!studentsRes.error) {
        setStudents((studentsRes.data ?? []) as StudentRecord[]);
      }

      if (loadedColleges[0]) {
        setDeptCollegeId((prev) => prev || loadedColleges[0].id);
        setCourseCollegeId((prev) => prev || loadedColleges[0].id);
        setStudentCollegeId((prev) => prev || loadedColleges[0].id);
      }
      if (loadedDepts[0]) {
        setCourseDeptId((prev) => prev || loadedDepts[0].id);
        setStudentDeptId((prev) => prev || loadedDepts[0].id);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load super admin system data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAllSystemData();
  }, [loadAllSystemData]);

  // --- COLLEGES ---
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
      setStudentCollegeId((prev) => prev || created.id);
    }
    setCollegeName('');
    setCollegeAcronym('');
    setStatusMessage('College added.');
  };

  const startEditCollege = (college: College) => {
    setEditingCollegeId(college.id);
    setEditCollegeName(college.name);
    setEditCollegeAcronym(college.acronym ?? '');
  };

  const handleSaveCollegeEdit = async (collegeId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!editCollegeName.trim()) {
      setErrorMessage('College name cannot be empty.');
      return;
    }

    setSaving(true);
    const payload = {
      name: editCollegeName.trim(),
      acronym: editCollegeAcronym.trim() || null,
    };
    const { error } = await supabase.from('colleges').update(payload).eq('id', collegeId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setColleges((prev) =>
      prev.map((c) => (c.id === collegeId ? { ...c, ...payload } : c))
    );
    setEditingCollegeId(null);
    setStatusMessage('College updated.');
  };

  // --- DEPARTMENTS ---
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
      setStudentDeptId((prev) => prev || created.id);
    }
    setDeptName('');
    setDeptCode('');
    setStatusMessage('Department added.');
  };

  const startEditDepartment = (dept: Department) => {
    setEditingDeptId(dept.id);
    setEditDeptName(dept.name);
    setEditDeptCode(dept.code ?? '');
    setEditDeptCollegeId(dept.college_id ?? '');
  };

  const handleSaveDepartmentEdit = async (deptId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!editDeptName.trim()) {
      setErrorMessage('Department name cannot be empty.');
      return;
    }

    setSaving(true);
    const payload = {
      name: editDeptName.trim(),
      code: editDeptCode.trim() || null,
      college_id: editDeptCollegeId || null,
    };
    const { error } = await supabase
      .from('departments')
      .update(payload)
      .eq('id', deptId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setDepartments((prev) =>
      prev.map((d) => (d.id === deptId ? { ...d, ...payload } : d))
    );
    setEditingDeptId(null);
    setStatusMessage('Department updated.');
  };

  // --- COURSES ---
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
    setStatusMessage('Course created.');
  };

  const startEditCourse = (course: Course) => {
    setEditingCourseId(course.id);
    setEditCourseCode(course.code);
    setEditCourseTitle(course.title);
    setEditCourseLevel(course.level ? String(course.level) : '400');
    setEditCourseCollegeId(course.college_id ?? '');
    setEditCourseDeptId(course.department_id ?? '');
    setEditCourseInstructorId(course.assigned_instructor_id ?? '');
  };

  const handleSaveCourseEdit = async (courseId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!editCourseCode.trim() || !editCourseTitle.trim()) {
      setErrorMessage('Course code and title cannot be empty.');
      return;
    }

    const parsedLevel = Number.parseInt(editCourseLevel, 10);
    setSaving(true);
    const payload = {
      code: editCourseCode.trim().toUpperCase(),
      title: editCourseTitle.trim(),
      level: Number.isNaN(parsedLevel) ? null : parsedLevel,
      college_id: editCourseCollegeId || null,
      department_id: editCourseDeptId || null,
      assigned_instructor_id: editCourseInstructorId.trim() || null,
    };

    const { error } = await supabase.from('courses').update(payload).eq('id', courseId);
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, ...payload } : c))
    );
    setEditingCourseId(null);
    setStatusMessage('Course updated.');
  };

  const handleDeleteRow = async (
    table: 'colleges' | 'departments' | 'courses' | 'sessions' | 'students',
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
      if (selectedDeptId === id) {
        setSelectedDeptId(null);
        setDeptLevelFilter('ALL');
      }
    } else if (table === 'courses') {
      setCourses((prev) => prev.filter((item) => item.id !== id));
    } else if (table === 'sessions') {
      setSessions((prev) => prev.filter((item) => item.id !== id));
    } else {
      setStudents((prev) => prev.filter((item) => item.id !== id));
    }
    setStatusMessage(`Deleted record from ${table}.`);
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

  // --- STUDENT REGISTRATION + FACE DESCRIPTOR ---
  const startEnrollmentCamera = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('Camera API unavailable in this browser.');
      return;
    }

    try {
      await loadFaceRecognitionModels('/models');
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
        err instanceof Error ? err.message : 'Unable to start enrollment camera.'
      );
    }
  };

  const handleCaptureFaceDescriptor = async () => {
    setErrorMessage(null);
    setStatusMessage(null);

    if (!videoRef.current || !cameraActive) {
      setErrorMessage('Start the camera first to capture a face descriptor.');
      return;
    }

    setCapturingFace(true);
    try {
      await loadFaceRecognitionModels('/models');
      const descriptor = await extractFaceDescriptor(videoRef.current);
      if (!descriptor) {
        setErrorMessage('No face detected. Position the student face clearly in view.');
        return;
      }
      setCapturedDescriptor(descriptor);
      setDescriptorJsonInput(JSON.stringify(descriptor));
      setStatusMessage(
        `Captured ${descriptor.length}-point face descriptor for student enrollment.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to extract face descriptor.'
      );
    } finally {
      setCapturingFace(false);
    }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const cleanName = studentFullName.trim();
    const cleanMatric = studentMatricNumber.trim().toUpperCase();

    if (!cleanName || !cleanMatric) {
      setErrorMessage('Student full name and matric number are required.');
      return;
    }

    const resolvedDescriptor =
      capturedDescriptor ?? parseDescriptorInput(descriptorJsonInput);
    const parsedLevel = Number.parseInt(studentLevel, 10);

    setSaving(true);
    const insertPayload: Record<string, unknown> = {
      full_name: cleanName,
      matric_number: cleanMatric,
      email: studentEmail.trim() || null,
      college_id: studentCollegeId || null,
      department_id: studentDeptId || null,
      level: Number.isNaN(parsedLevel) ? null : parsedLevel,
    };

    if (resolvedDescriptor) {
      insertPayload.face_descriptor = resolvedDescriptor;
    }

    const { data, error } = await supabase
      .from('students')
      .insert(insertPayload)
      .select('*')
      .single();
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    if (data) {
      setStudents((prev) => [data as StudentRecord, ...prev]);
    }

    setStudentFullName('');
    setStudentMatricNumber('');
    setStudentEmail('');
    setCapturedDescriptor(null);
    setDescriptorJsonInput('');
    setStatusMessage(`Registered student ${cleanName} (${cleanMatric}).`);
  };

  const getCollegeName = (collegeId: string | null | undefined) => {
    if (!collegeId) return 'Unassigned';
    const found = colleges.find((c) => c.id === collegeId);
    return found ? found.acronym || found.name : collegeId.slice(0, 8);
  };

  const getDeptName = (deptId: string | null | undefined) => {
    if (!deptId) return 'Unassigned';
    const found = departments.find((d) => d.id === deptId);
    return found ? found.code || found.name : deptId.slice(0, 8);
  };

  const selectedDepartment = selectedDeptId
    ? departments.find((d) => d.id === selectedDeptId) ?? null
    : null;

  const allDeptStudents = selectedDeptId
    ? students.filter((s) => s.department_id === selectedDeptId)
    : [];

  const filteredDeptStudents =
    deptLevelFilter === 'ALL'
      ? allDeptStudents
      : allDeptStudents.filter((s) => Number(s.level) === deptLevelFilter);

  const levelOptions: { value: DeptLevelFilter; label: string }[] = [
    { value: 'ALL', label: 'All Levels' },
    { value: 100, label: '100L' },
    { value: 200, label: '200L' },
    { value: 300, label: '300L' },
    { value: 400, label: '400L' },
  ];

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'System Overview', icon: <Database className="h-3.5 w-3.5" /> },
    { id: 'colleges', label: 'Colleges', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'departments', label: 'Departments', icon: <FolderGit2 className="h-3.5 w-3.5" /> },
    { id: 'courses', label: 'Courses', icon: <ClipboardList className="h-3.5 w-3.5" /> },
    { id: 'sessions', label: 'Sessions', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'students', label: 'Register Students', icon: <UserPlus className="h-3.5 w-3.5" /> },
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
            Edit colleges, departments, and courses, inspect students by department and level, delete sessions, and register students.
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

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Students</p>
          <p className="mt-1.5 text-2xl font-bold text-sky-400">{students.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Check-Ins</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-400">{attendanceCount}</p>
        </div>
      </div>

      {/* Tabs */}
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
            <h2 className="text-base font-semibold text-white">Quick Super Admin Actions</h2>
            <p className="text-xs text-slate-400">
              Click any department under the <strong className="text-slate-200">Departments</strong> tab to view and filter its registered students by level (100L–400L), edit colleges/departments/courses inline, delete sessions, or register students. Your existing <code className="text-slate-200">/admin</code> page remains untouched.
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
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 h-fit"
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
            {colleges.map((college) => {
              const isEditing = editingCollegeId === college.id;
              return (
                <div
                  key={college.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs space-y-2.5"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        value={editCollegeName}
                        onChange={(e) => setEditCollegeName(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={editCollegeAcronym}
                        onChange={(e) => setEditCollegeAcronym(e.target.value)}
                        placeholder="Acronym"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <div className="sm:col-span-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCollegeEdit(college.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCollegeId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{college.name}</p>
                        <p className="text-slate-400">{college.acronym || 'No acronym'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditCollege(college)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow('colleges', college.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'departments' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateDepartment}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 h-fit"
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
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">
                  Departments ({departments.length})
                </h2>
                <span className="text-xs text-slate-400">
                  Click a department row to view its students
                </span>
              </div>

              {departments.map((dept) => {
                const isEditing = editingDeptId === dept.id;
                const isSelected = selectedDeptId === dept.id;
                const deptStudentCount = students.filter(
                  (s) => s.department_id === dept.id
                ).length;

                return (
                  <div
                    key={dept.id}
                    onClick={() => {
                      if (!isEditing) {
                        setSelectedDeptId((prev) => {
                          const next = prev === dept.id ? null : dept.id;
                          setDeptLevelFilter('ALL');
                          return next;
                        });
                      }
                    }}
                    className={`rounded-xl border px-4 py-3 text-xs space-y-2.5 transition ${
                      isSelected
                        ? 'border-emerald-500/50 bg-emerald-950/20'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                    } ${!isEditing ? 'cursor-pointer' : ''}`}
                  >
                    {isEditing ? (
                      <div
                        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="text"
                          value={editDeptName}
                          onChange={(e) => setEditDeptName(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={editDeptCode}
                          onChange={(e) => setEditDeptCode(e.target.value)}
                          placeholder="Code"
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        />
                        <select
                          value={editDeptCollegeId}
                          onChange={(e) => setEditDeptCollegeId(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        >
                          <option value="">Unassigned College</option>
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-3 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSaveDepartmentEdit(dept.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDeptId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-white">
                              {dept.name} {dept.code ? `(${dept.code})` : ''}
                            </p>
                            <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                              {deptStudentCount}{' '}
                              {deptStudentCount === 1 ? 'student' : 'students'}
                            </span>
                          </div>
                          <p className="text-slate-400 mt-0.5">
                            College: {getCollegeName(dept.college_id)}
                          </p>
                        </div>
                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => startEditDepartment(dept)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRow('departments', dept.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Students List with Level Filter for Clicked Department */}
          {selectedDepartment && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-400" />
                  <h3 className="text-base font-semibold text-white">
                    Students in {selectedDepartment.name}
                    {selectedDepartment.code ? ` (${selectedDepartment.code})` : ''} (
                    {filteredDeptStudents.length}
                    {deptLevelFilter !== 'ALL' ? ` of ${allDeptStudents.length}` : ''})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(null);
                    setDeptLevelFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                  Close List
                </button>
              </div>

              {/* Level Filter Pills (All, 100L, 200L, 300L, 400L) */}
              <div className="flex flex-wrap items-center gap-2">
                {levelOptions.map((option) => {
                  const countForOption =
                    option.value === 'ALL'
                      ? allDeptStudents.length
                      : allDeptStudents.filter((s) => Number(s.level) === option.value)
                          .length;
                  const isActiveFilter = deptLevelFilter === option.value;

                  return (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() => setDeptLevelFilter(option.value)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isActiveFilter
                          ? 'bg-sky-600 text-white'
                          : 'border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>{option.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                          isActiveFilter
                            ? 'bg-sky-800/80 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {countForOption}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredDeptStudents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
                  {allDeptStudents.length === 0
                    ? 'No students registered under this department yet.'
                    : `No ${deptLevelFilter}L students registered under this department.`}
                </div>
              ) : (
                <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60">
                  {filteredDeptStudents.map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {student.full_name || 'Student'}
                        </p>
                        <p className="text-slate-400">
                          Matric: {student.matric_number || 'N/A'}
                          {student.level ? ` • ${student.level}L` : ''}
                          {student.email ? ` • ${student.email}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            hasFaceDescriptor(student)
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {hasFaceDescriptor(student) ? 'Face ID Enrolled' : 'No Face ID'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow('students', student.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : activeTab === 'courses' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateCourse}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3.5 h-fit"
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
            {courses.map((course) => {
              const isEditing = editingCourseId === course.id;
              return (
                <div
                  key={course.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs space-y-2.5"
                >
                  {isEditing ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editCourseCode}
                        onChange={(e) => setEditCourseCode(e.target.value)}
                        placeholder="Course Code"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <select
                        value={editCourseLevel}
                        onChange={(e) => setEditCourseLevel(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="100">100 Level</option>
                        <option value="200">200 Level</option>
                        <option value="300">300 Level</option>
                        <option value="400">400 Level</option>
                      </select>
                      <input
                        type="text"
                        value={editCourseTitle}
                        onChange={(e) => setEditCourseTitle(e.target.value)}
                        placeholder="Course Title"
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <select
                        value={editCourseCollegeId}
                        onChange={(e) => setEditCourseCollegeId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="">Unassigned College</option>
                        {colleges.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editCourseDeptId}
                        onChange={(e) => setEditCourseDeptId(e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      >
                        <option value="">Unassigned Department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editCourseInstructorId}
                        onChange={(e) => setEditCourseInstructorId(e.target.value)}
                        placeholder="Assigned Lecturer UID (optional)"
                        className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                      />
                      <div className="sm:col-span-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleSaveCourseEdit(course.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCourseId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">
                          {course.code} — {course.title}
                        </p>
                        <p className="text-slate-400">
                          {course.level ? `${course.level}L • ` : ''}
                          {getCollegeName(course.college_id)} • {getDeptName(course.department_id)}
                          {course.assigned_instructor_id
                            ? ` • Lecturer: ${course.assigned_instructor_id.slice(0, 8)}...`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditCourse(course)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow('courses', course.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'sessions' ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">
            Sessions Management ({sessions.length})
          </h2>
          {sessions.length === 0 ? (
            <p className="text-sm text-slate-400">No sessions available.</p>
          ) : (
            sessions.map((session) => (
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
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleSessionStatus(session)}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-white hover:bg-slate-700"
                  >
                    {session.status === 'open' ? 'Force Close' : 'Reopen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('sessions', session.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 font-semibold text-rose-200 hover:bg-rose-900/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Session
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleRegisterStudent}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3.5 h-fit"
          >
            <h2 className="text-base font-semibold text-white">Register Student</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={studentFullName}
                onChange={(e) => setStudentFullName(e.target.value)}
                placeholder="e.g. Tunde Adeyemi"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Matric Number
              </label>
              <input
                type="text"
                value={studentMatricNumber}
                onChange={(e) => setStudentMatricNumber(e.target.value)}
                placeholder="e.g. MTU/23/0012"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                placeholder="student@mtu.edu.ng"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Level
                </label>
                <select
                  value={studentLevel}
                  onChange={(e) => setStudentLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="100">100L</option>
                  <option value="200">200L</option>
                  <option value="300">300L</option>
                  <option value="400">400L</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  College
                </label>
                <select
                  value={studentCollegeId}
                  onChange={(e) => setStudentCollegeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="">Select</option>
                  {colleges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.acronym || c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Department
              </label>
              <select
                value={studentDeptId}
                onChange={(e) => setStudentDeptId(e.target.value)}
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

            {/* Optional Face ID Enrollment Capture */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Face ID Descriptor (Optional)
                </span>
                {capturedDescriptor && (
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {capturedDescriptor.length} pts captured
                  </span>
                )}
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-800 bg-black aspect-video flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <span className="text-[11px] text-slate-500">Camera idle</span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => void startEnrollmentCamera()}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Start Camera
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={capturingFace}
                      onClick={() => void handleCaptureFaceDescriptor()}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      <ScanFace className="h-3.5 w-3.5" />
                      {capturingFace ? 'Capturing...' : 'Capture Face'}
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <StopCircle className="h-3.5 w-3.5" />
                      Stop
                    </button>
                  </>
                )}
              </div>

              <input
                type="text"
                value={descriptorJsonInput}
                onChange={(e) => {
                  setDescriptorJsonInput(e.target.value);
                  setCapturedDescriptor(parseDescriptorInput(e.target.value));
                }}
                placeholder="Or paste JSON descriptor array [0.12, ...]"
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-200"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              {saving ? 'Registering...' : 'Register Student'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">
              Registered Students ({students.length})
            </h2>
            {students.length === 0 ? (
              <p className="text-sm text-slate-400">
                No student records loaded yet. Register a student using the form.
              </p>
            ) : (
              students.map((student) => (
                <div
                  key={student.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">
                      {student.full_name || 'Student'}
                    </p>
                    <p className="text-slate-400">
                      {student.matric_number || 'No Matric'}
                      {student.level ? ` • ${student.level}L` : ''} •{' '}
                      {getDeptName(student.department_id)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRow('students', student.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1.5 text-rose-200 hover:bg-rose-900/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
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