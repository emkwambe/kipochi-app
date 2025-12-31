
// src/components/layout/SidebarNav.tsx
"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, PlusCircle, ListChecks, Sparkles, MessageCircleQuestion, LayoutDashboard } from 'lucide-react';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { UserProfile, Role } from '@/lib/types';

const navItems = [
  { href: '/', label: 'Dashboard', icon: Home, roles: ['admin', 'organizer', 'donor', 'anonymous', 'corporate'] },
  { href: '/campaigns/create', label: 'New Campaign', icon: PlusCircle, roles: ['admin', 'organizer', 'corporate'] },
  { href: '/dashboard/organizer', label: 'My Campaigns', icon: LayoutDashboard, roles: ['admin', 'organizer', 'corporate'] },
  { href: '/mchanga', label: 'M-Changa Admin', icon: ListChecks, roles: ['admin'] },
  { href: '/feedback', label: 'Feedback', icon: MessageCircleQuestion, roles: ['admin', 'organizer', 'donor', 'anonymous', 'corporate'] },
];

interface SidebarNavProps {
  currentUser: UserProfile | null;
}

export function SidebarNav({ currentUser }: SidebarNavProps) {
  const pathname = usePathname();
  const currentUserRole = currentUser?.role || 'anonymous';

  const visibleNavItems = navItems.filter(item => {
    return item.roles.includes(currentUserRole as Role); // Ensure currentUserRole is treated as Role type
  });

  return (
    <SidebarMenu>
      {visibleNavItems.map((item) => (
        <SidebarMenuItem key={item.href}>
          <Link href={item.href} passHref>
            <SidebarMenuButton
              className={cn(
                pathname === item.href ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              )}
              isActive={pathname === item.href}
              tooltip={item.label}
              as="a"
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
