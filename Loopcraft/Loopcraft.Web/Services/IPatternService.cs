using Loopcraft.Web.Models.Dtos;

namespace Loopcraft.Web.Services;

public interface IPatternService
{
    Task<List<PatternDocumentDto>> ListUserPatternsAsync(string userId, CancellationToken ct = default);
    Task<PatternDocumentDto?> GetUserPatternAsync(string userId, Guid patternId, CancellationToken ct = default);
    Task<PatternDocumentDto> CreatePatternAsync(string userId, SavePatternRequest request, CancellationToken ct = default);
    Task<PatternDocumentDto?> UpdatePatternAsync(string userId, Guid patternId, SavePatternRequest request, CancellationToken ct = default);
    Task<bool> DeletePatternAsync(string userId, Guid patternId, CancellationToken ct = default);
    Task<PatternDocumentDto?> DuplicatePatternAsync(string userId, Guid patternId, CancellationToken ct = default);

    Task<SharedPatternLookupResult?> GetSharedPatternAsync(string token, string? currentUserId, CancellationToken ct = default);

    Task<List<MarketplaceItemDto>> ListMarketplaceAsync(string? currentUserId, string? category, string? search, CancellationToken ct = default);
    Task<MarketplaceItemDto?> GetMarketplaceItemAsync(string? currentUserId, Guid patternId, CancellationToken ct = default);
    Task<DemoPurchaseResponse?> DemoPurchaseAsync(string buyerUserId, Guid patternId, CancellationToken ct = default);
}

public sealed record SharedPatternLookupResult(
    bool IsPaidLocked,
    PublicSharePatternDto? Pattern,
    MarketplaceItemDto? LockedListing
);
