using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Loopcraft.Web.Models;

/// <summary>
/// Optional 1:1 marketplace listing attached to a Pattern (Phase 2 commerce layer).
/// </summary>
public sealed class MarketplaceListing
{
    public Guid Id { get; set; }

    public Guid PatternId { get; set; }
    public Pattern Pattern { get; set; } = default!;

    public bool IsListed { get; set; }

    [Column(TypeName = "decimal(10,2)")]
    public decimal PriceUsd { get; set; }

    [MaxLength(64)]
    public string Category { get; set; } = "Home Decor";

    [MaxLength(32)]
    public string SkillLevel { get; set; } = "Beginner";

    public int PreviewRows { get; set; } = 3;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    public double Rating { get; set; } = 5.0;
    public int SalesCount { get; set; }

    public DateTime? PublishedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<PatternOrder> Orders { get; set; } = new List<PatternOrder>();
}
