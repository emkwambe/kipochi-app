"use client";

import React from 'react';
import type { ReactNode } from 'react';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarInset,
  SidebarRail,
  SidebarProvider,
} from '@/components/ui/sidebar';
import { SidebarHeaderContent } from './SidebarHeaderContent';
import { SidebarNav } from './SidebarNav';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import type { UserProfile } from '@/lib/types';

interface AppLayoutProps {
  children: ReactNode;
  currentUser: UserProfile | null;
}

export function AppLayout({ children, currentUser }: AppLayoutProps) {
  // Since AppLayout is a client component, it needs to wrap its children in the provider
  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex min-h-screen w-full">
        <Sidebar variant="sidebar" collapsible="icon" side="left">
          <SidebarHeader>
            <SidebarHeaderContent />
          </SidebarHeader>
          <Separator className="my-0 bg-sidebar-border" />
          <SidebarContent>
            <SidebarNav currentUser={currentUser} />
          </SidebarContent>
          <Separator className="my-0 bg-sidebar-border" />
          <SidebarFooter className="p-4 group-data-[collapsible=icon]:p-2 group-data-[collapsible=icon]:justify-center">
             <div className="flex items-center gap-3 pointer-events-none">
              <Avatar className="h-9 w-9 group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8">
                <AvatarImage src={currentUser?.avatarUrl || "https://picsum.photos/seed/useravatar/100/100"} alt="User Avatar" data-ai-hint="user avatar" />
                <AvatarFallback>{currentUser ? currentUser.name.charAt(0).toUpperCase() : 'G'}</AvatarFallback>
              </Avatar>
              <div className="group-data-[collapsible=icon]:hidden">
                <p className="text-sm font-medium text-sidebar-foreground">
                  {currentUser ? currentUser.name : 'Guest User'}
                </p>
                <p className="text-xs text-sidebar-foreground/70">
                  {currentUser ? currentUser.email : 'Not logged in'}
                </p>
              </div>
            </div>
          </SidebarFooter>
        </Sidebar>
        <SidebarRail />
        <SidebarInset className="flex flex-col">
           {React.Children.map(children, child => {
              if (React.isValidElement(child)) {
                // @ts-ignore - Dynamically adding prop, which is acceptable here
                return React.cloneElement(child, { currentUser });
              }
              return child;
            })}
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
