# Short suffix so the project ID is globally unique on repeated applies.
resource "random_id" "suffix" {
  byte_length = 2
}

# ── project + APIs ────────────────────────────────────────────────────────────
resource "google_project" "this" {
  name            = var.project_id
  project_id      = "${var.project_id}-${random_id.suffix.hex}"
  billing_account = var.billing_account_id
  org_id          = var.org_id
  folder_id       = var.folder_id
}

resource "google_project_service" "compute" {
  project            = google_project.this.project_id
  service            = "compute.googleapis.com"
  disable_on_destroy = false
}

# ── network ───────────────────────────────────────────────────────────────────
resource "google_compute_network" "vpc" {
  project                 = google_project.this.project_id
  name                    = "gartenius-net"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.compute]
}

resource "google_compute_subnetwork" "subnet" {
  project       = google_project.this.project_id
  name          = "gartenius-subnet"
  region        = var.region
  network       = google_compute_network.vpc.id
  ip_cidr_range = "10.10.0.0/24"
}

resource "google_compute_firewall" "web" {
  project       = google_project.this.project_id
  name          = "allow-web"
  network       = google_compute_network.vpc.id
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["gartenius"]
  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
}

resource "google_compute_firewall" "ssh" {
  project       = google_project.this.project_id
  name          = "allow-ssh"
  network       = google_compute_network.vpc.id
  source_ranges = [var.ssh_source_cidr]
  target_tags   = ["gartenius"]
  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

# ── static external IP (stable target for the domain's A record) ───────────────
resource "google_compute_address" "ip" {
  project    = google_project.this.project_id
  name       = "gartenius-ip"
  region     = var.region
  depends_on = [google_project_service.compute]
}

# ── the VM ─────────────────────────────────────────────────────────────────────
resource "google_compute_instance" "vm" {
  project      = google_project.this.project_id
  name         = "gartenius"
  machine_type = var.machine_type
  zone         = var.zone
  tags         = ["gartenius"]

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-12"
      size  = 30 # GB, within the 30 GB-month free standard-PD allowance
      type  = "pd-standard"
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.subnet.id
    access_config {
      nat_ip = google_compute_address.ip.address
    }
  }

  metadata_startup_script = templatefile("${path.module}/startup.sh.tftpl", {
    git_repo_url = var.git_repo_url
    git_branch   = var.git_branch
    domain       = var.domain
    acme_email   = var.acme_email
  })

  allow_stopping_for_update = true
  depends_on                = [google_project_service.compute]
}
