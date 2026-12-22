import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { registrationSchema } from '@/lib/validations/registration';
import { verifyToken, COOKIE_NAME } from '@/lib/auth';
import { isEmailVerified } from '@/lib/otp';
import { enrollmentSeriesPrefixes, nextEnrollmentNo } from '@/lib/normalize-enrollment';

const MAX_NUMBER_ATTEMPTS = 5;

function extractSessionDigits(academicSession: string): string {
  const matches = academicSession.match(/\d{4}/g);
  if (matches && matches.length >= 2) {
    return matches[0].slice(-2) + matches[1].slice(-2);
  } else if (matches && matches.length === 1) {
    const y1 = parseInt(matches[0].slice(-2), 10);
    const y2 = (y1 + 1) % 100;
    return `${matches[0].slice(-2)}${String(y2).padStart(2, '0')}`;
  }
  return '2324';
}

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }
    const session = verifyToken(token);
    if (!session) {
      return NextResponse.json({ error: 'Invalid or expired session' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = registrationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const emailVerified = await isEmailVerified(normalizedEmail, 'student_verification');
    if (!emailVerified) {
      return NextResponse.json(
        { error: 'Email not verified, please complete OTP verification first' },
        { status: 403 }
      );
    }

    const sessDigits = extractSessionDigits(parsed.data.academic_session);

    const insertWithNextNumber = async () => {
      // All colleges share one series per session. The newest rows always include the highest serial.
      const { data: existing, error: seriesError } = await supabaseAdmin
        .from('student_registrations')
        .select('enrollment_no')
        .or(enrollmentSeriesPrefixes(sessDigits).map((p) => `enrollment_no.like.${p}*`).join(','))
        .order('created_at', { ascending: false })
        .limit(1000);

      if (seriesError) return { data: null, error: seriesError };

      return supabaseAdmin
        .from('student_registrations')
        .insert({
          ...parsed.data,
          email: normalizedEmail,
          college_id: session.college_id,
          enrollment_no: nextEnrollmentNo(sessDigits, (existing ?? []).map((r) => String(r.enrollment_no))),
        })
        .select()
        .single();
    };

    let { data, error } = await insertWithNextNumber();
    // Two colleges submitting at the same moment can pick the same number: the second one takes the next.
    for (
      let attempt = 1;
      attempt < MAX_NUMBER_ATTEMPTS && error?.code === '23505' && /enrollment_no|registration_no/.test(error.message);
      attempt++
    ) {
      ({ data, error } = await insertWithNextNumber());
    }

    if (error) {
      console.error('Supabase insert error:', error);
      return NextResponse.json({ error: error.message || 'Database insert failed' }, { status: 500 });
    }

    return NextResponse.json({ success: true, registration: data });
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
