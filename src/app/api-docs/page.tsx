// src/app/api-docs/page.tsx
"use client";

import SwaggerUI from "swagger-ui-react";
import "swagger-ui-react/swagger-ui.css";
import { PageHeader } from "@/components/layout/PageHeader";
import type { UserProfile } from "@/lib/types";

interface ApiDocPageProps {
  currentUser?: UserProfile | null;
}

function ApiDocPage({ currentUser }: ApiDocPageProps) {
  const specUrl = "/api/openapi.json";

  return (
    <>
        <PageHeader title="Kipochi API Documentation" />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
             <SwaggerUI url={specUrl} />
        </main>
    </>
  );
}

export default ApiDocPage;
