variable "billing_account_id" {
  type        = string
  description = "Billing account to link the new project to, e.g. 01ABCD-23EFGH-45IJKL. Your identity needs roles/billing.user on it."
}

variable "org_id" {
  type        = string
  default     = null
  description = "Organization ID to create the project under. Set this OR folder_id. Needs roles/resourcemanager.projectCreator."
}

variable "folder_id" {
  type        = string
  default     = null
  description = "Folder ID to create the project under (alternative to org_id)."
}

variable "project_id" {
  type        = string
  description = "Base project ID. A short random suffix is appended for global uniqueness; the final ID is in the outputs."
  default     = "gartenius"
}

# e2-micro is Always Free ONLY in us-west1, us-central1, us-east1 (1 per month).
variable "region" {
  type    = string
  default = "us-central1"
  validation {
    condition     = contains(["us-west1", "us-central1", "us-east1"], var.region)
    error_message = "Free-tier e2-micro is only free in us-west1, us-central1, or us-east1."
  }
}

variable "zone" {
  type    = string
  default = "us-central1-a"
}

variable "machine_type" {
  type        = string
  default     = "e2-micro"
  description = "Keep e2-micro to stay in the Always Free tier."
}

variable "domain" {
  type        = string
  description = "Domain served over HTTPS (point its A record at the output vm_ip). Caddy issues the TLS cert for it."
}

variable "acme_email" {
  type        = string
  description = "Email for Let's Encrypt registration / expiry notices."
}

variable "git_repo_url" {
  type        = string
  description = "Cloneable repo URL the VM builds from. For a private repo embed a token (https://oauth2:TOKEN@host/...) or add a deploy key."
}

variable "git_branch" {
  type    = string
  default = "main"
}

variable "ssh_source_cidr" {
  type        = string
  default     = "0.0.0.0/0"
  description = "CIDR allowed to reach SSH (port 22). Lock this to your IP (e.g. 203.0.113.4/32); default is open."
}
