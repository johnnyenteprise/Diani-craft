# Loopcraft — ASP.NET Core 10 Razor Pages + EF Core

Full-stack **ASP.NET Core Razor Pages + Entity Framework Core + ASP.NET Core Identity** application wired directly to the interactive Loopcraft crochet pattern designer prototype.

## Quick Start (Zero-Setup SQLite in Development)

Requires the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) (LTS).

```bash
cd Loopcraft.Web
dotnet run
```

Open **http://localhost:5080** (or **https://localhost:7080**).

In `Development`, `appsettings.Development.json` uses SQLite (`App_Data/loopcraft-dev.db`), auto-creates the schema, and seeds:
- **Demo account:** `demo@loopcraft.studio` / `CrochetDemo2026!` (4 starter patterns, 1 listed) — also available via the **1-Click Demo Sign In** button on `/Account/Login`
- **5 community marketplace listings** priced in USD
- **A live shared pattern page:** `/p/heart22demo`

## Switching to SQL Server

`appsettings.json` already defaults to `SqlServer`. To run against SQL Server / LocalDB in development:

1. Update `ConnectionStrings:DefaultConnection` in `appsettings.json` (or via User Secrets: `dotnet user-secrets set "ConnectionStrings:DefaultConnection" "..."`).
2. Change `Database:Provider` in `appsettings.Development.json` from `"Sqlite"` to `"SqlServer"`.
3. Apply the included initial EF Core SQL Server migration (or review `Loopcraft.Web/Migrations/schema-sqlserver.sql`):

```bash
cd Loopcraft.Web
dotnet tool install --global dotnet-ef   # if not installed
dotnet ef database update
```

> `PatternOrder.Buyer` uses `DeleteBehavior.NoAction` to avoid SQL Server's *multiple cascade paths* constraint (`AspNetUsers → Patterns → MarketplaceListings → PatternOrders` vs. `AspNetUsers → PatternOrders`).

## Project Structure

```text
Loopcraft/
├── Loopcraft.sln
└── Loopcraft.Web/
    ├── Program.cs                        # DI, Identity, Antiforgery, EF Core, Kestrel limits, endpoints
    ├── appsettings.json                  # Production-safe defaults (SqlServer, demo checkout off)
    ├── appsettings.Development.json      # Local dev defaults (Sqlite, auto-seed, demo checkout on)
    ├── Data/
    │   ├── ApplicationDbContext.cs       # IdentityDbContext<ApplicationUser> + Fluent API config
    │   └── DbSeeder.cs                   # Seeds demo account, starter patterns & sample listings
    ├── Models/
    │   ├── ApplicationUser.cs            # Extends IdentityUser (DisplayName, Handle)
    │   ├── Pattern.cs                    # Metadata + compact PatternDataJson + ShareToken + ConcurrencyStamp
    │   ├── MarketplaceListing.cs         # Optional 1:1 listing (PriceUsd, Category, SkillLevel, PreviewRows)
    │   ├── PatternOrder.cs               # Purchase record (ready for Stripe Connect / Paystack webhooks)
    │   ├── PatternDocumentJson.cs        # Stored palette-indexed grid schema
    │   └── Dtos/                         # Exact camelCase DTOs matching wwwroot/js/instructions.js
    ├── Services/
    │   ├── IPatternService.cs / PatternService.cs   # Validation, anti-IDOR ownership, CRUD, marketplace
    │   ├── ChartPreviewSvgGenerator.cs              # Server-rendered compact SVG thumbnails (+ watermark)
    │   └── InstructionFormatter.cs                  # Server-side RLE teaser rows & yarn usage
    ├── Endpoints/
    │   ├── ValidateAntiforgeryFilter.cs  # Validates X-CSRF-TOKEN header on JSON mutations
    │   ├── PatternEndpoints.cs           # /api/patterns
    │   └── MarketplaceEndpoints.cs       # /api/marketplace
    ├── Pages/
    │   ├── Index.cshtml                  # Landing page (live hero & featured listings from EF Core)
    │   ├── Account/{Login,Register,Logout}.cshtml
    │   ├── Designer/Index.cshtml         # [Authorize] full-viewport studio editor
    │   └── Patterns/Share.cshtml         # /p/{token} live read-only shared pattern viewer
    └── wwwroot/
        ├── css/{site,studio}.css
        └── js/                           # Reused prototype modules + real api.js & share-viewer.js
```

## API Endpoints

All mutating endpoints (`POST`, `PUT`, `DELETE`) require an authenticated Identity cookie **and** the `X-CSRF-TOKEN` header populated from `<meta name="csrf-token">`. Unauthenticated `/api/*` requests return `401` JSON instead of redirecting to `/Account/Login`.

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/patterns` | Required | List signed-in user's saved patterns |
| `GET` | `/api/patterns/{id}` | Required | Fetch one owned pattern (`404` if not owned) |
| `POST` | `/api/patterns` | Required + CSRF | Validate & create a new pattern (mints `Guid` + `ShareToken`) |
| `PUT` | `/api/patterns/{id}` | Required + CSRF | Validate & update owned pattern + listing upsert (`409` on stale `concurrencyStamp`) |
| `POST` | `/api/patterns/{id}/duplicate` | Required + CSRF | Clone an owned, free-public, or purchased pattern |
| `DELETE` | `/api/patterns/{id}` | Required + CSRF | Delete an owned pattern |
| `GET` | `/api/marketplace?category=&search=` | Public | List active marketplace items (omits paid grids unless owned/purchased) |
| `GET` | `/api/marketplace/{patternId}` | Public | Fetch single listing detail (server-gated grids) |
| `POST` | `/api/marketplace/{patternId}/demo-purchase` | Required + CSRF | Dev-only simulated checkout (`PatternOrder` insert; returns `501` when disabled) |
| `GET` | `/health` | Public | Simple health probe |

## Production Checklist Before Launch

- [ ] Point `Database:Provider` to `SqlServer`, use real migrations (`AutoCreateSchema: false` in production), and store connection strings in environment variables / Key Vault.
- [ ] Keep `Database:SeedDemoData: false` and `Marketplace:EnableDemoCheckout: false` in production.
- [ ] Enable `SignIn.RequireConfirmedAccount = true` and register an `IEmailSender` for password resets and receipts.
- [ ] Switch `PatternOrder` deletion from cascade to soft-delete (`IsDeleted` flag + `DeleteBehavior.Restrict`) before accepting real payments so past buyers keep download access.
- [ ] Replace `demo-purchase` with Stripe Connect / Paystack checkout sessions + verified webhook handlers, and generate paid PDFs server-side (e.g., QuestPDF or Playwright).
- [ ] Move generated preview PNGs/SVGs to object storage (Azure Blob / S3 / R2) and add rate limiting (`AddRateLimiter`) on auth and `POST /api/patterns`.
