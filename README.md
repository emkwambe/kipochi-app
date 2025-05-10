# Firebase Studio

This is a NextJS starter in Firebase Studio.

To get started, take a look at src/app/page.tsx.

## Secrets Management

In a production environment, sensitive information such as API keys, database credentials, and other secrets are not stored directly in environment files or committed to the repository. Instead, they are managed using a dedicated secrets management service like:

*   **AWS Secrets Manager**
*   **Google Cloud Secret Manager**
*   **HashiCorp Vault**

These services provide secure storage, access control, and auditing for your secrets. The application would then retrieve these secrets at runtime or during the build process, typically injecting them as environment variables into the application environment.

For local development, placeholder values can be set in a `.env.local` file (which should be gitignored). The `.env` file in this repository contains examples of such placeholder variables (e.g., `DATABASE_URL_SECRET`, `WHATSAPP_ACCESS_TOKEN_SECRET`). When deploying, ensure your CI/CD pipeline or deployment process integrates with your chosen secrets manager to populate these environment variables securely.

## API Documentation

API documentation for this project can be accessed via the interactive Swagger UI:

- **[Kipochi API Documentation (Swagger UI)](/api-docs)**

The API specification is available in OpenAPI 3.0 format at `/api/openapi.json`.

(Previous Markdown documentation in `docs/api/` is now superseded by the Swagger UI.)
```
