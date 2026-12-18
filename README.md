# Loopcraft — Crochet Pattern Designer & Marketplace

Interactive crochet chart designer (colorwork + CYC stitch symbols, bottom-to-top RS/WS written instructions, image-to-chart quantization, printable PDF export) and creator marketplace (USD).

## Repository Contents

| Path | Description |
| --- | --- |
| [`Loopcraft/`](Loopcraft/) | **Production ASP.NET Core 10 (LTS)** Razor Pages + EF Core + ASP.NET Core Identity web app, pre-configured for **SQL Server / Azure SQL** (with SQLite for zero-setup local dev) and including initial EF Core migrations (`Migrations/schema-sqlserver.sql`). |
| [`loopcraft-prototype/`](loopcraft-prototype/) | **Static frontend prototype** (modular HTML/CSS/JS using browser `localStorage`) — useful for fast offline demos or GitHub Pages. |
| [`loopcraft-standalone.html`](loopcraft-standalone.html) | Single-file self-contained offline bundle of the frontend prototype. |
| [`infra/provision-azure.sh`](infra/provision-azure.sh) | Azure CLI script to provision Linux App Service (.NET 10), Azure SQL Database, production app settings, and GitHub Actions OIDC federated credentials. |
| [`.github/workflows/`](.github/workflows/) | CI build & JS validation (`ci.yml`), Azure App Service + SQL migration deployment (`deploy-azure.yml`), and optional GitHub Pages deployment for the prototype (`deploy-prototype-pages.yml`). |

## Run Locally (Zero-Setup SQLite)

Requires [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0).

```bash
cd Loopcraft/Loopcraft.Web
dotnet run
```

Open **http://localhost:5080** — Development mode auto-creates a local SQLite database and seeds the demo account (`demo@loopcraft.studio` / `CrochetDemo2026!`) plus sample marketplace listings. See [`Loopcraft/README.md`](Loopcraft/README.md) for full architecture and API details.

## Deploy to Azure (Production SQL Server)

Follow **[`DEPLOY.md`](DEPLOY.md)** for the step-by-step guide to pushing to GitHub, provisioning Azure App Service (.NET 10) + Azure SQL, and enabling automated deployments via GitHub Actions.
