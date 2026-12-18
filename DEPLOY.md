# Push to GitHub & Deploy to Azure (Production SQL Server)

This guide takes you from the downloaded **`loopcraft-github-ready.zip`** (or `loopcraft-repo/` folder) to a live **Azure App Service (.NET 10 LTS, Linux) + Azure SQL Database** deployment backed by **GitHub Actions OIDC** (no long-lived publish-profile secrets).

> **Note:** Production defaults are enforced throughout: `Database:Provider = SqlServer`, `AutoCreateSchema = false`, `SeedDemoData = false`, `EnableDemoCheckout = false`, `HTTPS Only`, and `TLS 1.2+`.

---

## Step 1 — Create a GitHub Repository & Push

1. Download and unzip `loopcraft-github-ready.zip` on your computer, then open a terminal inside the extracted `loopcraft-repo` folder.
2. Create a new **empty** repository on GitHub (e.g. `https://github.com/new`, name it `loopcraft`, do **not** initialize with a README or `.gitignore`).
3. Push the pre-initialized `main` branch:

```bash
cd loopcraft-repo
git remote add origin https://github.com/<YOUR_USERNAME>/loopcraft.git
git push -u origin main
```

*(If you unzipped without `.git` or prefer starting fresh: `git init -b main && git add . && git commit -m "Initial commit: Loopcraft ASP.NET Core 10 + prototype"` first. If you use GitHub CLI, you can run `gh repo create loopcraft --private --source=. --remote=origin --push` instead.)*

> On this first push, **`CI — Build & Validate`** runs and passes automatically. **`Deploy Loopcraft to Azure App Service`** runs its `build` job and cleanly skips `deploy` until you add the Azure variables in Step 3.

---

## Step 2 — Provision Azure App Service (.NET 10) + Azure SQL

### Option A — Automated Script (Recommended)

Requires the [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli). Pick globally unique lowercase names for `APP_NAME` and `SQL_SERVER` (or run inside **Azure Cloud Shell** in the Azure Portal):

```bash
az login

chmod +x infra/provision-azure.sh
GITHUB_REPO="<YOUR_USERNAME>/loopcraft" \
APP_NAME="loopcraft-web-<unique>" \
SQL_SERVER="loopcraft-sql-<unique>" \
LOCATION="westeurope" \
./infra/provision-azure.sh
```

What this creates (Production mode):
- Resource group `rg-loopcraft-prod`
- Linux App Service plan (`B1` by default; override with `PLAN_SKU=P0v3` for larger production workloads, or `PLAN_SKU=F1` for a free test tier)
- Web App running **`DOTNETCORE:10.0`** with HTTPS-only, FTPS disabled, TLS 1.2 minimum, health check path `/health`, and production app settings
- Azure SQL Server (TLS 1.2, `AllowAzureServices` firewall rule) + `LoopcraftDb` database (`Basic` by default; override with `SQL_EDITION` / `SQL_OBJECTIVE`, or use the Azure SQL Database free offer in the Portal)
- Entra ID App Registration + OIDC federated credential scoped to `repo:<YOUR_USERNAME>/loopcraft:environment:production`
- Least-privilege RBAC: `Website Contributor` on the Web App and `SQL Security Manager` on the SQL Server (so `azure/sql-action` can add and remove its temporary firewall rule when applying migrations)

The script prompts silently for your Azure SQL admin password (avoid `;`, `"`, or `'`) and prints the exact 4 values to paste into GitHub.

### Option B — Manual Setup in Azure Portal

1. **Azure SQL Database:** Create server + database named `LoopcraftDb`. Under **Networking**, check **Allow Azure services and resources to access this server**. Copy the ADO.NET SQL authentication connection string.
2. **App Service:** Create a **Web App** → Publish **Code** → Runtime **.NET 10 (LTS)** → OS **Linux** → Plan **Basic B1** (or higher). Enable **HTTPS Only** under **Settings → Configuration → General settings**, and set **Health check** path to `/health`.
3. **Environment variables** (**Settings → Environment variables**):
   - **App settings:**
     - `ASPNETCORE_ENVIRONMENT` = `Production`
     - `Database__Provider` = `SqlServer`
     - `Database__AutoCreateSchema` = `false`
     - `Database__SeedDemoData` = `false`
     - `Marketplace__EnableDemoCheckout` = `false`
     - `Marketplace__PlatformFeeRate` = `0.12`
     - `Security__AllowIframePreview` = `false`
     - `Security__AllowCrossSiteAuthCookie` = `false`
     - `AllowedHosts` = `<your-app-name>.azurewebsites.net`
   - **Connection strings** (type **SQLAzure**):
     - Name: `DefaultConnection`
     - Value: your ADO.NET Azure SQL connection string (with your password).
4. **OIDC identity:** Create an Entra ID App Registration with a federated credential for GitHub Actions entity **Environment** = `production`, and assign it `Website Contributor` on the Web App and `SQL Security Manager` on the SQL Server.

---

## Step 3 — Configure GitHub Environment, Variables & Secret

