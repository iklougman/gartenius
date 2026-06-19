# Deploying Gartenius on the GCP free tier

A single **`e2-micro` Always Free** VM runs the whole stack (Postgres + API + web)
behind **Caddy** (automatic HTTPS), built from source on first boot. Terraform
creates the project, network, static IP, firewall, and the VM.

```
Internet ──80/443──▶ Caddy (auto-TLS) ──▶ web (Next.js :3000)
                                            └─ /v1 ─▶ api (:8090) ─▶ Postgres
```

## Cost

Within Always Free: the e2-micro VM (us-west1/us-central1/us-east1), its 30 GB
standard disk, and ~1 GB/mo North-America egress. **The one charge** is the
external IPv4 address (~$0.004/hr ≈ **$3/mo**) — unavoidable for public HTTPS.
Everything else is $0 under normal demo traffic.

## Prerequisites

- A **domain** you control (you'll point an A record at the VM).
- `gcloud` authenticated as a principal with **`roles/resourcemanager.projectCreator`**
  on the target org/folder and **`roles/billing.user`** on the billing account:
  ```sh
  gcloud auth application-default login
  ```
- Terraform ≥ 1.5.
- A cloneable repo URL. For a **private** repo, embed a token in `git_repo_url`
  (`https://oauth2:<TOKEN>@host/you/lawn-rider.git`) or add a deploy key in the
  startup script.

## Deploy

```sh
cd deploy/terraform
cp terraform.tfvars.example terraform.tfvars   # fill in billing/org/domain/repo
terraform init
terraform plan      # review: 1× e2-micro, us-central1, 30 GB pd-standard
terraform apply
```

Then complete the **manual DNS step** (shown in the outputs):

1. `terraform output vm_ip`
2. Create an **A record**: `your.domain → <vm_ip>`.
3. Wait ~5–10 min for the first-boot build + Let's Encrypt issuance. Watch it:
   ```sh
   $(terraform output -raw ssh_command)
   cd /opt/gartenius/deploy && sudo docker compose -f docker-compose.prod.yml logs -f
   ```
4. Open `https://your.domain/editor/60000000-0000-0000-0000-000000000001`.

## Notes

- **RAM is tight** (1 GB). A 4 GB swapfile is created so the Next.js build
  succeeds; runtime fits comfortably. If the box feels sluggish under load, bump
  `machine_type` to `e2-small` (leaves the free tier).
- **Secrets** (`JWT_SECRET`, Postgres password) are generated on the VM into
  `/opt/gartenius/deploy/.env` (chmod 600) — not stored in Terraform.
- **Schema + seed**: the schema is applied once from `migrations/0001_init.up.sql`
  at DB init; the `seed` service loads the catalog + demo gardens (idempotent).
- **Updates**: the startup script `git pull`s and re-runs compose on reboot, or
  pull + `docker compose -f docker-compose.prod.yml up -d --build` over SSH.
- **Teardown**: `terraform destroy`.

## Local smoke test (no GCP)

Verify the production images before deploying. Create a throwaway `deploy/.env`
(`POSTGRES_PASSWORD=…`, `JWT_SECRET=…`, `DOMAIN=localhost`, `ACME_EMAIL=…`) and:

```sh
cd deploy && docker compose -f docker-compose.prod.yml up --build
```

Caddy won't get a real cert for `localhost`; reach the app directly by
temporarily mapping the web port, or just confirm `api`/`web`/`db`/`seed` come up
healthy and the seed completes.
