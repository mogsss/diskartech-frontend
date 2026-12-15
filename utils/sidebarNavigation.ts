import type { MaterialIcons } from '@expo/vector-icons';

export interface SidebarItem {
  key: string;
  label: string;
  route: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}

export const normalizeSidebarRoute = (route: string) =>
  route.split(/[?#]/)[0].replace(/\/\([^/]+\)/g, '').replace(/\/+$/, '') || '/';

export function sidebarNavigation(role?: string) {
  const student = role === 'student';
  const hirer = role === 'business' || role === 'employer' || role === 'household';
  const type = role === 'household' ? 'household' : 'business';
  const profileRoute = student ? '/students/(tabs)/profile' : hirer ? `/employer/(tabs)/profile?type=${type}` : undefined;
  const verificationRoute = student ? '/students/verification-status' : hirer ? `/employer/verification-status?type=${type}` : undefined;
  const workspace: SidebarItem[] = student ? [
    { key: 'home', label: 'Home', route: '/students/(tabs)/home', icon: 'home' },
    { key: 'applications', label: 'My applications', route: '/students/(tabs)/applications', icon: 'description' },
    { key: 'search', label: 'Search jobs', route: '/students/(tabs)/search', icon: 'search' },
    { key: 'messages', label: 'Messages', route: '/students/(tabs)/messages', icon: 'chat-bubble-outline' },
  ] : hirer ? [
    { key: 'dashboard', label: 'Dashboard', route: `/employer/(tabs)/dashboard?type=${type}`, icon: 'space-dashboard' },
    { key: 'jobs', label: 'My jobs', route: `/employer/(tabs)/jobs?type=${type}`, icon: 'work-outline' },
    { key: 'applicants', label: 'Applicants', route: '/employer/applicants-list', icon: 'people-outline' },
    { key: 'post', label: role === 'household' ? 'Post an opening' : 'Post a job', route: `/employer/job-posting?type=${type}`, icon: 'add-circle-outline' },
    { key: 'messages', label: 'Messages', route: '/employer/(tabs)/messages', icon: 'chat-bubble-outline' },
  ] : [];
  workspace.push({ key: 'notifications', label: 'Notifications', route: '/notifications', icon: 'notifications-none' });
  const account: SidebarItem[] = [];
  if (profileRoute) account.push({ key: 'profile', label: 'My profile', route: profileRoute, icon: 'person-outline' });
  if (verificationRoute) account.push({ key: 'verification', label: 'Verification', route: verificationRoute, icon: 'verified-user' });
  account.push({ key: 'settings', label: 'Settings', route: '/settings', icon: 'tune' });
  return {
    profileRoute,
    roleLabel: student ? 'Student account' : hirer ? (role === 'household' ? 'Household account' : 'Business account') : 'Your account',
    sections: [
      { label: 'Workspace', items: workspace },
      { label: 'Account', items: account },
      { label: 'Support', items: [
        { key: 'help', label: 'Help center', route: '/help-center', icon: 'help-outline' },
        { key: 'about', label: 'About DiskarTech', route: '/about-diskartech', icon: 'info-outline' },
      ] as SidebarItem[] },
    ],
  };
}
