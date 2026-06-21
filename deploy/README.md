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

## Deploy from GitLab CI/CD

`.gitlab-ci.yml` runs `terraform validate → plan → apply` against this same
config, storing state in **GitLab's managed Terraform state** (so concurrent
local + CI applies don't clobber each other — local keeps using local state;
CI injects a `backend.tf` to switch to the HTTP backend).

1. In the project, set **Settings → CI/CD → Variables**:
   - `GOOGLE_CREDENTIALS` — the GCP service-account JSON key (File or masked
     var). The SA needs `roles/resourcemanager.projectCreator` on the org/folder
     and `roles/billing.user` on the billing account.
   - `TF_VAR_billing_account_id`, `TF_VAR_org_id` (or `TF_VAR_folder_id`),
     `TF_VAR_domain`, `TF_VAR_acme_email`, `TF_VAR_git_repo_url`.
   - Optional overrides: `TF_VAR_git_branch`, `TF_VAR_project_id`,
     `TF_VAR_region`, `TF_VAR_zone`, `TF_VAR_machine_type`,
     `TF_VAR_ssh_source_cidr`.
2. Push: every pipeline runs `validate` + `plan` (the plan is posted to the MR /
   job as an artifact).
3. On the **default branch**, click **▶ apply** (it's a manual job) to apply.

Then complete the same **manual DNS step** as above using the job's outputs.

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
