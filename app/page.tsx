import { redirect } from 'next/navigation';

// نسق PMO starts at the dashboard (it redirects to login when signed out).
export default function Home() {
  redirect('/dashboard');
}