1. In your GitHub repo, go to **Settings → Environments** → **New environment** → name it **`production`** (must match the workflow's `environment: production` and the OIDC federated credential).
   - *(Optional)* Enable **Required reviewers** on `production` to approve releases manually before migrations & deployment run.
2. Go to **Settings → Secrets and variables → Actions → Variables** (**Repository variables** — not environment variables, so the job `if:` condition can read them) and add:
   - `AZURE_WEBAPP_NAME` — e.g. `loopcraft-web-<unique>`
   - `AZURE_CLIENT_ID` — Entra ID App Registration Client ID
   - `AZURE_TENANT_ID` — Entra ID Tenant ID
   - `AZURE_SUBSCRIPTION_ID` — Azure Subscription ID
3. Go to **Secrets and variables → Actions → Secrets** (Repository or `production` environment secret) and add:
   - `AZURE_SQL_CONNECTION_STRING` — ADO.NET connection string to `LoopcraftDb`:
     ```text
     Server=tcp:<SQL_SERVER>.database.windows.net,1433;Initial Catalog=LoopcraftDb;Persist Security Info=False;User ID=<SQL_ADMIN_USER>;Password=<YOUR_PASSWORD>;MultipleActiveResultSets=True;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;
     ```
   - *(Prefer applying SQL manually instead?)* Omit `AZURE_SQL_CONNECTION_STRING` and run the reviewed idempotent script `Loopcraft/Loopcraft.Web/Migrations/schema-sqlserver.sql` yourself via Azure Portal Query Editor, SSMS, or `sqlcmd`.

---

## Step 4 — Deploy & Verify

1. Open your repo's **Actions** tab → **Deploy Loopcraft to Azure App Service** → **Run workflow** (from then on, every push to `main` touching `Loopcraft/**` deploys automatically).
2. The workflow will:
   - Build in `Release` and generate an idempotent `schema-sqlserver.sql` artifact.
   - Authenticate to Azure via OIDC.
   - Apply pending EF Core migrations to Azure SQL (if `AZURE_SQL_CONNECTION_STRING` is set).
   - Deploy the published `.NET 10` app to Azure App Service.
   - Poll `https://<AZURE_WEBAPP_NAME>.azurewebsites.net/health` until it returns `HTTP 200`.
3. Open your live site:
   - `https://<AZURE_WEBAPP_NAME>.azurewebsites.net/health` → `{"status":"ok","provider":"SqlServer"}`
   - `https://<AZURE_WEBAPP_NAME>.azurewebsites.net/` → landing page
   - `https://<AZURE_WEBAPP_NAME>.azurewebsites.net/Account/Register` → create your first creator account and test saving a pattern in `/Designer` (demo sign-in and demo checkout are intentionally disabled in Production).

---

## Step 5 — Optional: Host the Static Prototype on GitHub Pages

If you also want a public, database-free link to `loopcraft-prototype/` (for quick client demos using browser `localStorage`):

1. Go to **Settings → Pages** → under **Build and deployment**, set **Source** to **GitHub Actions**.
2. Go to **Actions → Deploy Static Prototype to GitHub Pages → Run workflow**.
3. Your static prototype will publish at `https://<YOUR_USERNAME>.github.io/loopcraft/`.

---

## Managing Future EF Core Schema Changes

`Loopcraft.Web/Data/DesignTimeDbContextFactory.cs` forces `dotnet ef` to always target SQL Server, even while local `dotnet run` uses SQLite:

```bash
cd Loopcraft/Loopcraft.Web
dotnet ef migrations add YourMigrationName
dotnet ef migrations script --idempotent --output Migrations/schema-sqlserver.sql
```

Commit the new migration files and `schema-sqlserver.sql`, then push to `main`. CI verifies there are no pending model changes on every pull request.

---

## Before Taking Real Payments (Production Checklist)

- [ ] **Custom domain:** Bind your domain & free Azure App Service Managed Certificate, then update `AllowedHosts` to `<app>.azurewebsites.net;yourdomain.com;www.yourdomain.com`.
- [ ] **Email verification & password reset:** Enable `options.SignIn.RequireConfirmedAccount = true` in `Program.cs` and wire an `IEmailSender` (Azure Communication Services, Postmark, Resend, or SendGrid).
- [ ] **Preserve buyer history:** Replace cascade delete on `MarketplaceListing → PatternOrders` with a soft-delete flag (`IsDeleted`) and `DeleteBehavior.Restrict` before accepting real payments so past buyers never lose downloads.
- [ ] **Payments & webhooks:** Replace `/api/marketplace/{patternId}/demo-purchase` with Stripe Connect or Paystack checkout + signature-verified webhook handlers, and generate paid PDFs server-side.
- [ ] **Scale-out Data Protection keys:** On a single Linux App Service instance, ASP.NET Core persists Data Protection keys under `/home` automatically. Before scaling to multiple instances, persist keys in Azure Key Vault + Blob Storage (or `Microsoft.AspNetCore.DataProtection.EntityFrameworkCore`).
- [ ] **Backups & cost:** Review Azure SQL point-in-time restore retention (7 days by default) and set an Azure Budget alert.
