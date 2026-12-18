using System.Security.Claims;
using System.Text.Json;
using Loopcraft.Web.Data;
using Loopcraft.Web.Models;
using Loopcraft.Web.Models.Dtos;
using Loopcraft.Web.Services;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.EntityFrameworkCore;

namespace Loopcraft.Web.Pages;

public sealed class IndexModel(ApplicationDbContext db, IPatternService patternService) : PageModel
{
    public string? HeroPreviewSvg { get; private set; }
    public string HeroTitle { get; private set; } = "Terracotta Folk Heart";
    public string HeroShareToken { get; private set; } = "heart22demo";
    public int TotalListedCount { get; private set; }
    public List<MarketplaceItemDto> FeaturedListings { get; private set; } = new();

    public async Task OnGetAsync(CancellationToken ct)
    {
        var hero = await db.Patterns.AsNoTracking()
            .FirstOrDefaultAsync(p => p.ShareToken == "heart22demo", ct)
            ?? await db.Patterns.AsNoTracking()
                .Where(p => p.Visibility != "private")
                .OrderByDescending(p => p.UpdatedAtUtc)
                .FirstOrDefaultAsync(ct);

        if (hero is not null)
        {
            var doc = JsonSerializer.Deserialize<PatternDocumentJson>(hero.PatternDataJson, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            if (doc is not null)
            {
                HeroPreviewSvg = ChartPreviewSvgGenerator.BuildDataUrl(hero.Width, hero.Height, hero.GaugeRatio, doc, watermark: false);
                HeroTitle = hero.Title;
                HeroShareToken = hero.ShareToken;
            }
        }

        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var all = await patternService.ListMarketplaceAsync(userId, null, null, ct);
        TotalListedCount = all.Count;
        FeaturedListings = all.Take(3).ToList();
    }
}
