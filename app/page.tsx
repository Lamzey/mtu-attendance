'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import AppNavbar from './components/AppNavbar';
import { supabase } from '../src/lib/supabase';
import type { Profile } from '../src/types/attendance';

export default function HomePage() {
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active || !user) return;

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (active && data) {
        setProfile(data as Profile);
      }
    }

    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  const workspaceHref =
    profile?.role === 'super_admin' ? '/admin' : profile ? '/instructor' : '/login';

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-50 text-slate-900">
      <AppNavbar />

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 pt-8 pb-10 sm:px-6 sm:pt-12">
          <div className="rounded-3xl bg-white p-6 sm:p-10 border border-slate-200 shadow-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-700">
              <Camera className="h-3.5 w-3.5" /> Edge-AI Facial Recognition • 100L to 400L
            </span>

            <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              Automated Classroom Attendance for Mountain Top University
            </h1>

            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Students enroll their facial vector once on mobile or laptop cameras, lecturers launch
              department-scoped attendance sessions in seconds, remaining students are marked absent
              automatically after two hours, and administrators export registers anytime.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/register"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
              >
                <UserPlus className="h-4 w-4" /> Register Student Face
              </Link>

              <Link
                href={workspaceHref}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
              >
                {profile ? 'Open Dashboard' : 'Staff Sign In'} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Link
              href="/register"
              className="group rounded-2xl bg-white p-6 border border-slate-200 shadow-sm hover:border-emerald-500 transition-all"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <UserPlus className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-emerald-700">
                Student Self-Registration
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Select College, Department, and Level (100L–400L), scan your face in-browser, and
                view your confirmation page.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                Go to /register <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>

            <Link
              href="/instructor"
              className="group rounded-2xl bg-white p-6 border border-slate-200 shadow-sm hover:border-emerald-500 transition-all"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-emerald-700">
                Lecturer Attendance Kiosk
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Start a session by College, Department, Level, and Course Code, then scan faces
                continuously with 2-hour auto-absent tracking.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                Go to /instructor <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>

            <Link
              href="/admin"
              className="group rounded-2xl bg-white p-6 border border-slate-200 shadow-sm hover:border-emerald-500 transition-all"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-emerald-700">
                Super Admin & Exports
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Edit or delete student profiles across all departments and download filtered
                attendance registers in Excel or CSV format.
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                Go to /admin <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 px-4 sm:px-6 text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>Mountain Top University • AI-Based Student Attendance System</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/" className="hover:text-slate-900">Home</Link>
            <Link href="/register" className="hover:text-slate-900">Register</Link>
            <Link href="/login" className="hover:text-slate-900">Login</Link>
            <Link href="/instructor" className="hover:text-slate-900">Instructor</Link>
            <Link href="/admin" className="hover:text-slate-900">Admin</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}