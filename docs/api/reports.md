# Report Generation API Documentation

This document describes the API endpoint for generating reports from the Kipochi application.

## Base URL

All API endpoints are relative to the application's base URL. For example, if your application is hosted at `https://kipochi.app`, the report generation endpoint would be `https://kipochi.app/api/reports/generate`.

## Authentication

This endpoint requires user authentication. The user must be logged in, and their role (admin or organizer) will determine the scope of data they can access.
- Admins can generate reports for all campaigns.
- Organizers can generate reports only for campaigns they created.

---

## Generate Report

### `GET /api/reports/generate`

This endpoint generates reports in either CSV or PDF format for donations or campaign summaries.

**Query Parameters:**

*   `format` (string, required): The desired format of the report.
    *   Enum: `"csv"`, `"pdf"`
*   `reportType` (string, required): The type of report to generate.
    *   Enum: `"donations"`, `"campaigns_summary"`
*   `campaignId` (string, optional): The ID of a specific campaign to report on.
    *   If not provided, the report will include data for all accessible campaigns (all for admin, organizer's own for organizer).
*   `startDate` (string, optional): The start date for filtering data (ISO 8601 format, e.g., `YYYY-MM-DD`).
    *   If provided, only data on or after this date will be included.
*   `endDate` (string, optional): The end date for filtering data (ISO 8601 format, e.g., `YYYY-MM-DD`).
    *   If provided, only data on or before this date will be included.

**Responses:**

*   **If `format=csv`:**
    *   **`200 OK`**:
        *   **Content-Type:** `text/csv`
        *   **Content-Disposition:** `attachment; filename="kipochi_report_[reportType]_[timestamp].csv"`
        *   **Body:** The CSV content.
    *   **Report Types for CSV:**
        *   `reportType=donations`:
            *   Columns: `Donation ID`, `Campaign ID`, `Campaign Name`, `Donor Name`, `Donation Date`, `Gross Amount`, `Fees`, `Net Amount`, `Currency`, `Payment Method`, `Status`, `Transaction ID`, `Gateway Ref`, `Recurring Frequency`, `Next Recurring Date`
        *   `reportType=campaigns_summary`:
            *   Columns: `Campaign ID`, `Campaign Name`, `Status`, `Start Date`, `End Date`, `Goal Amount`, `Current Amount Raised (Net)`, `Total Donations Count`, `Currency`, `Category`, `Creator Name`

*   **If `format=pdf` (Currently Simulated):**
    *   **`200 OK`**:
        *   **Content-Type:** `application/json`
        *   **Body (JSON):**
            ```json
            {
              "success": true,
              "message": "PDF generation is simulated. Report data logged to server console.",
              "reportType": "donations", // or "campaigns_summary"
              "filterCampaignId": "campaign-id-123", // if provided
              "filterStartDate": "2024-01-01",    // if provided
              "filterEndDate": "2024-06-30",      // if provided
              "simulatedDataItemsCount": 50       // number of items that would be in the PDF
            }
            ```
            *In a full implementation, this would return `Content-Type: application/pdf` and the PDF file data.*

*   **`400 Bad Request`**:
    *   **Content-Type:** `application/json`
    *   **Body (JSON):** Example:
        ```json
        {
          "success": false,
          "error": "Invalid query parameters.",
          "details": { /* Zod validation error details */ }
        }
        ```
    *   Sent if query parameters are missing or invalid (e.g., invalid `format` or `reportType`, invalid date format).

*   **`401 Unauthorized` / `403 Forbidden`**:
    *   **Content-Type:** `application/json`
    *   **Body (JSON):**
        ```json
        { "success": false, "error": "Unauthorized" }
        ```
        or
        ```json
        { "success": false, "error": "Access denied to this campaign report." }
        ```
    *   Sent if the user is not authenticated or does not have permission to access the requested report data.

*   **`404 Not Found`**:
    *   **Content-Type:** `application/json`
    *   **Body (JSON):**
        ```json
        { "success": false, "error": "Campaign not found." }
        ```
    *   Sent if a specific `campaignId` is provided but the campaign does not exist.

*   **`500 Internal Server Error`**:
    *   **Content-Type:** `application/json`
    *   **Body (JSON):**
        ```json
        { "success": false, "error": "Server error: [error message]" }
        ```
    *   Sent if an unexpected error occurs on the server.

**Example Requests:**

*   **Get CSV of all donations:**
    ```
    GET /api/reports/generate?format=csv&reportType=donations
    ```

*   **Get PDF summary for a specific campaign within a date range:**
    ```
    GET /api/reports/generate?format=pdf&reportType=campaigns_summary&campaignId=school-fees-drive-1&startDate=2024-01-01&endDate=2024-03-31
    ```
---
