// src/app/api-docs/page.tsx
"use client";

import SwaggerUI from "swagger-ui-react";
import "swagger-ui-react/swagger-ui.css";
// Removed AppLayout import
import { PageHeader } from "@/components/layout/PageHeader";
import type { UserProfile } from "@/lib/types"; // Added UserProfile

interface ApiDocPageProps { // Changed from type Props = {}
  currentUser?: UserProfile | null;
}

function ApiDocPage({ currentUser }: ApiDocPageProps) { // Accept currentUser
  const specUrl = "/api/openapi.json";

  return (
    // AppLayout removed
    <>
        <PageHeader title="Kipochi API Documentation" />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
             <SwaggerUI url={specUrl} />
        </main>
    </>
  );
}

export default ApiDocPage;
