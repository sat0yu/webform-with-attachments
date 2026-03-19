# Contact Form with File Attachments (PoC)

A contact form with file upload functionality using Next.js and Google Cloud Storage (GCS) with a Signed URL approach.

## Architecture Overview

For file uploads, we adopt a **Signed URL** approach where the client uploads files directly to GCS without routing through the server.

### Sequence Diagram

```mermaid
sequenceDiagram
    participant Client as Browser (Client)
    participant API as Next.js API Routes<br/>(Vercel)
    participant GCS as Google Cloud Storage

    Note over Client: User fills in the form

    rect rgb(240, 248, 255)
        Note over Client, GCS: File Upload Flow (triggered on each file selection)
        Client->>API: POST /api/upload-url<br/>{fileName, contentType}
        API->>API: Generate object name with UUID
        API->>GCS: Issue Signed URL (PUT)
        GCS-->>API: Signed URL
        API-->>Client: {signedUrl, objectName, publicUrl}
        Client->>GCS: PUT signedUrl<br/>(upload file directly)
        GCS-->>Client: 200 OK
        Note over Client: File status: Done
    end

    Note over Client: User clicks Submit

    rect rgb(255, 248, 240)
        Note over Client, API: Form Submission Flow
        Client->>API: POST /api/contact<br/>{name, email, message, attachments}
        API->>API: Validate & process<br/>(save to DB, send notification, etc.)
        API-->>Client: {success: true}
    end
```

### Component Structure

```text
app/
├── page.tsx                    # Contact form (frontend)
├── api/
│   ├── upload-url/route.ts     # Signed URL issuing endpoint
│   └── contact/route.ts        # Form submission endpoint
lib/
└── gcs.ts                      # GCS SDK initialization & utilities
terraform/
└── main.tf                     # GCS bucket, SA & IAM definitions
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Provision GCP Infrastructure (Terraform)

```bash
cd terraform

terraform init

terraform plan \
  -var="project_id=YOUR_PROJECT_ID" \
  -var="bucket_name=YOUR_BUCKET_NAME" \
  -var='allowed_origins=["http://localhost:3000","https://your-app.vercel.app"]'

terraform apply \
  -var="project_id=YOUR_PROJECT_ID" \
  -var="bucket_name=YOUR_BUCKET_NAME" \
  -var='allowed_origins=["http://localhost:3000","https://your-app.vercel.app"]'
```

Retrieve the service account key:

```bash
terraform output -raw service_account_key_base64 | base64 --decode > key.json
```

### 3. Configure Environment Variables

Copy `.env.local.example` to `.env.local` and fill in the values.

```bash
cp .env.local.example .env.local
```

Transfer the following values from `key.json`:

- `GCP_PROJECT_ID` → `project_id`
- `GCP_CLIENT_EMAIL` → `client_email`
- `GCP_PRIVATE_KEY` → `private_key` (write newlines as `\n` on a single line)

### 4. Start the Development Server

```bash
npm run dev
```

Open <http://localhost:3000> to view the form.

## API Reference

### `POST /api/upload-url`

Issues a signed upload URL.

**Request:**

```json
{
  "fileName": "document.pdf",
  "contentType": "application/pdf"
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

### `POST /api/contact`

Submits the contact form.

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

## Supported File Types

PNG, JPEG, GIF, WebP, PDF, Word (.doc/.docx), Excel (.xls/.xlsx), Plain Text (.txt)

Max file size: 10MB

## Notes

- Newlines in `GCP_PRIVATE_KEY` should be set as `\n` in the environment variable. The code automatically converts them to actual newlines.
- Uploaded files are **automatically deleted after 30 days** via the GCS lifecycle rule.
- Signed URLs expire after **15 minutes**.
