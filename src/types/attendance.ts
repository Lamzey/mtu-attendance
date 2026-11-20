export type StudentLevel = 100 | 200 | 300 | 400;
export type UserRole = 'super_admin' | 'instructor';
export type SessionStatus = 'open' | 'closed';
export type AttendanceStatus = 'present' | 'absent';
export type MarkedBySource = 'ai_scanner' | 'auto_absent_cron' | 'manual_override';

export interface College {
  id: string;
  name: string;
  acronym: string;
  created_at: string;
}

export interface Department {
  id: string;
  college_id: string;
  name: string;
  code: string;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  college_id: string | null;
  department_id: string | null;
  created_at: string;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  college_id: string;
  department_id: string;
  level: StudentLevel;
  assigned_instructor_id: string | null;
  created_at: string;
}

export interface Student {
  id: string;
  matric_no: string;
  full_name: string;
  email: string | null;
  college_id: string;
  department_id: string;
  level: StudentLevel;
  /** 128-dimensional face descriptor extracted in-browser */
  face_vector: number[];
  registered_at: string;
  updated_at: string;
}

export interface StudentRegistrationPayload {
  matric_no: string;
  full_name: string;
  email?: string;
  college_id: string;
  department_id: string;
  level: StudentLevel;
  face_vector: number[];
}

export interface AttendanceSession {
  id: string;
  course_id: string;
  instructor_id: string;
  college_id: string;
  department_id: string;
  level: StudentLevel;
  status: SessionStatus;
  started_at: string;
  closed_at: string | null;
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  similarity_score: number | null;
  marked_by: MarkedBySource;
  marked_at: string;
}

export interface MatchedStudentResult {
  student_id: string;
  matric_no: string;
  full_name: string;
  level: StudentLevel;
  department_id: string;
  college_id: string;
  similarity: number;
}