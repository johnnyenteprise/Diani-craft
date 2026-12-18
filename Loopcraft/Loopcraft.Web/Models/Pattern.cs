using System.ComponentModel.DataAnnotations;

namespace Loopcraft.Web.Models;

/// <summary>
/// Core persisted crochet pattern. The interactive grid lives inside PatternDataJson as
/// compact palette-indexed integer arrays rather than one SQL row per cell.
/// </summary>
public sealed class Pattern
{
    public Guid Id { get; set; }

    [Required]
    [MaxLength(450)]
    public string UserId { get; set; } = default!;

    public ApplicationUser User { get; set; } = default!;

    public int SchemaVersion { get; set; } = 1;

    [Required]
    [MaxLength(120)]
    public string Title { get; set; } = "Untitled Pattern";

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    /// <summary>tapestry | standard | filet | mosaic | c2c</summary>
    [Required]
    [MaxLength(32)]
    public string CraftType { get; set; } = "tapestry";

    /// <summary>flat | round</summary>
    [Required]
    [MaxLength(16)]
    public string WorkingDirection { get; set; } = "flat";

    public int Width { get; set; }
    public int Height { get; set; }
    public double GaugeRatio { get; set; } = 1.0;

    /// <summary>
    /// Serialized <see cref="PatternDocumentJson"/> (nvarchar(max) in SQL Server, TEXT in SQLite).
    /// </summary>
    [Required]
    public string PatternDataJson { get; set; } = "{}";

    /// <summary>private | unlisted | public</summary>
    [Required]
    [MaxLength(16)]
    public string Visibility { get; set; } = "private";

    /// <summary>Cryptographically random URL-safe token mapped to /p/{token}.</summary>
    [Required]
    [MaxLength(48)]
    public string ShareToken { get; set; } = string.Empty;

    /// <summary>Optional external/blob preview image URL for production thumbnails.</summary>
    [MaxLength(512)]
    public string? PreviewImageUrl { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Optimistic concurrency stamp updated on every save (works consistently on SQL Server & SQLite).
    /// </summary>
    [ConcurrencyCheck]
    [MaxLength(64)]
    public string ConcurrencyStamp { get; set; } = Guid.NewGuid().ToString("N");

    public MarketplaceListing? Listing { get; set; }
}
