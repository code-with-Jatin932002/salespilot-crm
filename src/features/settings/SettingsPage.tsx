import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { AiSettingsTab } from './AiSettingsTab';
import { AuditLogTab } from './AuditLogTab';
import { OrganizationTab } from './OrganizationTab';
import { PreferencesTab } from './PreferencesTab';
import { ProfileTab } from './ProfileTab';
import { SalesSettingsTab } from './SalesSettingsTab';
import { SecurityTab } from './SecurityTab';
import { TrashTab } from './TrashTab';

type Tab = 'profile' | 'security' | 'organization' | 'sales' | 'ai' | 'preferences' | 'audit' | 'trash';

export default function SettingsPage() {
  const { organization, can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tabs: { value: Tab; label: string }[] = [
    { value: 'profile', label: 'Profile' },
    { value: 'security', label: 'Security' },
    ...(organization && can('org:read') ? [{ value: 'organization' as Tab, label: 'Organization' }] : []),
    ...(organization && can('org:update') ? [{ value: 'sales' as Tab, label: 'Sales settings' }] : []),
    ...(organization && can('ai:manage') ? [{ value: 'ai' as Tab, label: 'AI' }] : []),
    { value: 'preferences', label: 'Preferences' },
    ...(organization && can('audit:read') ? [{ value: 'audit' as Tab, label: 'Audit log' }] : []),
    ...(organization && can('trash:manage') ? [{ value: 'trash' as Tab, label: 'Recycle bin' }] : []),
  ];
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = tabs.some((t) => t.value === requested) ? requested! : 'profile';

  return (
    <div className="animate-fade-in">
      <PageHeader title="Settings" description="Manage your profile, security and workspace preferences." breadcrumbs={[{ label: 'Settings' }]} />
      <Tabs className="mb-6 w-fit max-w-full" tabs={tabs} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} />
      {tab === 'profile' && <ProfileTab />}
      {tab === 'security' && <SecurityTab />}
      {tab === 'organization' && <OrganizationTab />}
      {tab === 'sales' && <SalesSettingsTab />}
      {tab === 'ai' && <AiSettingsTab />}
      {tab === 'audit' && <AuditLogTab />}
      {tab === 'trash' && <TrashTab />}
      {tab === 'preferences' && <PreferencesTab />}
    </div>
  );
}
