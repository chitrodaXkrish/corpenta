# UPI screenshot upload setup

## 1. Configure Google Drive and Apps Script

1. Create a dedicated folder in Google Drive for payment screenshots. Restrict access to the people who review payments.
2. Open [script.google.com](https://script.google.com), create a project, and paste `scripts/google-drive-payment-upload.gs` into its editor.
3. In **Project Settings → Script Properties**, add:
   - `GOOGLE_APPS_SCRIPT_SECRET`: the shared secret supplied for this integration.
   - `DRIVE_FOLDER_ID`: optional override for the folder ID configured in the source (`1mnME3gY9fR_rNQnZQ6OOcVGKlTprMWOo`). Set this only if you want a different destination.
4. Deploy as a **Web app**, executing as your account, with access set to **Anyone**. The endpoint is protected by the shared secret. Copy the deployed `/exec` URL. Re-deploy a new version after script edits.

The shared secret must match the website server environment variable. The source has the supplied payment folder ID as its default. The Apps Script owner must have access to that folder and authorize Drive access on the first run. The app accepts JSON from the website backend only. Do not call it directly from the browser. Each saved file is named `ORDERID_TIMESTAMP_FILENAME` and receives the order/customer/amount/upload timestamp description.

## 2. Configure the website

Set these server environment variables in local `.env.local` and the production hosting environment. Do not prefix them with `NEXT_PUBLIC_`:

- `GOOGLE_APPS_SCRIPT_URL`: deployed `/exec` URL.
- `GOOGLE_APPS_SCRIPT_SECRET`: same value as the Apps Script property.
- `EMAIL_API_KEY`: Resend API key.
- `EMAIL_FROM`: a sender address verified with Resend.

Supabase must also have `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` configured. The screenshot upload uses authenticated enrollment and the existing service-role client.

Apply the migration `supabase/migrations/202612010001_upi_enrollment_details.sql` to enable the admin-only manual payment confirmation procedure. Enrollment name, email and phone are stored with the existing Supabase payment record; student email delivery uses the authenticated Supabase account. The app uses administrator accounts with the `admin` role in `user_roles` as recipients; ensure those accounts have valid email addresses and the role is assigned.

The public UPI QR image is `public/QR.jpeg`. Replace it with the correct payment QR when needed while keeping that path.

## 3. Checkout and verification behavior

A student signs in, submits name/email/phone, scans the QR, and uploads a JPEG, PNG, or WebP screenshot up to 5 MB. The backend checks the authenticated owner and pending UPI order before proxying the image to Apps Script. Image bytes are sent only to Google Drive, not Supabase. Supabase stores the enrollment details and Drive file ID reference. The payment stays `pending`; administrators must verify receipt of funds and activate enrollment separately. A screenshot is not proof of payment.

After a successful Drive upload, the server sends a confirmation email to the student and all Supabase admin users through Resend. Email delivery failures are reported in the API response and checkout confirmation; they do not change the payment status.
