// src/app/api-docs/page.tsx
"use client";

import SwaggerUI from "swagger-ui-react";
import "swagger-ui-react/swagger-ui.css";
import { AppLayout } from "@/components/layout/AppLayout"; // Assuming AppLayout can wrap this
import { PageHeader } from "@/components/layout/PageHeader";

type Props = {};

function ApiDocPage({}: Props) {
  // In a client component, you can fetch the spec or point directly to the URL
  // For Next.js App Router, if the spec is served by an API route, use that URL.
  const specUrl = "/api/openapi.json";

  return (
    <AppLayout>
        <PageHeader title="Kipochi API Documentation" />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
             <SwaggerUI url={specUrl} />
        </main>
    </AppLayout>
  );
}

export default ApiDocPage;
