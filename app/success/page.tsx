import React, { Suspense } from 'react';
import Link from 'next/link';
import { CheckCircle2, UserPlus } from 'lucide-react';
import AppNavbar from '../components/AppNavbar';

interface SuccessPageProps {
  searchParams: Promise<{
    name?: string;
    matric?: string;
    level?: string;
    college?: string;
    department?: string;
  }>;
}

async function SuccessDetails({ searchParams }: SuccessPageProps) {
  const params = await searchParams;
  const name = params.name || 'Registered Student';
  const matric = params.matric || 'N/A';
  const level = params.level || '';
  const college = params.college || '';
  const department = params.department || '';

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center space-y-4">
      <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
      <h1 className="text-xl font-bold text-white">Registration Complete</h1>
      <p className="text-sm text-slate-300">
        <span className="font-semibold text-white">{name}</span> ({matric})
      </p>
      {(level || college || department) && (
        <p className="text-xs text-slate-400">
          {[level ? `${level} Level` : '', department, college].filter(Boolean).join(' • ')}
        </p>
      )}
      <div className="pt-2">
        <Link
          href="/register"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <UserPlus className="h-4 w-4" /> Register Another Student
        </Link>
      </div>
    </div>
  );
}

export default function RegistrationSuccessPage(props: SuccessPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-white">
      <AppNavbar />
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <Suspense
          fallback={<div className="text-sm text-slate-400">Loading registration summary...</div>}
        >
          <SuccessDetails searchParams={props.searchParams} />
        </Suspense>
      </main>
    </div>
  );
}