
// src/components/layout/SidebarNav.tsx
"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, PlusCircle, ListChecks, Sparkles, MessageCircleQuestion, LayoutDashboard } from 'lucide-react'; // Added LayoutDashboard
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
// import { useAuth } from '@/contexts/AuthContext'; // Hypothetical AuthContext

const navItems = [
  { href: '/', label: 'Dashboard', icon: Home, roles: ['admin', 'organizer', 'donor'] },
  { href: '/campaigns/create', label: 'New Campaign', icon: PlusCircle, roles: ['admin', 'organizer'] },
  { href: '/dashboard/organizer', label: 'My Campaigns', icon: LayoutDashboard, roles: ['admin', 'organizer'] }, // New Organizer Dashboard
  // Example for future expansion if needed. These pages are not built in this step.
  // { href: '/donations', label: 'My Donations', icon: ListChecks, roles: ['donor'] },
  // { href: '/impact', label: 'Impact Stories', icon: Sparkles, roles: ['admin', 'organizer', 'donor'] },
  { href: '/feedback', label: 'Feedback', icon: MessageCircleQuestion, roles: ['admin', 'organizer', 'donor'] },
  { href: '/mchanga', label: 'M-Changa Admin', icon: ListChecks, roles: ['admin'] } 
];

export function SidebarNav() {
  const pathname = usePathname();
  // const { user } = useAuth(); // Hypothetical: const user = { role: 'organizer' };
  const currentUserRole = 'organizer'; // Placeholder: Replace with actual user role from AuthContext or session

  const visibleNavItems = navItems.filter(item => {
    // In a real app, replace 'currentUserRole' with actual role from auth context/session
    // For now, this mock allows organizer to see "My Campaigns"
    return item.roles.includes(currentUserRole) || item.roles.includes('admin'); // Admins see all
  });


  return (
    <SidebarMenu>
      {visibleNavItems.map((item) => (
        <SidebarMenuItem key={item.href}>
          <Link href={item.href} passHref legacyBehavior>
            <SidebarMenuButton
              className={cn(
                pathname === item.href ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              )}
              isActive={pathname === item.href}
              tooltip={item.label}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </SidebarMenuButton>
          </Link>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

