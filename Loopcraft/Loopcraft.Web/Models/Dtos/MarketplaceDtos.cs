namespace Loopcraft.Web.Models.Dtos;

public sealed record TeaserRowDto(
    int RowNum,
    string Label,
    string Side,
    string Arrow,
    string Text
);

public sealed record YarnSummaryDto(
    string Name,
    string Hex,
    string Symbol,
    int Count,
    double Yards
);

/// <summary>
/// Marketplace listing item returned by GET /api/marketplace.
/// For paid listings the caller does not own or hasn't purchased, ColorGrid and StitchGrid
/// are omitted server-side; PreviewSvgDataUrl and PreviewTeaserRows are returned instead.
/// </summary>
public sealed record MarketplaceItemDto(
    string Id,
    string ListingId,
    string Title,
    string Author,
    string AuthorHandle,
    double Rating,
    int SalesCount,
    bool IsMine,
    bool IsPurchased,
    bool HasFullAccess,
    string CraftType,
    string WorkingDirection,
    int Width,
    int Height,
    double GaugeRatio,
    List<PaletteColorDto> Palette,
    List<string> Stitches,
    int[] ColorGrid,
    int[] StitchGrid,
    string PreviewSvgDataUrl,
    List<TeaserRowDto> PreviewTeaserRows,
    List<YarnSummaryDto> YarnSummary,
    double TotalYards,
    MarketplaceListingDto Marketplace,
    DateTime UpdatedAt
);

public sealed record DemoPurchaseResponse(
    Guid OrderId,
    string Status,
    MarketplaceItemDto Listing
);

public sealed record PublicSharePatternDto(
    string Title,
    string Description,
    string Author,
    string AuthorHandle,
    string CraftType,
    string WorkingDirection,
    int Width,
    int Height,
    double GaugeRatio,
    List<PaletteColorDto> Palette,
    List<string> Stitches,
    int[] ColorGrid,
    int[] StitchGrid,
    string ShareToken,
    DateTime UpdatedAt
);
