/**
 * Author: [Your Full Name]
 * Module: Module 5 - Event Feedback & Evaluation Module
 * Description: Dedicated Admin Home page displaying system-wide Event & Organizer chart analytics.
 */

import AdminAnalyticsDashboard from '../components/AdminAnalyticsDashboard';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../context/useAuth';

export default function AdminHomePage() {
  const { user } = useAuth();

  return (
    <>
      <PageHeader title={`Welcome Back, ${user.full_name}`} />
      <AdminAnalyticsDashboard />
    </>
  );
}
