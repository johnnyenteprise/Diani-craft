using System.Security.Claims;
using Loopcraft.Web.Services;

namespace Loopcraft.Web.Endpoints;

public static class MarketplaceEndpoints
{
    public static IEndpointRouteBuilder MapMarketplaceEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/marketplace")
            .WithTags("Marketplace");

        // GET /api/marketplace?category=...&search=...
        group.MapGet("/", async (
            string? category,
            string? search,
            ClaimsPrincipal user,
            IPatternService service,
            CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
            var items = await service.ListMarketplaceAsync(userId, category, search, ct);
            return Results.Ok(items);
        }).AllowAnonymous();

        // GET /api/marketplace/{patternId}
        group.MapGet("/{patternId:guid}", async (
            Guid patternId,
            ClaimsPrincipal user,
            IPatternService service,
            CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier);
            var item = await service.GetMarketplaceItemAsync(userId, patternId, ct);
            return item is null ? Results.NotFound(new { error = "Listing not found." }) : Results.Ok(item);
        }).AllowAnonymous();

        // POST /api/marketplace/{patternId}/demo-purchase
        // Phase 2 stub: replace with Stripe Connect / Paystack checkout session + signed webhook.
        group.MapPost("/{patternId:guid}/demo-purchase", async (
            Guid patternId,
            ClaimsPrincipal user,
            IConfiguration config,
            IPatternService service,
            CancellationToken ct) =>
        {
            if (!config.GetValue<bool>("Marketplace:EnableDemoCheckout"))
            {
                return Results.StatusCode(StatusCodes.Status501NotImplemented);
            }

            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            try
            {
                var result = await service.DemoPurchaseAsync(userId, patternId, ct);
                return result is null ? Results.NotFound(new { error = "Listing not found." }) : Results.Ok(result);
            }
            catch (PatternValidationException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        }).RequireAuthorization()
          .AddEndpointFilter<ValidateAntiforgeryFilter>()
          .DisableAntiforgery();

        return app;
    }
}
