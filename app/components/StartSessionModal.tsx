'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Building2, GraduationCap, Layers, Loader2, Play, X } from 'lucide-react';
import { supabase } from '../../src/lib/supabase';
import type { AttendanceSession, College, Course, Department } from '../../src/types/attendance';

interface StartSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  instructorId: string;
  defaultCollegeId?: string | null;
  defaultDepartmentId?: string | null;
  onSessionCreated?: (session: AttendanceSession) => void;
}

const LEVELS = [100, 200, 300, 400] as const;

export default function StartSessionModal({
  isOpen,
  onClose,
  instructorId,
  defaultCollegeId = null,
  defaultDepartmentId = null,
  onSessionCreated,
}: StartSessionModalProps) {
  const router = useRouter();

  const [colleges, setColleges] = useState<College[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<number | ''>('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  const [loadingData, setLoadingData] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let active = true;

    async function loadCatalog() {
      setLoadingData(true);
      setErrorMsg(null);

      try {
        const [colRes, deptRes, courseRes] = await Promise.all([
          supabase.from('colleges').select('*').order('name', { ascending: true }),
          supabase.from('departments').select('*').order('name', { ascending: true }),
          supabase.from('courses').select('*').order('code', { ascending: true }),
        ]);

        if (colRes.error) throw colRes.error;
        if (deptRes.error) throw deptRes.error;
        if (courseRes.error) throw courseRes.error;

        if (!active) return;

        const loadedColleges = (colRes.data ?? []) as College[];
        const loadedDepartments = (deptRes.data ?? []) as Department[];
        const loadedCourses = (courseRes.data ?? []) as Course[];

        setColleges(loadedColleges);
        setDepartments(loadedDepartments);
        setCourses(loadedCourses);

        const initialCollege =
          defaultCollegeId && loadedColleges.some((c) => c.id === defaultCollegeId)
            ? defaultCollegeId
            : loadedColleges[0]?.id ?? '';

        setSelectedCollegeId(initialCollege);

        const initialDept =
          defaultDepartmentId &&
          loadedDepartments.some(
            (d) => d.id === defaultDepartmentId && d.college_id === initialCollege
          )
            ? defaultDepartmentId
            : '';

        setSelectedDepartmentId(initialDept);
        setSelectedLevel('');
        setSelectedCourseId('');
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to load colleges, departments, or courses.'
          );
        }
      } finally {
        if (active) setLoadingData(false);
      }
    }

    void loadCatalog();

    return () => {
      active = false;
    };
  }, [isOpen, defaultCollegeId, defaultDepartmentId]);

  const filteredDepartments = useMemo(() => {
    if (!selectedCollegeId) return [];
    return departments.filter((dept) => dept.college_id === selectedCollegeId);
  }, [departments, selectedCollegeId]);

  const filteredCourses = useMemo(() => {
    if (!selectedDepartmentId || selectedLevel === '') return [];

    const matching = courses.filter(
      (course) =>
        course.department_id === selectedDepartmentId && Number(course.level) === Number(selectedLevel)
    );

    return [...matching].sort((a, b) => {
      const aAssigned = a.assigned_instructor_id === instructorId ? 1 : 0;
      const bAssigned = b.assigned_instructor_id === instructorId ? 1 : 0;
      if (aAssigned !== bAssigned) return bAssigned - aAssigned;
      return a.code.localeCompare(b.code);
    });
  }, [courses, selectedDepartmentId, selectedLevel, instructorId]);

  function handleCollegeChange(e: React.ChangeEvent<HTMLSelectElement>) {
    setSelectedCollegeId(e.target.value);
    setSelectedDepartmentId('');
    setSelectedLevel('');
    setSelectedCourseId('');
    setErrorMsg(null);
  }

  function handleDepartmentChange(e: React.ChangeEvent<HTMLSelectElement>) {
    setSelectedDepartmentId(e.target.value);
    setSelectedCourseId('');
    setErrorMsg(null);
  }

  function handleLevelChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    setSelectedLevel(val ? Number(val) : '');
    setSelectedCourseId('');
    setErrorMsg(null);
  }

  async function handleStartSession(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedCollegeId || !selectedDepartmentId || selectedLevel === '' || !selectedCourseId) {
      setErrorMsg('Please select a College, Department, Level, and Course Code.');
      return;
    }

    setSubmitting(true);

    try {
      const now = new Date();
      const autoCloseAt = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

      const { data, error } = await supabase
        .from('sessions')
        .insert({
          instructor_id: instructorId,
          college_id: selectedCollegeId,
          department_id: selectedDepartmentId,
          level: Number(selectedLevel),
          course_id: selectedCourseId,
          status: 'open',
          opened_at: now.toISOString(),
          auto_close_at: autoCloseAt,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Could not create attendance session.');
      }

      const createdSession = data as AttendanceSession;
      onSessionCreated?.(createdSession);
      onClose();
      router.push(`/kiosk/${createdSession.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start attendance session.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold">Start Attendance Session</h2>
            <p className="text-xs text-slate-400">
              Select cohort and course to launch the live face-recognition kiosk.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleStartSession} className="p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {loadingData ? (
            <div className="flex items-center justify-center py-8 text-xs text-slate-400 gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Loading colleges, departments, and courses...
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <Building2 className="h-3.5 w-3.5 text-emerald-400" />
                  College
                </label>
                <select
                  value={selectedCollegeId}
                  onChange={handleCollegeChange}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Select College</option>
                  {colleges.map((college) => (
                    <option key={college.id} value={college.id}>
                      {college.acronym ? `${college.acronym} — ${college.name}` : college.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <Layers className="h-3.5 w-3.5 text-emerald-400" />
                  Department
                </label>
                <select
                  value={selectedDepartmentId}
                  onChange={handleDepartmentChange}
                  disabled={!selectedCollegeId}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                >
                  <option value="">
                    {selectedCollegeId
                      ? filteredDepartments.length > 0
                        ? 'Select Department'
                        : 'No departments found for this college'
                      : 'Select a College first'}
                  </option>
                  {filteredDepartments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.code ? `${dept.code} — ${dept.name}` : dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <GraduationCap className="h-3.5 w-3.5 text-emerald-400" />
                    Level
                  </label>
                  <select
                    value={selectedLevel}
                    onChange={handleLevelChange}
                    disabled={!selectedDepartmentId}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                  >
                    <option value="">Select Level</option>
                    {LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl} Level
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
                    Course Code
                  </label>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    disabled={!selectedDepartmentId || selectedLevel === ''}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                  >
                    <option value="">
                      {selectedDepartmentId && selectedLevel !== ''
                        ? filteredCourses.length > 0
                          ? 'Select Course'
                          : 'No courses for this level'
                        : 'Select Department & Level'}
                    </option>
                    {filteredCourses.map((course) => {
                      const isPinned = course.assigned_instructor_id === instructorId;
                      return (
                        <option key={course.id} value={course.id}>
                          {isPinned ? `★ ${course.code} — ${course.title}` : `${course.code} — ${course.title}`}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingData}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Starting...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Launch Scanner
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}