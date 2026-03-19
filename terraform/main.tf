terraform {
  required_version = ">= 1.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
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
  default     = ["http://localhost:3000"]
}

provider "google" {
  project = var.project_id
  region  = var.region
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
