using Loopcraft.Web.Data;
using Loopcraft.Web.Endpoints;
using Loopcraft.Web.Models;
using Loopcraft.Web.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Cap request body sizes globally (2 MB easily covers 120x120 JSON grids)
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 2 * 1024 * 1024;
});
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 5 * 1024 * 1024;
});

// Database provider: SqlServer (default in appsettings.json) or Sqlite (zero-setup dev default)
var provider = builder.Configuration.GetValue<string>("Database:Provider") ?? "SqlServer";
var isSqlite = string.Equals(provider, "Sqlite", StringComparison.OrdinalIgnoreCase);
builder.Services.AddDbContext<ApplicationDbContext>(options =>
{
    if (isSqlite)
    {
        var sqliteConn = builder.Configuration.GetConnectionString("SqliteConnection")
                         ?? "Data Source=App_Data/loopcraft-dev.db";
        var appDataDir = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
        Directory.CreateDirectory(appDataDir);
        // Resolve relative SQLite path against ContentRootPath so published binaries stay clean
        if (sqliteConn.StartsWith("Data Source=App_Data/", StringComparison.OrdinalIgnoreCase))
        {
            var fileName = sqliteConn["Data Source=App_Data/".Length..];
            sqliteConn = $"Data Source={Path.Combine(appDataDir, fileName)}";
        }
        options.UseSqlite(sqliteConn);
    }
    else
    {
        var sqlConn = builder.Configuration.GetConnectionString("DefaultConnection")
                      ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection is required for SqlServer.");
        options.UseSqlServer(sqlConn, sql => sql.EnableRetryOnFailure(maxRetryCount: 3));
    }
});

// ASP.NET Core Identity
builder.Services.AddIdentity<ApplicationUser, IdentityRole>(options =>
{
    options.User.RequireUniqueEmail = true;
    options.SignIn.RequireConfirmedAccount = false; // Enable with email sender before production
    options.Password.RequiredLength = 8;
    options.Password.RequireDigit = true;
    options.Password.RequireLowercase = true;
    options.Password.RequireUppercase = true;
    options.Password.RequireNonAlphanumeric = false;
})
.AddEntityFrameworkStores<ApplicationDbContext>()
.AddDefaultTokenProviders();

var allowCrossSiteCookie = builder.Configuration.GetValue<bool>("Security:AllowCrossSiteAuthCookie");
var allowIframePreview = builder.Configuration.GetValue<bool>("Security:AllowIframePreview");

builder.Services.ConfigureApplicationCookie(options =>
{
    options.LoginPath = "/Account/Login";
    options.LogoutPath = "/Account/Logout";
    options.AccessDeniedPath = "/Account/Login";
    options.Cookie.Name = "Loopcraft.Auth";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.SlidingExpiration = true;
    options.ExpireTimeSpan = TimeSpan.FromDays(14);

    // Return 401/403 JSON for /api/* calls instead of redirecting fetch() to HTML Login page
    options.Events.OnRedirectToLogin = ctx =>
    {
        if (ctx.Request.Path.StartsWithSegments("/api"))
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            ctx.Response.ContentType = "application/json";
            return ctx.Response.WriteAsync("{\"error\":\"Authentication required.\"}");
        }
        ctx.Response.Redirect(ctx.RedirectUri);
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = ctx =>
    {
        if (ctx.Request.Path.StartsWithSegments("/api"))
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.ContentType = "application/json";
            return ctx.Response.WriteAsync("{\"error\":\"Forbidden.\"}");
        }
        ctx.Response.Redirect(ctx.RedirectUri);
        return Task.CompletedTask;
    };
});

builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";
    options.Cookie.Name = "Loopcraft.Csrf";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.SuppressXFrameOptionsHeader = allowIframePreview;
});

if (allowCrossSiteCookie)
{
    // Opt-in for HTTPS embedded preview iframes: upgrades to SameSite=None; Secure only on HTTPS requests
    // (after ForwardedHeaders translates X-Forwarded-Proto), while keeping plain http://localhost working.
    builder.Services.Configure<CookiePolicyOptions>(options =>
    {
        options.OnAppendCookie = ctx =>
        {
            if (ctx.Context.Request.IsHttps)
            {
                ctx.CookieOptions.SameSite = SameSiteMode.None;
                ctx.CookieOptions.Secure = true;
            }
        };
        options.OnDeleteCookie = ctx =>
        {
            if (ctx.Context.Request.IsHttps)
            {
                ctx.CookieOptions.SameSite = SameSiteMode.None;
                ctx.CookieOptions.Secure = true;
            }
        };
    });
}

builder.Services.AddAuthorization();
builder.Services.AddRazorPages(options =>
{
    options.Conventions.AuthorizeFolder("/Designer");
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 2; // Supports Azure Front Door / proxy + App Service TLS termination
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

// Application services
builder.Services.AddScoped<IPatternService, PatternService>();

var app = builder.Build();

app.UseForwardedHeaders();
if (allowCrossSiteCookie)
{
    app.UseCookiePolicy();
}

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error");
    app.UseHsts();
}

// Only redirect HTTP->HTTPS when not behind an HTTP-terminating dev proxy
if (!app.Environment.IsDevelopment() && !allowIframePreview)
{
    app.UseHttpsRedirection();
}

app.UseStaticFiles();
app.UseRouting();
app.UseAuthentication();
app.UseAuthorization();
app.UseAntiforgery();

app.MapRazorPages();
app.MapPatternEndpoints();
app.MapMarketplaceEndpoints();
app.MapGet("/health", () => Results.Ok(new { status = "ok", provider })).AllowAnonymous();

// Initialize schema & optional demo seed data
if (app.Configuration.GetValue<bool>("Database:AutoCreateSchema"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    // Migrations in Migrations/ target SQL Server; keep local SQLite dev using EnsureCreatedAsync.
    if (!isSqlite && db.Database.GetMigrations().Any())
    {
        await db.Database.MigrateAsync();
    }
    else
    {
        await db.Database.EnsureCreatedAsync();
    }

    if (app.Configuration.GetValue<bool>("Database:SeedDemoData"))
    {
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        await DbSeeder.SeedAsync(db, userManager, app.Logger);
    }
}

app.Run();
