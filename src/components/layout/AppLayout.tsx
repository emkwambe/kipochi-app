
"use client"; // Sidebar and its provider are client components

import React from 'react'; // Added this line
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
import type { UserProfile } from '@/lib/types'; // Import UserProfile

interface AppLayoutProps {
  children: ReactNode;
  currentUser: UserProfile | null; // Add currentUser prop
}

export function AppLayout({ children, currentUser }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen w-full">
      <Sidebar variant="sidebar" collapsible="icon" side="left">
        <SidebarHeader>
          <SidebarHeaderContent />
        </SidebarHeader>
        <Separator className="my-0 bg-sidebar-border" />
        <SidebarContent>
          <SidebarNav currentUser={currentUser} /> {/* Pass currentUser to SidebarNav */}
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
      {/*
        This approach for passing currentUser to children might need adjustment
        depending on how children are structured. Consider an AuthContext for broader access.
      */}
      <SidebarInset className="flex flex-col">
         {React.Children.map(children, child => {
            if (React.isValidElement(child)) {
              // @ts-ignore - Dynamically adding prop, consider context for better type safety
              return React.cloneElement(child, { currentUser });
            }
            return child;
          })}
      </SidebarInset>
    </div>
  );
}
