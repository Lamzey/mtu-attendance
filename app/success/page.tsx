import Link from 'next/link';
import { CheckCircle2, Home, UserPlus } from 'lucide-react';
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

export default async function RegistrationSuccessPage({ searchParams }: SuccessPageProps) {
  const params = await searchParams;

  const name = params.name || 'Registered Student';
  const matric = params.matric || 'N/A';
  const level = params.level ? `${params.level} Level` : 'N/A';
  const college = params.college || 'N/A';
  const department = params.department || 'N/A';

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col bg-slate-50">
      <AppNavbar />

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">Registration Successful</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your facial profile has been enrolled in the Mountain Top University attendance system.
          </p>

          <dl className="mt-6 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 text-left text-sm">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3">
              <dt className="font-medium text-slate-500">Full Name</dt>
              <dd className="font-semibold text-slate-900 break-words">{name}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3">
              <dt className="font-medium text-slate-500">Matric Number</dt>
              <dd className="font-semibold text-slate-900">{matric}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3">
              <dt className="font-medium text-slate-500">Level</dt>
              <dd className="font-semibold text-slate-900">{level}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3">
              <dt className="font-medium text-slate-500">College</dt>
              <dd className="font-semibold text-slate-900 break-words">{college}</dd>
            </div>
            <div className="flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-3">
              <dt className="font-medium text-slate-500">Department</dt>
              <dd className="font-semibold text-slate-900 break-words">{department}</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <UserPlus className="h-4 w-4" /> Register Another
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Home className="h-4 w-4" /> Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}