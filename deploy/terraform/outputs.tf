output "project_id" {
  value       = google_project.this.project_id
  description = "The created GCP project ID."
}

output "vm_ip" {
  value       = google_compute_address.ip.address
  description = "Static external IP. Create an A record for your domain pointing here."
}

output "app_url" {
  value       = "https://${var.domain}"
  description = "App URL once DNS resolves and Caddy has issued the TLS cert."
}

output "ssh_command" {
  value       = "gcloud compute ssh gartenius --zone ${var.zone} --project ${google_project.this.project_id}"
  description = "SSH in (watch build/logs: cd /opt/gartenius/deploy && sudo docker compose -f docker-compose.prod.yml logs -f)."
}

output "next_step" {
  value       = "Point ${var.domain} (A record) at ${google_compute_address.ip.address}, then wait ~5-10 min for the first build + TLS issuance."
  description = "Required manual DNS step."
}
