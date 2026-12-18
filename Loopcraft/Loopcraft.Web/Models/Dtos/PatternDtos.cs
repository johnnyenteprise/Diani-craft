namespace Loopcraft.Web.Models.Dtos;

/// <summary>
/// Matches the exact JSON contract emitted by wwwroot/js/instructions.js `toApiPayload()`.
/// </summary>
public sealed record PaletteColorDto(
    int Index,
    string Name,
    string Hex,
    string Symbol
);

public sealed record MarketplaceListingDto(
    bool Listed,
    decimal PriceUsd,
    string Category,
    string SkillLevel,
    int PreviewRows,
    string? Description,
    double? Rating = null,
    int? SalesCount = null
);

public sealed record PatternDocumentDto(
    int SchemaVersion,
    string Id,
    string Title,
    string Description,
    string CraftType,
    string WorkingDirection,
    int Width,
    int Height,
    double GaugeRatio,
    List<PaletteColorDto> Palette,
    List<string> Stitches,
    int[] ColorGrid,
    int[] StitchGrid,
    string Visibility,
    string ShareToken,
    string Author,
    MarketplaceListingDto? Marketplace,
    string ConcurrencyStamp,
    DateTime UpdatedAt
);

/// <summary>
/// Request payload for POST /api/patterns and PUT /api/patterns/{id}.
/// </summary>
public sealed class SavePatternRequest
{
    public int SchemaVersion { get; set; } = 1;
    public string? Id { get; set; }
    public string Title { get; set; } = "Untitled Pattern";
    public string? Description { get; set; }
    public string CraftType { get; set; } = "tapestry";
    public string WorkingDirection { get; set; } = "flat";
    public int Width { get; set; }
    public int Height { get; set; }
    public double GaugeRatio { get; set; } = 1.0;
    public List<PaletteColorDto> Palette { get; set; } = new();
    public List<string>? Stitches { get; set; }
    public int[] ColorGrid { get; set; } = Array.Empty<int>();
    public int[] StitchGrid { get; set; } = Array.Empty<int>();
    public string Visibility { get; set; } = "private";
    public string? ShareToken { get; set; }
    public MarketplaceListingDto? Marketplace { get; set; }
    public string? ConcurrencyStamp { get; set; }
}
