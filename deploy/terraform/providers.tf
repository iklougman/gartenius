terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # No backend block here on purpose: local runs use local state
  # (terraform init && terraform apply). CI drops in deploy/terraform/backend.tf
  # to switch to GitLab's managed Terraform state — see .gitlab-ci.yml.
}

# Project is created by this config (google_project.this), so the provider sets
# only location defaults; every resource pins project = google_project.this.id.
provider "google" {
  region = var.region
  zone   = var.zone
}

provider "random" {}
