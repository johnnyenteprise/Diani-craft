using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Loopcraft.Web.Services;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Loopcraft.Web.Pages.Patterns;

public sealed class ShareModel(IPatternService patternService) : PageModel
{
    private static readonly JsonSerializerOptions SafeJsonOpts = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.Default, // Escapes <, >, & safely for embedding inside <script type="application/json">
    };

    public SharedPatternLookupResult? Lookup { get; private set; }
    public string PatternJson { get; private set; } = "{}";

    public async Task OnGetAsync(string token, CancellationToken ct)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        Lookup = await patternService.GetSharedPatternAsync(token, userId, ct);

        if (Lookup is null)
        {
            Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        if (!Lookup.IsPaidLocked && Lookup.Pattern is not null)
        {
            PatternJson = JsonSerializer.Serialize(Lookup.Pattern, SafeJsonOpts);
        }
    }
}
