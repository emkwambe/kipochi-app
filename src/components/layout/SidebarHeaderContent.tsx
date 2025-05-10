"use client";
import Link from 'next/link';
import { KipochiLogo } from '@/components/icons/KipochiLogo';

export function SidebarHeaderContent() {
  return (
    <Link href="/" className="flex items-center gap-2 px-3 py-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-4">
      <KipochiLogo className="h-7 w-7 text-sidebar-primary group-data-[collapsible=icon]:h-7 group-data-[collapsible=icon]:w-7" />
      <span className="text-lg font-semibold text-sidebar-foreground group-data-[collapsible=icon]:hidden">
        Kipochi
      </span>
    </Link>
  );
}
