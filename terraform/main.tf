terraform {
  required_version = ">= 1.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 2.0"
    }
  }
}

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-west1"
}

variable "bucket_name" {
  description = "GCS bucket name for form attachments"
  type        = string
}

variable "allowed_origins" {
  description = "CORS allowed origins (e.g. Vercel domain, localhost)"
  type        = list(string)
  default     = ["http://localhost:3000", "https://webform-with-attachments.vercel.app"]
}

variable "vercel_api_token" {
  description = "Vercel API token"
  type        = string
  sensitive   = true
}

variable "vercel_org_id" {
  description = "Vercel team/org ID (for team deployments; omit for personal)"
  type        = string
  default     = null
}

variable "vercel_project_name" {
  description = "Vercel project name"
  type        = string
}

variable "sendgrid_api_key" {
  description = "SendGrid API key"
  type        = string
  sensitive   = true
}

variable "notification_email_to" {
  description = "Email address to receive contact form notifications"
  type        = string
}

variable "notification_email_from" {
  description = "Verified sender email address for SendGrid"
  type        = string
}

variable "viewer_domain" {
  description = "Google Workspace domain allowed to download uploaded files"
  type        = string
}

provider "google" {
  project = var.project_id
  region  = var.region
}

provider "vercel" {
  api_token = var.vercel_api_token
  team      = var.vercel_org_id
}

# -----------------------------------------------------------------------------
# GCS Bucket
# -----------------------------------------------------------------------------
resource "google_storage_bucket" "attachments" {
  name     = var.bucket_name
  location = var.region

  uniform_bucket_level_access = true
  force_destroy               = true

  # Auto-delete objects after 30 days
  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  cors {
    origin          = var.allowed_origins
    method          = ["PUT"]
    response_header = ["Content-Type"]
    max_age_seconds = 3600
  }
}

# -----------------------------------------------------------------------------
# Service Account
# -----------------------------------------------------------------------------
resource "google_service_account" "form_uploader" {
  account_id   = "form-uploader"
  display_name = "Form Attachment Uploader"
}

# Allow the SA to create/read/delete objects in the bucket
resource "google_storage_bucket_iam_member" "object_admin" {
  bucket = google_storage_bucket.attachments.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.form_uploader.email}"
}

# Allow @<viewer_domain> users to view/download uploaded files
resource "google_storage_bucket_iam_member" "domain_viewer" {
  bucket = google_storage_bucket.attachments.name
  role   = "roles/storage.objectViewer"
  member = "domain:${var.viewer_domain}"
}

# Allow the SA to sign blobs (required for generating Signed URLs)
resource "google_project_iam_member" "token_creator" {
  project = var.project_id
  role    = "roles/iam.serviceAccountTokenCreator"
  member  = "serviceAccount:${google_service_account.form_uploader.email}"
}

# Generate a key for the service account
resource "google_service_account_key" "form_uploader_key" {
  service_account_id = google_service_account.form_uploader.name
}

# -----------------------------------------------------------------------------
# Outputs
# -----------------------------------------------------------------------------
output "bucket_name" {
  value = google_storage_bucket.attachments.name
}

output "service_account_email" {
  value = google_service_account.form_uploader.email
}

output "service_account_key_base64" {
  value     = google_service_account_key.form_uploader_key.private_key
  sensitive = true
}

# -----------------------------------------------------------------------------
# Vercel Project
# -----------------------------------------------------------------------------
resource "vercel_project" "main" {
  name = var.vercel_project_name

  lifecycle {
    ignore_changes = all
  }
}

import {
  to = vercel_project.main
  id = var.vercel_project_name
}

# GCP-related env vars (derived from Terraform-managed resources)
resource "vercel_project_environment_variable" "gcp_project_id" {
  project_id = vercel_project.main.id
  key        = "GCP_PROJECT_ID"
  value      = var.project_id
  target     = ["production", "preview"]
}

resource "vercel_project_environment_variable" "gcp_client_email" {
  project_id = vercel_project.main.id
  key        = "GCP_CLIENT_EMAIL"
  value      = google_service_account.form_uploader.email
  target     = ["production", "preview"]
}

resource "vercel_project_environment_variable" "gcp_private_key" {
  project_id = vercel_project.main.id
  key        = "GCP_PRIVATE_KEY"
  value      = jsondecode(base64decode(google_service_account_key.form_uploader_key.private_key)).private_key
  sensitive  = true
  target     = ["production", "preview"]
}

resource "vercel_project_environment_variable" "gcs_bucket_name" {
  project_id = vercel_project.main.id
  key        = "GCS_BUCKET_NAME"
  value      = google_storage_bucket.attachments.name
  target     = ["production", "preview"]
}

# SendGrid env vars
resource "vercel_project_environment_variable" "sendgrid_api_key" {
  project_id = vercel_project.main.id
  key        = "SENDGRID_API_KEY"
  value      = var.sendgrid_api_key
  sensitive  = true
  target     = ["production", "preview"]
}

resource "vercel_project_environment_variable" "notification_email_to" {
  project_id = vercel_project.main.id
  key        = "NOTIFICATION_EMAIL_TO"
  value      = var.notification_email_to
  target     = ["production", "preview"]
}

resource "vercel_project_environment_variable" "notification_email_from" {
  project_id = vercel_project.main.id
  key        = "NOTIFICATION_EMAIL_FROM"
  value      = var.notification_email_from
  target     = ["production", "preview"]
}
