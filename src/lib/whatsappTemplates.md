

# WhatsApp Message Templates for Kipochi

This document provides examples and guidance for creating WhatsApp Message Templates required for the Kipochi application. These templates need tobe submitted to Meta (Facebook) for approval before they can be used for business-initiated conversations or notifications.

**Why Message Templates?**

WhatsApp Business API has rules about when businesses can initiate conversations.
- If a user messages your business first, you have a 24-hour "customer service window" to reply with any type of message.
- Outside this window, or to initiate a conversation, you *must* use a pre-approved Message Template.

Templates are used for transactional messages (e.g., receipts, updates) and non-promotional notifications. Interactive messages (buttons, lists) sent by the business *must* also be based on approved templates.

**General Guidelines for Templates:**

1.  **Clear Purpose:** The template's intent should be obvious.
2.  **No Promotional Content:** Templates for notifications should not be purely promotional.
3.  **Variables:** Use placeholders (e.g., `{{1}}`, `{{2}}`) for dynamic content like names, amounts, dates. You'll provide sample values when submitting for approval.
4.  **Formatting:** Limited formatting is allowed (bold \*, italics \_, strikethrough \~).
5.  **Buttons (Optional but Recommended):**
    *   **Call to Action:** URL buttons (e.g., "View Campaign," "Visit Website") or Call buttons.
    *   **Quick Reply:** Pre-defined text responses users can tap (e.g., "Confirm," "Learn More"). These are simpler buttons and don't require as much pre-configuration in the template itself, the payload is sent at runtime. *For interactive reply buttons, the button text (title) and payload (id) are defined when sending the message, not fixed in the template itself.* The template defines the *structure* and allows for a certain number of buttons.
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
*   **Buttons (Optional - Quick Reply Type):**
    *   Button 1: "View My Donations" (Payload defined at send time)
    *   Button 2: "Contact Support" (Payload defined at send time)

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
*   **Buttons (Optional - URL and Quick Reply):**
    *   Button 1 (URL): "View Campaign Details" (URL parameter: `{{7}}`)
    *   Button 2 (Quick Reply): "How to Donate?" (Payload defined at send time)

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
*   **Buttons (Optional - URL and Quick Reply):**
    *   Button 1 (URL): "Read Full Story" (URL parameter: `{{5}}`)
    *   Button 2 (Quick Reply): "Donate Again" (Payload defined at send time)

---

**4. Interactive Donation Confirmation (Button Message)**

*   **Template Name:** `kipochi_interactive_donation_confirm`
*   **Category:** Transactional / Utility
*   **Header (Optional - Text):** `Confirm Your Donation`
*   **Body:**
    ```
    You're about to donate *{{1}} {{2}}* to the campaign: *"{{3}}"*.\n\nPlease confirm your donation via {{4}}.
    ```
    *   `{{1}}`: Amount
    *   `{{2}}`: Currency
    *   `{{3}}`: Campaign Name
    *   `{{4}}`: Default Payment Method (e.g., M-Pesa)
*   **Footer (Optional - Text):** `Tap a button to proceed.`
*   **Buttons (Define as Reply Buttons - Max 3):**
    *   *(The actual text and IDs of these buttons will be set dynamically when sending the message, but the template must allow for buttons.)*
    *   Example dynamic buttons you would send:
        1.  Title: "Confirm (M-Pesa)", ID: `CONFIRM_DONATION|campaignId|amount|currency|M-Pesa`
        2.  Title: "Other Payment Method", ID: `CHOOSE_PAYMENT|campaignId|amount|currency`
        3.  Title: "Cancel", ID: `CANCEL_DONATION|campaignId`
*   **Note:** When submitting this template type, you generally specify that it's an "Interactive" message with "Reply Buttons". You might need to provide example button titles in the submission but state that they are dynamic.

---

**5. Campaign Goal Reached Notification**

*   **Template Name:** `kipochi_campaign_goal_reached`
*   **Category:** Utility
*   **Body:**
    ```
    🎉 Amazing News! 🎉

    The fundraising campaign "{{1}}" has successfully reached its goal of {{2}} {{3}}!

    A heartfelt thank you to everyone who contributed. Your generosity is making a huge impact! 💖

    You can view the campaign here: [Link to Campaign Page - `{{4}}`]

    The Kipochi Team 🐘
    ```
    *   `{{1}}`: Campaign Name
    *   `{{2}}`: Goal Amount
    *   `{{3}}`: Currency
    *   `{{4}}`: Link to Campaign Page (URL)
*   **Buttons (Optional - URL):**
    *   Button 1 (URL): "View Campaign" (URL parameter derived from `{{4}}`)

