using Microsoft.AspNetCore.Antiforgery;

namespace Loopcraft.Web.Endpoints;

/// <summary>
/// Validates the X-CSRF-TOKEN antiforgery header on cookie-authenticated JSON API mutations.
/// </summary>
public sealed class ValidateAntiforgeryFilter(IAntiforgery antiforgery) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        try
        {
            await antiforgery.ValidateRequestAsync(context.HttpContext);
        }
        catch (AntiforgeryValidationException)
        {
            return Results.BadRequest(new { error = "Invalid or missing CSRF token. Refresh the page and try again." });
        }

        return await next(context);
    }
}
