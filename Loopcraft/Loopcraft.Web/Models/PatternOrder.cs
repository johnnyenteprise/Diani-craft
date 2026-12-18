using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Loopcraft.Web.Models;

/// <summary>
/// Completed or pending purchase granting a buyer access to a paid marketplace pattern.
/// Ready to wire to Stripe Connect / Paystack webhooks in Phase 2.
/// </summary>
public sealed class PatternOrder
{
    public Guid Id { get; set; }

    public Guid ListingId { get; set; }
    public MarketplaceListing Listing { get; set; } = default!;

    [Required]
    [MaxLength(450)]
    public string BuyerUserId { get; set; } = default!;

    public ApplicationUser Buyer { get; set; } = default!;

    [Column(TypeName = "decimal(10,2)")]
    public decimal AmountUsd { get; set; }

    [Column(TypeName = "decimal(10,2)")]
    public decimal PlatformFeeUsd { get; set; }

    /// <summary>demo_paid | pending | paid | refunded</summary>
    [Required]
    [MaxLength(24)]
    public string Status { get; set; } = "demo_paid";

    [MaxLength(128)]
    public string? ProviderReference { get; set; }

    public DateTime PurchasedAtUtc { get; set; } = DateTime.UtcNow;
}
