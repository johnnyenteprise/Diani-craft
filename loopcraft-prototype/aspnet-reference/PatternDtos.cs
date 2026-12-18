// Reference ASP.NET Core DTOs & EF Core Entity matching the exact JSON payload produced by js/instructions.js
// Drop into CrochetApp/Models/ and expose PUT /api/patterns/{id} to replace localStorage in js/api.js.

using System.ComponentModel.DataAnnotations;
using System.Text.Json;

namespace CrochetApp.Models;

public sealed class PatternEntity
{
    public Guid PatternId { get; set; }
    public string UserId { get; set; } = default!; // FK -> AspNetUsers.Id (ASP.NET Core Identity)

    [MaxLength(160)]
    public string Title { get; set; } = default!;

    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(32)]
    public string CraftType { get; set; } = "tapestry";

    [MaxLength(16)]
    public string WorkingDirection { get; set; } = "flat";

    public int Width { get; set; }
    public int Height { get; set; }
    public double GaugeRatio { get; set; } = 1.0;

    /// <summary>
    /// Stores the compact palette-indexed PatternDocumentDto as JSON (SQL Server nvarchar(max) or json).
    /// Avoids storing thousands of individual cell rows.
    /// </summary>
    public string PatternDataJson { get; set; } = "{}";

    [MaxLength(512)]
    public string? PreviewImageUrl { get; set; } // Store PNG in Blob Storage / wwwroot, not SQL varbinary

    [MaxLength(16)]
    public string Visibility { get; set; } = "private"; // private | unlisted | public

    [MaxLength(64)]
    public string? ShareToken { get; set; }

    // Phase 2 Marketplace fields (or extract into separate MarketplaceListings table)
    public bool IsListed { get; set; }
    public decimal? PriceUsd { get; set; }

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    [Timestamp]
    public byte[] RowVersion { get; set; } = Array.Empty<byte>(); // Optimistic concurrency
}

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
    string? Description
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
    int[] ColorGrid,   // length == Width * Height, row-major top-to-bottom, palette indices
    int[] StitchGrid,  // length == Width * Height, row-major top-to-bottom, stitch indices
    string Visibility,
    string? ShareToken,
    MarketplaceListingDto? Marketplace,
    DateTime UpdatedAt
);
