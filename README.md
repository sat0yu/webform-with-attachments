# Contact Form with File Attachments (PoC)

A contact form with file upload functionality using Next.js, Google Cloud Storage (GCS) Signed URLs, SendGrid email notifications, and Terraform-managed infrastructure (GCP + Vercel).

## Architecture Overview

For file uploads, we adopt a **Signed URL** approach where the client uploads files directly to GCS without routing through the server. On form submission, a notification email is sent to the operator via SendGrid. Uploaded files are accessible to users within the configured Google Workspace domain.

### Sequence Diagram

```mermaid
sequenceDiagram
    participant Client as Browser (Client)
    participant API as Next.js API Routes<br/>(Vercel)
    participant GCS as Google Cloud Storage
    participant SG as SendGrid

    Note over Client: User fills in the form

    rect rgb(240, 248, 255)
        Note over Client, GCS: File Upload Flow (triggered on each file selection)
        Client->>API: POST /api/upload-url<br/>{fileName, contentType, fileSize}
        API->>API: Rate limit check (10 req/min per IP)
        API->>API: Validate fileSize ≤ 10 MB & content type
        API->>GCS: Issue Signed URL (PUT, Content-Length locked)
        GCS-->>API: Signed URL
        API-->>Client: {signedUrl, objectName, publicUrl}
        Client->>GCS: PUT signedUrl<br/>(upload file directly)
        Note over GCS: Rejects if body size ≠ signed Content-Length
        GCS-->>Client: 200 OK
        Note over Client: File status: Done
    end

    Note over Client: User clicks Submit

    rect rgb(255, 248, 240)
        Note over Client, SG: Form Submission Flow
        Client->>API: POST /api/contact<br/>{name, email, message, attachments}
        API->>API: Validate required fields
        API->>SG: Send notification email<br/>(with attachment download links)
        SG-->>API: 202 Accepted
        API-->>Client: {success: true}
    end
```

### Project Structure

```text
app/
├── page.tsx                    # Contact form UI
├── api/
│   ├── upload-url/route.ts     # Signed URL issuing endpoint (rate-limited)
│   └── contact/route.ts        # Form submission + SendGrid notification
hooks/
├── useFileUpload.ts            # File upload logic (upload-on-selection)
└── useContactForm.ts           # Form state & submission logic
lib/
└── gcs.ts                      # GCS SDK initialization
terraform/
└── main.tf                     # GCP + Vercel infrastructure
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Provision Infrastructure (Terraform)

Terraform manages both GCP resources and Vercel project environment variables.

**Providers:**
- `hashicorp/google ~> 5.0` — GCS bucket, service account, IAM
- `vercel/vercel ~> 2.0` — project import, environment variables

**Required variables** (set in `terraform.tfvars`):

| Variable | Description |
| --- | --- |
| `project_id` | GCP project ID |
| `bucket_name` | GCS bucket name |
| `vercel_api_token` | Vercel API token ([create here](https://vercel.com/account/tokens)) |
| `vercel_project_name` | Existing Vercel project name |
| `sendgrid_api_key` | SendGrid API key with Mail Send permission |
| `notification_email_to` | Company email address to receive notifications |
| `notification_email_from` | Verified sender email in SendGrid |
| `viewer_domain` | Google Workspace domain allowed to download files (e.g. `hom.ma`) |

**Optional variables:**

| Variable | Default | Description |
| --- | --- | --- |
| `region` | `us-west1` | GCP region |
| `allowed_origins` | `["http://localhost:3000"]` | CORS allowed origins |
| `vercel_org_id` | `null` | Vercel team/org ID (for team deployments) |

```bash
cd terraform
terraform init
terraform plan
terraform apply
```

Terraform will:
- Create a GCS bucket with CORS config and 30-day auto-delete lifecycle
- Create a service account with `storage.objectAdmin` and `iam.serviceAccountTokenCreator` roles
- Grant `storage.objectViewer` to the configured Google Workspace domain
- Import the existing Vercel project (without modifying its settings)
- Set all environment variables on the Vercel project (`GCP_*`, `GCS_*`, `SENDGRID_*`, `NOTIFICATION_*`)

### 3. Configure Local Environment Variables

For local development, copy `.env.local.example` to `.env.local`:

```bash
cp .env.local.example .env.local
```

Retrieve the service account key:

```bash
terraform output -raw service_account_key_base64 | base64 --decode > key.json
```

Transfer values from `key.json` into `.env.local`:

- `GCP_PROJECT_ID` ← `project_id`
- `GCP_CLIENT_EMAIL` ← `client_email`
- `GCP_PRIVATE_KEY` ← `private_key`

Also set `GCS_BUCKET_NAME`, `SENDGRID_API_KEY`, `NOTIFICATION_EMAIL_TO`, and `NOTIFICATION_EMAIL_FROM`.

### 4. Start the Development Server

```bash
npm run dev
```

Open <http://localhost:3000> to view the form.

## API Reference

### `POST /api/upload-url`

Issues a signed upload URL. Rate-limited to 10 requests per minute per IP.

**Request:**

```json
{
  "fileName": "document.pdf",
  "contentType": "application/pdf",
  "fileSize": 204800
}
```

**Response:**

```json
{
  "signedUrl": "https://storage.googleapis.com/...",
  "objectName": "uploads/1234567890-uuid.pdf",
  "publicUrl": "https://storage.googleapis.com/bucket/uploads/..."
}
```

**Error codes:** `400` (validation), `429` (rate limited), `500` (internal)

### `POST /api/contact`

Submits the contact form and sends a notification email via SendGrid.

**Request:**

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "message": "Your message here",
  "attachments": ["uploads/1234567890-uuid.pdf"]
}
```

**Response:**

```json
{
  "success": true,
  "message": "Your inquiry has been received."
}
```

## Security

- **File size enforcement**: Signed URL includes `Content-Length` in the signature — GCS rejects uploads where the actual body size doesn't match
- **Rate limiting**: In-memory sliding-window limiter on `/api/upload-url` (10 req/min per IP)
- **Content type allowlist**: Only permitted MIME types can obtain a signed URL
- **Server-side validation**: `fileSize` is required and checked before issuing a URL
- **30-day auto-delete**: GCS lifecycle rule removes old objects automatically

## Supported File Types

PNG, JPEG, GIF, WebP, PDF, Word (.doc/.docx), Excel (.xls/.xlsx), Plain Text (.txt)

**Max file size:** 10 MB

Max file size: 10MB

## Notes

- Newlines in `GCP_PRIVATE_KEY` should be set as `\n` in the environment variable. The code automatically converts them to actual newlines.
- Uploaded files are **automatically deleted after 30 days** via the GCS lifecycle rule.
- Signed URLs expire after **15 minutes**.
