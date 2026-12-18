using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Loopcraft.Web.Data;
using Loopcraft.Web.Models;
using Loopcraft.Web.Models.Dtos;
using Microsoft.EntityFrameworkCore;

namespace Loopcraft.Web.Services;

public sealed partial class PatternService(
    ApplicationDbContext db,
    IConfiguration configuration) : IPatternService
{
    public const int MinDimension = 4;
    public const int MaxDimension = 120;
    public const int MaxPaletteColors = 32;

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    private static readonly HashSet<string> AllowedCraftTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "tapestry", "standard", "filet", "mosaic", "c2c"
    };

    private static readonly HashSet<string> AllowedDirections = new(StringComparer.OrdinalIgnoreCase)
    {
        "flat", "round"
    };

    private static readonly HashSet<string> AllowedVisibilities = new(StringComparer.OrdinalIgnoreCase)
    {
        "private", "unlisted", "public"
    };

    private static readonly HashSet<string> AllowedSkills = new(StringComparer.OrdinalIgnoreCase)
    {
        "Beginner", "Intermediate", "Advanced"
    };

    [GeneratedRegex("^#[0-9A-Fa-f]{6}$")]
    private static partial Regex HexRegex();

    public static string GenerateShareToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(9); // 12 base64url chars (~72 bits entropy)
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    public async Task<List<PatternDocumentDto>> ListUserPatternsAsync(string userId, CancellationToken ct = default)
    {
        var items = await db.Patterns
            .AsNoTracking()
            .Include(p => p.Listing)
            .Include(p => p.User)
            .Where(p => p.UserId == userId)
            .OrderByDescending(p => p.UpdatedAtUtc)
            .ToListAsync(ct);

        return items.Select(MapToDto).ToList();
    }

    public async Task<PatternDocumentDto?> GetUserPatternAsync(string userId, Guid patternId, CancellationToken ct = default)
    {
        var entity = await db.Patterns
            .AsNoTracking()
            .Include(p => p.Listing)
            .Include(p => p.User)
            .FirstOrDefaultAsync(p => p.Id == patternId && p.UserId == userId, ct);

        return entity is null ? null : MapToDto(entity);
    }

    public async Task<PatternDocumentDto> CreatePatternAsync(string userId, SavePatternRequest request, CancellationToken ct = default)
    {
        var validated = ValidateAndBuild(request);
        var now = DateTime.UtcNow;

        var entity = new Pattern
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            SchemaVersion = 1,
            Title = validated.Title,
            Description = validated.Description,
            CraftType = validated.CraftType,
            WorkingDirection = validated.WorkingDirection,
            Width = validated.Width,
            Height = validated.Height,
            GaugeRatio = validated.GaugeRatio,
            PatternDataJson = JsonSerializer.Serialize(validated.Doc, JsonOpts),
            Visibility = validated.Visibility,
            ShareToken = GenerateShareToken(),
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            ConcurrencyStamp = Guid.NewGuid().ToString("N"),
        };

        if (request.Marketplace is { } mp)
        {
            ApplyMarketplaceListing(entity, mp, now);
        }

        db.Patterns.Add(entity);
        await db.SaveChangesAsync(ct);

        entity.User = (await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct))!;
        return MapToDto(entity);
    }

    public async Task<PatternDocumentDto?> UpdatePatternAsync(string userId, Guid patternId, SavePatternRequest request, CancellationToken ct = default)
    {
        var entity = await db.Patterns
            .Include(p => p.Listing)
            .Include(p => p.User)
            .FirstOrDefaultAsync(p => p.Id == patternId && p.UserId == userId, ct);

        if (entity is null)
            return null;

        if (!string.IsNullOrWhiteSpace(request.ConcurrencyStamp) &&
            !string.Equals(entity.ConcurrencyStamp, request.ConcurrencyStamp, StringComparison.Ordinal))
        {
            throw new PatternConflictException("This pattern was updated in another tab or session. Reload before saving to avoid overwriting changes.");
        }

        var validated = ValidateAndBuild(request);
        var now = DateTime.UtcNow;

        entity.Title = validated.Title;
        entity.Description = validated.Description;
        entity.CraftType = validated.CraftType;
        entity.WorkingDirection = validated.WorkingDirection;
        entity.Width = validated.Width;
        entity.Height = validated.Height;
        entity.GaugeRatio = validated.GaugeRatio;
        entity.PatternDataJson = JsonSerializer.Serialize(validated.Doc, JsonOpts);
        entity.Visibility = validated.Visibility;
        entity.UpdatedAtUtc = now;
        entity.ConcurrencyStamp = Guid.NewGuid().ToString("N");

        if (request.Marketplace is { } mp)
        {
            ApplyMarketplaceListing(entity, mp, now);
        }
        else if (entity.Listing is not null && entity.Listing.IsListed)
        {
            entity.Listing.IsListed = false;
            entity.Listing.UpdatedAtUtc = now;
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new PatternConflictException("Concurrent update detected. Please reload and try again.");
        }

        return MapToDto(entity);
    }

    public async Task<bool> DeletePatternAsync(string userId, Guid patternId, CancellationToken ct = default)
    {
        var entity = await db.Patterns
            .FirstOrDefaultAsync(p => p.Id == patternId && p.UserId == userId, ct);

        if (entity is null)
            return false;

        db.Patterns.Remove(entity);
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<PatternDocumentDto?> DuplicatePatternAsync(string userId, Guid patternId, CancellationToken ct = default)
    {
        var source = await db.Patterns
            .AsNoTracking()
            .Include(p => p.Listing)
            .FirstOrDefaultAsync(p => p.Id == patternId, ct);

        if (source is null)
            return null;

        // Authorize: must own, OR pattern is free & listed/public, OR caller has purchased it
        var isOwner = source.UserId == userId;
        var isFreePublic = (source.Visibility is "public" or "unlisted") &&
                           (source.Listing is not { IsListed: true, PriceUsd: > 0 });
        var hasPurchased = false;
        if (!isOwner && !isFreePublic && source.Listing is not null)
        {
            hasPurchased = await db.PatternOrders.AnyAsync(
                o => o.ListingId == source.Listing.Id &&
                     o.BuyerUserId == userId &&
                     (o.Status == "paid" || o.Status == "demo_paid"), ct);
        }

        if (!isOwner && !isFreePublic && !hasPurchased)
            return null;

        var now = DateTime.UtcNow;
        var copyTitle = source.Title.EndsWith("(Copy)", StringComparison.OrdinalIgnoreCase)
            ? source.Title
            : $"{source.Title} (Copy)";
        if (copyTitle.Length > 120) copyTitle = copyTitle[..120];

        var copy = new Pattern
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            SchemaVersion = source.SchemaVersion,
            Title = copyTitle,
            Description = source.Description,
            CraftType = source.CraftType,
            WorkingDirection = source.WorkingDirection,
            Width = source.Width,
            Height = source.Height,
            GaugeRatio = source.GaugeRatio,
            PatternDataJson = source.PatternDataJson,
            Visibility = "private",
            ShareToken = GenerateShareToken(),
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            ConcurrencyStamp = Guid.NewGuid().ToString("N"),
        };

        db.Patterns.Add(copy);
        await db.SaveChangesAsync(ct);

        copy.User = (await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct))!;
        return MapToDto(copy);
    }

    public async Task<SharedPatternLookupResult?> GetSharedPatternAsync(string token, string? currentUserId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 48)
            return null;

        var entity = await db.Patterns
            .AsNoTracking()
            .Include(p => p.User)
            .Include(p => p.Listing)
            .FirstOrDefaultAsync(p => p.ShareToken == token, ct);

        if (entity is null)
            return null;

        var isOwner = currentUserId is not null && entity.UserId == currentUserId;
        if (!isOwner && entity.Visibility == "private")
            return null;

        // Protect paid marketplace patterns shared via public URLs (still accessible to owner & buyers)
        if (!isOwner && entity.Listing is { IsListed: true, PriceUsd: > 0 } listing && entity.Visibility == "public")
        {
            var purchased = currentUserId is not null && await db.PatternOrders.AnyAsync(
                o => o.ListingId == listing.Id && o.BuyerUserId == currentUserId &&
                     (o.Status == "paid" || o.Status == "demo_paid"), ct);
            if (!purchased)
            {
                return new SharedPatternLookupResult(true, null, MapToMarketplaceItem(entity, listing, false, false));
            }
        }

        var doc = DeserializeDoc(entity);
        var dto = new PublicSharePatternDto(
            entity.Title,
            entity.Description,
            GetDisplayName(entity.User),
            GetHandle(entity.User),
            entity.CraftType,
            entity.WorkingDirection,
            entity.Width,
            entity.Height,
            entity.GaugeRatio,
            doc.Palette.Select(ToPaletteDto).ToList(),
            InstructionFormatter.StitchCodes.ToList(),
            doc.ColorGrid,
            doc.StitchGrid,
            entity.ShareToken,
            entity.UpdatedAtUtc
        );
        return new SharedPatternLookupResult(false, dto, null);
    }

    public async Task<List<MarketplaceItemDto>> ListMarketplaceAsync(string? currentUserId, string? category, string? search, CancellationToken ct = default)
    {
        var query = db.MarketplaceListings
            .AsNoTracking()
            .Include(l => l.Pattern)
            .ThenInclude(p => p.User)
            .Where(l => l.IsListed);

        if (!string.IsNullOrWhiteSpace(category) && !string.Equals(category, "All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(l => l.Category == category);
        }

        var listings = await query
            .OrderByDescending(l => l.PublishedAtUtc ?? l.UpdatedAtUtc)
            .ToListAsync(ct);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            listings = listings.Where(l =>
                l.Pattern.Title.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                l.Description.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                GetDisplayName(l.Pattern.User).Contains(term, StringComparison.OrdinalIgnoreCase)
            ).ToList();
        }

        HashSet<Guid> purchasedIds = [];
        if (currentUserId is not null)
        {
            var ids = await db.PatternOrders
                .AsNoTracking()
                .Where(o => o.BuyerUserId == currentUserId && (o.Status == "paid" || o.Status == "demo_paid"))
                .Select(o => o.ListingId)
                .ToListAsync(ct);
            purchasedIds = ids.ToHashSet();
        }

        // Put the user's own listings first for clear demo visibility
        return listings
            .Select(l =>
            {
                var isMine = currentUserId is not null && l.Pattern.UserId == currentUserId;
                var isPurchased = purchasedIds.Contains(l.Id);
                return MapToMarketplaceItem(l.Pattern, l, isMine, isPurchased);
            })
            .OrderByDescending(x => x.IsMine)
            .ThenByDescending(x => x.UpdatedAt)
            .ToList();
    }

    public async Task<MarketplaceItemDto?> GetMarketplaceItemAsync(string? currentUserId, Guid patternId, CancellationToken ct = default)
    {
        var listing = await db.MarketplaceListings
            .AsNoTracking()
            .Include(l => l.Pattern)
            .ThenInclude(p => p.User)
            .FirstOrDefaultAsync(l => l.PatternId == patternId && l.IsListed, ct);

        if (listing is null)
            return null;

        var isMine = currentUserId is not null && listing.Pattern.UserId == currentUserId;
        var isPurchased = currentUserId is not null && await db.PatternOrders.AnyAsync(
            o => o.ListingId == listing.Id && o.BuyerUserId == currentUserId &&
                 (o.Status == "paid" || o.Status == "demo_paid"), ct);

        return MapToMarketplaceItem(listing.Pattern, listing, isMine, isPurchased);
    }

    public async Task<DemoPurchaseResponse?> DemoPurchaseAsync(string buyerUserId, Guid patternId, CancellationToken ct = default)
    {
        var listing = await db.MarketplaceListings
            .Include(l => l.Pattern)
            .ThenInclude(p => p.User)
            .FirstOrDefaultAsync(l => l.PatternId == patternId && l.IsListed, ct);

        if (listing is null)
            return null;

        if (listing.Pattern.UserId == buyerUserId)
            throw new PatternValidationException("You already own this pattern.");

        var existing = await db.PatternOrders
            .FirstOrDefaultAsync(o => o.ListingId == listing.Id && o.BuyerUserId == buyerUserId, ct);

        if (existing is not null)
        {
            return new DemoPurchaseResponse(
                existing.Id,
                existing.Status,
                MapToMarketplaceItem(listing.Pattern, listing, false, true));
        }

        var feeRate = configuration.GetValue("Marketplace:PlatformFeeRate", 0.12m);
        var order = new PatternOrder
        {
            Id = Guid.NewGuid(),
            ListingId = listing.Id,
            BuyerUserId = buyerUserId,
            AmountUsd = listing.PriceUsd,
            PlatformFeeUsd = Math.Round(listing.PriceUsd * feeRate, 2),
            Status = "demo_paid",
            ProviderReference = $"demo_{Guid.NewGuid():N}"[..20],
            PurchasedAtUtc = DateTime.UtcNow,
        };

        listing.SalesCount += 1;
        db.PatternOrders.Add(order);
        await db.SaveChangesAsync(ct);

        return new DemoPurchaseResponse(
            order.Id,
            order.Status,
            MapToMarketplaceItem(listing.Pattern, listing, false, true));
    }

    // ---------------- VALIDATION & MAPPING ----------------

    private static ValidatedPattern ValidateAndBuild(SavePatternRequest req)
    {
        if (req.Width is < MinDimension or > MaxDimension || req.Height is < MinDimension or > MaxDimension)
            throw new PatternValidationException($"Grid dimensions must be between {MinDimension} and {MaxDimension}.");

        if (double.IsNaN(req.GaugeRatio) || double.IsInfinity(req.GaugeRatio) || req.GaugeRatio is < 0.4 or > 3.0)
            throw new PatternValidationException("Gauge ratio must be between 0.4 and 3.0.");

        var craftType = AllowedCraftTypes.TryGetValue(req.CraftType?.Trim() ?? "", out var ctVal) ? ctVal : "tapestry";
        var direction = AllowedDirections.TryGetValue(req.WorkingDirection?.Trim() ?? "", out var dirVal) ? dirVal : "flat";
        var visibility = AllowedVisibilities.TryGetValue(req.Visibility?.Trim() ?? "", out var visVal) ? visVal : "private";

        if (req.Palette is null || req.Palette.Count == 0 || req.Palette.Count > MaxPaletteColors)
            throw new PatternValidationException($"Palette must contain between 1 and {MaxPaletteColors} colors.");

        var palette = new List<PaletteColorJson>(req.Palette.Count);
        for (var i = 0; i < req.Palette.Count; i++)
        {
            var c = req.Palette[i];
            var hex = (c.Hex ?? "").Trim();
            if (!HexRegex().IsMatch(hex))
                throw new PatternValidationException($"Palette color #{i + 1} has an invalid hex code.");

            var name = (c.Name ?? $"Color {i + 1}").Trim();
            if (name.Length == 0) name = $"Color {i + 1}";
            if (name.Length > 40) name = name[..40];

            var sym = string.IsNullOrEmpty(c.Symbol) ? " " : c.Symbol[..Math.Min(2, c.Symbol.Length)];
            palette.Add(new PaletteColorJson
            {
                Index = i,
                Name = name,
                Hex = hex.ToUpperInvariant(),
                Symbol = sym,
            });
        }

        var expectedCells = req.Width * req.Height;
        if (req.ColorGrid is null || req.ColorGrid.Length != expectedCells)
            throw new PatternValidationException($"colorGrid length must equal width × height ({expectedCells}).");

        if (req.StitchGrid is null || req.StitchGrid.Length != expectedCells)
            throw new PatternValidationException($"stitchGrid length must equal width × height ({expectedCells}).");

        var maxC = palette.Count - 1;
        var maxS = InstructionFormatter.StitchCodes.Length - 1;
        for (var i = 0; i < expectedCells; i++)
        {
            if (req.ColorGrid[i] < 0 || req.ColorGrid[i] > maxC)
                throw new PatternValidationException("colorGrid contains an out-of-range palette index.");
            if (req.StitchGrid[i] < 0 || req.StitchGrid[i] > maxS)
                throw new PatternValidationException("stitchGrid contains an out-of-range stitch index.");
        }

        var title = (req.Title ?? "Untitled Pattern").Trim();
        if (title.Length == 0) title = "Untitled Pattern";
        if (title.Length > 120) title = title[..120];

        var desc = (req.Description ?? "").Trim();
        if (desc.Length > 2000) desc = desc[..2000];

        var doc = new PatternDocumentJson
        {
            SchemaVersion = 1,
            Palette = palette,
            Stitches = InstructionFormatter.StitchCodes.ToList(),
            ColorGrid = req.ColorGrid,
            StitchGrid = req.StitchGrid,
        };

        return new ValidatedPattern(title, desc, craftType, direction, visibility, req.Width, req.Height, Math.Round(req.GaugeRatio, 3), doc);
    }

    private static void ApplyMarketplaceListing(Pattern entity, MarketplaceListingDto mp, DateTime now)
    {
        var price = Math.Round(mp.PriceUsd, 2);
        if (price is < 0 or > 999.99m)
            throw new PatternValidationException("Marketplace price must be between $0.00 and $999.99 USD.");

        var category = string.IsNullOrWhiteSpace(mp.Category) ? "Home Decor" : mp.Category.Trim();
        if (category.Length > 64) category = category[..64];

        var skill = AllowedSkills.TryGetValue(mp.SkillLevel?.Trim() ?? "", out var sk) ? sk : "Beginner";
        var previewRows = Math.Clamp(mp.PreviewRows <= 0 ? 3 : mp.PreviewRows, 1, 10);
        var desc = (mp.Description ?? entity.Description).Trim();
        if (desc.Length > 2000) desc = desc[..2000];

        if (entity.Listing is null)
        {
            entity.Listing = new MarketplaceListing
            {
                Id = Guid.NewGuid(),
                PatternId = entity.Id,
                Rating = 5.0,
                SalesCount = 0,
                PublishedAtUtc = mp.Listed ? now : null,
            };
        }

        if (mp.Listed && entity.Listing.PublishedAtUtc is null)
            entity.Listing.PublishedAtUtc = now;

        entity.Listing.IsListed = mp.Listed;
        entity.Listing.PriceUsd = price;
        entity.Listing.Category = category;
        entity.Listing.SkillLevel = skill;
        entity.Listing.PreviewRows = previewRows;
        entity.Listing.Description = desc;
        entity.Listing.UpdatedAtUtc = now;

        if (mp.Listed)
            entity.Visibility = "public";
    }

    private static PatternDocumentJson DeserializeDoc(Pattern entity)
    {
        try
        {
            return JsonSerializer.Deserialize<PatternDocumentJson>(entity.PatternDataJson, JsonOpts)
                   ?? new PatternDocumentJson();
        }
        catch
        {
            return new PatternDocumentJson();
        }
    }

    private static PatternDocumentDto MapToDto(Pattern entity)
    {
        var doc = DeserializeDoc(entity);
        MarketplaceListingDto? mp = entity.Listing is null
            ? null
            : new MarketplaceListingDto(
                entity.Listing.IsListed,
                entity.Listing.PriceUsd,
                entity.Listing.Category,
                entity.Listing.SkillLevel,
                entity.Listing.PreviewRows,
                entity.Listing.Description,
                entity.Listing.Rating,
                entity.Listing.SalesCount);

        return new PatternDocumentDto(
            entity.SchemaVersion,
            entity.Id.ToString("D"),
            entity.Title,
            entity.Description,
            entity.CraftType,
            entity.WorkingDirection,
            entity.Width,
            entity.Height,
            entity.GaugeRatio,
            doc.Palette.Select(ToPaletteDto).ToList(),
            InstructionFormatter.StitchCodes.ToList(),
            doc.ColorGrid,
            doc.StitchGrid,
            entity.Visibility,
            entity.ShareToken,
            GetDisplayName(entity.User),
            mp,
            entity.ConcurrencyStamp,
            entity.UpdatedAtUtc
        );
    }

    private static MarketplaceItemDto MapToMarketplaceItem(Pattern entity, MarketplaceListing listing, bool isMine, bool isPurchased)
    {
        var doc = DeserializeDoc(entity);
        var hasFullAccess = isMine || isPurchased || listing.PriceUsd <= 0;
        var teaser = InstructionFormatter.BuildTeaserRows(entity.Width, entity.Height, entity.WorkingDirection, doc, listing.PreviewRows);
        var (yarnSummary, totalYards) = InstructionFormatter.ComputeYarnSummary(entity.Width, entity.Height, doc);
        var previewSvg = ChartPreviewSvgGenerator.BuildDataUrl(entity.Width, entity.Height, entity.GaugeRatio, doc, watermark: !hasFullAccess);

        return new MarketplaceItemDto(
            entity.Id.ToString("D"),
            listing.Id.ToString("D"),
            entity.Title,
            GetDisplayName(entity.User),
            GetHandle(entity.User),
            listing.Rating,
            listing.SalesCount,
            isMine,
            isPurchased,
            hasFullAccess,
            entity.CraftType,
            entity.WorkingDirection,
            entity.Width,
            entity.Height,
            entity.GaugeRatio,
            doc.Palette.Select(ToPaletteDto).ToList(),
            InstructionFormatter.StitchCodes.ToList(),
            hasFullAccess ? doc.ColorGrid : Array.Empty<int>(),
            hasFullAccess ? doc.StitchGrid : Array.Empty<int>(),
            previewSvg,
            teaser,
            yarnSummary,
            totalYards,
            new MarketplaceListingDto(
                listing.IsListed,
                listing.PriceUsd,
                listing.Category,
                listing.SkillLevel,
                listing.PreviewRows,
                listing.Description,
                listing.Rating,
                listing.SalesCount),
            entity.UpdatedAtUtc
        );
    }

    private static PaletteColorDto ToPaletteDto(PaletteColorJson c, int i)
        => new(i, c.Name, c.Hex, c.Symbol);

    private static string GetDisplayName(ApplicationUser? u)
        => string.IsNullOrWhiteSpace(u?.DisplayName) ? (u?.Email?.Split('@')[0] ?? "Designer") : u.DisplayName;

    private static string GetHandle(ApplicationUser? u)
        => string.IsNullOrWhiteSpace(u?.Handle) ? "@designer" : u.Handle;

    private sealed record ValidatedPattern(
        string Title,
        string Description,
        string CraftType,
        string WorkingDirection,
        string Visibility,
        int Width,
        int Height,
        double GaugeRatio,
        PatternDocumentJson Doc);
}
