import {
  Activity,
  BarChart3,
  Building,
  Building2,
  CheckSquare,
  Contact,
  Handshake,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { AiFeature } from '@/types';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Any of these permissions grants access (empty = everyone signed in). */
  perms: string[];
  /** Requires an organization context (hidden for super admins without one). */
  needsOrg?: boolean;
  superAdminOnly?: boolean;
  /** Shown only when the organization has turned on this AI feature. */
  aiFeature?: AiFeature;
}

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, perms: ['dashboard:read'], needsOrg: true },
      { to: '/leads', label: 'Leads', icon: Target, perms: ['leads:read:all', 'leads:read:team', 'leads:read:own'], needsOrg: true },
      { to: '/contacts', label: 'Contacts', icon: Contact, perms: ['contacts:read:all', 'contacts:read:team', 'contacts:read:own'], needsOrg: true },
      { to: '/companies', label: 'Companies', icon: Building, perms: ['companies:read:all', 'companies:read:team', 'companies:read:own'], needsOrg: true },
      { to: '/deals', label: 'Deals', icon: Handshake, perms: ['deals:read:all', 'deals:read:team', 'deals:read:own'], needsOrg: true },
      { to: '/tasks', label: 'Tasks', icon: CheckSquare, perms: ['tasks:read:all', 'tasks:read:team', 'tasks:read:own'], needsOrg: true },
      { to: '/activities', label: 'Activities', icon: Activity, perms: ['activities:read:all', 'activities:read:team', 'activities:read:own'], needsOrg: true },
    ],
  },
  {
    title: 'Insights',
    items: [
      { to: '/reports', label: 'Reports', icon: BarChart3, perms: ['reports:read:all', 'reports:read:team', 'reports:read:own'], needsOrg: true },
      { to: '/ask', label: 'Ask Your CRM', icon: MessageSquareText, perms: ['ai:use'], needsOrg: true, aiFeature: 'ASK_CRM' },
    ],
  },
  {
    title: 'Organization',
    items: [
      { to: '/team', label: 'Team Management', icon: Users, perms: ['team:read'], needsOrg: true },
      { to: '/settings', label: 'Settings', icon: Settings, perms: [] },
    ],
  },
  {
    title: 'Platform',
    items: [{ to: '/admin/organizations', label: 'Organizations', icon: Building2, perms: ['platform:organizations:read'], superAdminOnly: true }],
  },
];
