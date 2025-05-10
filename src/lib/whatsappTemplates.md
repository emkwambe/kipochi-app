
# WhatsApp Message Templates for Kipochi

This document provides examples and guidance for creating WhatsApp Message Templates required for the Kipochi application. These templates need tobe submitted to Meta (Facebook) for approval before they can be used for business-initiated conversations or notifications.

**Why Message Templates?**

WhatsApp Business API has rules about when businesses can initiate conversations.
- If a user messages your business first, you have a 24-hour "customer service window" to reply with any type of message.
- Outside this window, or to initiate a conversation, you *must* use a pre-approved Message Template.

Templates are used for transactional messages (e.g., receipts, updates) and non-promotional notifications.

**General Guidelines for Templates:**

1.  **Clear Purpose:** The template's intent should be obvious.
2.  **No Promotional Content:** Templates for notifications should not be purely promotional.
3.  **Variables:** Use placeholders (e.g., `{{1}}`, `{{2}}`) for dynamic content like names, amounts, dates. You'll provide sample values when submitting for approval.
4.  **Formatting:** Limited formatting is allowed (bold \*, italics \_, strikethrough \~).
5.  **Buttons (Optional but Recommended):**
    *   **Call to Action:** URL buttons (e.g., "View Campaign," "Visit Website") or Call buttons.
    *   **Quick Reply:** Pre-defined text responses users can tap (e.g., "Confirm," "Learn More").
6.  **Language:** Submit templates in each language you intend to use.
7.  **Category:** Choose the appropriate category when submitting (e.g., Transactional, Utility, Marketing - though be careful with Marketing).

**Example Templates for Kipochi:**

---

**1. Donation Confirmation & Receipt Notification**

*   **Template Name:** `kipochi_donation_receipt`
*   **Category:** Transactional / Utility
*   **Body:**
    ```
    Dear {{1}},

    Thank you for your generous donation of {{2}} {{3}} to the "{{4}}" campaign! 🎉

    Your support is making a real difference. Your transaction ID is {{5}}.

    We've sent an automated receipt to this chat. If you have any questions, feel free to reply here.

     Asante sana!
    The Kipochi Team 🐘
    ```
    *   `{{1}}`: Donor Name
    *   `{{2}}`: Donated Amount
    *   `{{3}}`: Currency (e.g., KES)
    *   `{{4}}`: Campaign Name
    *   `{{5}}`: Transaction ID
*   **Buttons (Optional):**
    *   Quick Reply: "View My Donations" (if you have a web portal)
    *   Quick Reply: "Contact Support"

---

**2. New Campaign Created (for Group Notification)**

*   **Template Name:** `kipochi_new_campaign_group_alert`
*   **Category:** Utility
*   **Body:**
    ```
    Salaam Kipochi Group! 👋

    A new fundraising campaign, "{{1}}", has just been launched by {{2}}!

    Goal: {{3}} {{4}}
    Purpose: {{5}}

    Let's rally together to support this cause! You can donate directly via this group. Type 'GIVE <amount> {{6}}' to contribute.

    Example: GIVE 500 {{6}}

    Every contribution helps!
    ```
    *   `{{1}}`: Campaign Name
    *   `{{2}}`: Campaign Creator Name
    *   `{{3}}`: Goal Amount
    *   `{{4}}`: Currency
    *   `{{5}}`: Short Campaign Description/Purpose
    *   `{{6}}`: Campaign Keyword/ID for donation
*   **Buttons (Optional):**
    *   URL Button: "View Campaign Details" (linking to the campaign page on your web app)
    *   Quick Reply: "How to Donate?"

---

**3. Impact Story Update (for Group Notification)**

*   **Template Name:** `kipochi_impact_story_update`
*   **Category:** Utility
*   **Body:**
    ```
    🌟 Impact Update for "{{1}}"! 🌟

    {{2}} has shared a new story: "{{3}}"

    "{{4}}"

    See how your contributions are making a difference! An image/video update has been sent to this chat.

    Thank you for your continued support!
    ```
    *   `{{1}}`: Campaign Name
    *   `{{2}}`: Campaign Creator Name / Organization
    *   `{{3}}`: Impact Story Title
    *   `{{4}}`: Impact Story Summary (short)
*   **Buttons (Optional):**
    *   URL Button: "Read Full Story" (if available on web)
    *   Quick Reply: "Donate Again"

---

**How to Get Templates Approved:**

1.  Log in to your WhatsApp Business Manager account.
2.  Navigate to "Message Templates."
3.  Click "Create Message Template."
4.  Fill in the details: Category, Name, Language(s), Body content (with placeholders), Buttons (if any), and provide sample content for each placeholder.
5.  Submit for review. Approval can take a few minutes to a few days.

**Important Notes for Implementation:**

*   Once a template is approved, you'll use its *namespace* and *element name* (template name) when sending messages via the API.
*   The order and number of placeholders in your API call must exactly match the approved template.
*   Keep track of your approved templates and their structures.

This guidance should help in preparing the necessary message templates for the Kipochi application's WhatsApp integration.
