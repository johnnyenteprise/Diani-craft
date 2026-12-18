using System.Security.Claims;
using Loopcraft.Web.Models.Dtos;
using Loopcraft.Web.Services;

namespace Loopcraft.Web.Endpoints;

public static class PatternEndpoints
{
    public static IEndpointRouteBuilder MapPatternEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/patterns")
            .RequireAuthorization()
            .WithTags("Patterns");

        // GET /api/patterns
        group.MapGet("/", async (ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var list = await service.ListUserPatternsAsync(userId, ct);
            return Results.Ok(list);
        });

        // GET /api/patterns/{id}
        group.MapGet("/{id:guid}", async (Guid id, ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var item = await service.GetUserPatternAsync(userId, id, ct);
            return item is null ? Results.NotFound(new { error = "Pattern not found." }) : Results.Ok(item);
        });

        // POST /api/patterns
        group.MapPost("/", async (SavePatternRequest request, ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            try
            {
                var created = await service.CreatePatternAsync(userId, request, ct);
                return Results.Created($"/api/patterns/{created.Id}", created);
            }
            catch (PatternValidationException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
        }).AddEndpointFilter<ValidateAntiforgeryFilter>()
          .DisableAntiforgery(); // Validated via ValidateAntiforgeryFilter header check for JSON payloads

        // PUT /api/patterns/{id}
        group.MapPut("/{id:guid}", async (Guid id, SavePatternRequest request, ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            try
            {
                var updated = await service.UpdatePatternAsync(userId, id, request, ct);
                return updated is null ? Results.NotFound(new { error = "Pattern not found." }) : Results.Ok(updated);
            }
            catch (PatternValidationException ex)
            {
                return Results.BadRequest(new { error = ex.Message });
            }
            catch (PatternConflictException ex)
            {
                return Results.Conflict(new { error = ex.Message });
            }
        }).AddEndpointFilter<ValidateAntiforgeryFilter>()
          .DisableAntiforgery();

        // POST /api/patterns/{id}/duplicate
        group.MapPost("/{id:guid}/duplicate", async (Guid id, ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var copy = await service.DuplicatePatternAsync(userId, id, ct);
            return copy is null ? Results.NotFound(new { error = "Pattern not found or not accessible." }) : Results.Created($"/api/patterns/{copy.Id}", copy);
        }).AddEndpointFilter<ValidateAntiforgeryFilter>()
          .DisableAntiforgery();

        // DELETE /api/patterns/{id}
        group.MapDelete("/{id:guid}", async (Guid id, ClaimsPrincipal user, IPatternService service, CancellationToken ct) =>
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var deleted = await service.DeletePatternAsync(userId, id, ct);
            return deleted ? Results.NoContent() : Results.NotFound(new { error = "Pattern not found." });
        }).AddEndpointFilter<ValidateAntiforgeryFilter>()
          .DisableAntiforgery();

        return app;
    }
}