---

**6. Recurring Donation Reminder**

*   **Template Name:** `kipochi_recurring_donation_reminder`
*   **Category:** Transactional / Utility
*   **Body:**
    ```
    Hi {{1}},

    This is a friendly reminder that your next recurring donation of {{2}} {{3}} for the "{{4}}" campaign is scheduled for {{5}}.

    Thank you for your continued support! 🙏

    You can manage your recurring donations or make changes here: [Link to Manage Recurring Donations - `{{6}}`]
    ```
    *   `{{1}}`: Donor Name
    *   `{{2}}`: Donation Amount
    *   `{{3}}`: Currency
    *   `{{4}}`: Campaign Name
    *   `{{5}}`: Next Donation Date (e.g., "July 25, 2024")
    *   `{{6}}`: Link to a page where users can manage their recurring donations (URL)
*   **Buttons (Optional - URL):**
    *   Button 1 (URL): "Manage Donations" (URL parameter derived from `{{6}}`)

---

**7. Campaign Ending Soon Notification**

*   **Template Name:** `kipochi_campaign_ending_soon`
*   **Category:** Utility
*   **Body:**
    ```
    Just a friendly heads-up! 📣

    The fundraising campaign "{{1}}" is ending soon, on {{2}}. There's still time to contribute and help reach the goal of {{3}} {{4}}.

    Every shilling makes a difference!

    Donate here: [Link to Campaign Page - `{{5}}`]
    ```
    *   `{{1}}`: Campaign Name
    *   `{{2}}`: Campaign End Date (e.g., "August 1, 2024")
    *   `{{3}}`: Goal Amount
    *   `{{4}}`: Currency
    *   `{{5}}`: Link to Campaign Page (URL)
*   **Buttons (Optional - URL and Quick Reply):**
    *   Button 1 (URL): "Donate Now" (URL parameter derived from `{{5}}`)
    *   Button 2 (Quick Reply): "Share Campaign" (Payload defined at send time to trigger sharing options or info)

---

**8. General Campaign Update Notification (for group)**
*   **Template Name:** `kipochi_general_campaign_update`
*   **Category:** Utility
*   **Body:**
    ```
    📢 Quick update for the "{{1}}" campaign!

    {{2}}

    Stay tuned for more news!
    ```
    *   `{{1}}`: Campaign Name
    *   `{{2}}`: Update Message
*   **Buttons (Optional - URL):**
    *   Button 1 (URL): "View Campaign" (URL parameter: `{{3}}`)


---

**9. Pledge Reminder Notification**

*   **Template Name:** `kipochi_pledge_reminder`
*   **Category:** Utility
*   **Body:**
    ```
    Hi {{1}},

    Just a friendly reminder about your pledge of {{2}} {{3}} for the "{{4}}" campaign.
    {{5}}
    You can fulfill your pledge now by replying: GIVE {{2}} {{6}}

    Your support is greatly appreciated!
    The Kipochi Team
    ```
    *   `{{1}}`: Pledger's Name
    *   `{{2}}`: Pledged Amount
    *   `{{3}}`: Currency
    *   `{{4}}`: Campaign Name
    *   `{{5}}`: Optional: "It was due on [Expected Fulfillment Date]." or "Thank you for your commitment!"
    *   `{{6}}`: Campaign Keyword/ID for donation
*   **Buttons (Optional - Quick Reply):**
    *   Button 1: Title: "Fulfill Pledge Now", ID: `FULFILL_PLEDGE|pledgeId|campaignId|amount|currency`
    *   Button 2: Title: "View Campaign", ID: `VIEW_CAMPAIGN|campaignId`

---

**How to Get Templates Approved:**

1.  Log in to your WhatsApp Business Manager account.
2.  Navigate to "Message Templates."
3.  Click "Create Message Template."
4.  Fill in the details: Category, Name, Language(s), Body content (with placeholders), Buttons (if any), and provide sample content for each placeholder.
    *   For interactive button templates, select the "Interactive" message type and "Buttons" option. You'll define the number of buttons (up to 3 reply buttons). The button content (title, ID) is set at the time of sending.
5.  Submit for review. Approval can take a few minutes to a few days.

**Important Notes for Implementation:**

*   Once a template is approved, you'll use its *namespace* and *element name* (template name) when sending messages via the API.
*   The order and number of placeholders in your API call must exactly match the approved template.
*   For interactive messages, the API call will include the dynamic button details (IDs, titles) within the allowed structure of the template.
*   Keep track of your approved templates and their structures.

This guidance should help in preparing the necessary message templates for the Kipochi application's WhatsApp integration.


```