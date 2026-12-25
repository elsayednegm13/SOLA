import { redirect } from 'next/navigation';
import { ForgotPasswordFlow } from '@/components/ForgotPasswordFlow';
import { getServerAdminSession } from '@/lib/auth-cookies';

export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage() {
  const existing = await getServerAdminSession();
  if (existing) {
    redirect('/');
  }

  return <ForgotPasswordFlow />;
}
