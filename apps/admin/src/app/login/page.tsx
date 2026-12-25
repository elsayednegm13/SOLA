import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LoginForm } from '@/components/LoginForm';
import { getServerAdminSession } from '@/lib/auth-cookies';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const existing = await getServerAdminSession();
  if (existing) {
    redirect('/');
  }

  return (
    <Suspense fallback={<div className="min-h-dvh bg-[var(--login-main-bg)]" />}>
      <LoginForm />
    </Suspense>
  );
}
