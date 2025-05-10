"use client"; // Sidebar and its provider are client components

import type { ReactNode } from 'react';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarInset,
  SidebarRail,
} from '@/components/ui/sidebar';
import { SidebarHeaderContent } from './SidebarHeaderContent';
import { SidebarNav } from './SidebarNav';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen w-full">
      <Sidebar variant="sidebar" collapsible="icon" side="left">
        <SidebarHeader>
          <SidebarHeaderContent />
        </SidebarHeader>
        <Separator className="my-0 bg-sidebar-border" />
        <SidebarContent>
          <SidebarNav />
        </SidebarContent>
        <Separator className="my-0 bg-sidebar-border" />
        <SidebarFooter className="p-4 group-data-[collapsible=icon]:p-2 group-data-[collapsible=icon]:justify-center">
           <div className="flex items-center gap-3 pointer-events-none">
            <Avatar className="h-9 w-9 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8">
              <AvatarImage src="https://picsum.photos/seed/useravatar/100/100" alt="User Avatar" data-ai-hint="user avatar" />
              <AvatarFallback>U</AvatarFallback>
            </Avatar>
            <div className="group-data-[collapsible=icon]:hidden">
              <p className="text-sm font-medium text-sidebar-foreground">Demo User</p>
              <p className="text-xs text-sidebar-foreground/70">user@example.com</p>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarRail />
      <SidebarInset className="flex flex-col">
        {children}
      </SidebarInset>
    </div>
  );
}
