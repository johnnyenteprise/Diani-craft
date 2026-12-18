using Loopcraft.Web.Models;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Loopcraft.Web.Data;

public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<ApplicationUser>(options)
{
    public DbSet<Pattern> Patterns => Set<Pattern>();
    public DbSet<MarketplaceListing> MarketplaceListings => Set<MarketplaceListing>();
    public DbSet<PatternOrder> PatternOrders => Set<PatternOrder>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(entity =>
        {
            entity.Property(u => u.DisplayName).HasMaxLength(80);
            entity.Property(u => u.Handle).HasMaxLength(40);
            entity.HasIndex(u => u.Handle);
        });

        builder.Entity<Pattern>(entity =>
        {
            entity.HasKey(p => p.Id);
            entity.Property(p => p.Title).IsRequired().HasMaxLength(120);
            entity.Property(p => p.Description).HasMaxLength(2000);
            entity.Property(p => p.CraftType).IsRequired().HasMaxLength(32);
            entity.Property(p => p.WorkingDirection).IsRequired().HasMaxLength(16);
            entity.Property(p => p.Visibility).IsRequired().HasMaxLength(16);
            entity.Property(p => p.ShareToken).IsRequired().HasMaxLength(48);
            entity.Property(p => p.ConcurrencyStamp).IsConcurrencyToken().HasMaxLength(64);

            // Store compact JSON document in nvarchar(max) (SQL Server) / TEXT (SQLite)
            if (Database.IsSqlServer())
            {
                entity.Property(p => p.PatternDataJson).HasColumnType("nvarchar(max)");
            }

            entity.HasIndex(p => p.UserId);
            entity.HasIndex(p => p.ShareToken).IsUnique();
            entity.HasIndex(p => new { p.UserId, p.UpdatedAtUtc });

            entity.HasOne(p => p.User)
                .WithMany(u => u.Patterns)
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<MarketplaceListing>(entity =>
        {
            entity.HasKey(l => l.Id);
            entity.Property(l => l.PriceUsd).HasPrecision(10, 2);
            entity.Property(l => l.Category).HasMaxLength(64);
            entity.Property(l => l.SkillLevel).HasMaxLength(32);
            entity.Property(l => l.Description).HasMaxLength(2000);

            entity.HasIndex(l => l.PatternId).IsUnique();
            entity.HasIndex(l => new { l.IsListed, l.Category });

            entity.HasOne(l => l.Pattern)
                .WithOne(p => p.Listing)
                .HasForeignKey<MarketplaceListing>(l => l.PatternId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<PatternOrder>(entity =>
        {
            entity.HasKey(o => o.Id);
            entity.Property(o => o.AmountUsd).HasPrecision(10, 2);
            entity.Property(o => o.PlatformFeeUsd).HasPrecision(10, 2);
            entity.Property(o => o.Status).IsRequired().HasMaxLength(24);

            entity.HasIndex(o => new { o.BuyerUserId, o.ListingId }).IsUnique();

            // Cascade from Listing for dev convenience; switch to soft-delete + Restrict before live payments.
            entity.HasOne(o => o.Listing)
                .WithMany(l => l.Orders)
                .HasForeignKey(o => o.ListingId)
                .OnDelete(DeleteBehavior.Cascade);

            // NoAction prevents SQL Server "multiple cascade paths" from AspNetUsers -> Patterns -> Orders.
            entity.HasOne(o => o.Buyer)
                .WithMany()
                .HasForeignKey(o => o.BuyerUserId)
                .OnDelete(DeleteBehavior.NoAction);
        });
    }
}
