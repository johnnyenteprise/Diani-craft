using System.Security.Claims;
using Loopcraft.Web.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Loopcraft.Web.Pages.Designer;

[Authorize]
public sealed class IndexModel(UserManager<ApplicationUser> userManager) : PageModel
{
    public string DisplayName { get; private set; } = "Studio Creator";
    public string Handle { get; private set; } = "@creator";
    public string Initials { get; private set; } = "SC";
    public bool DemoCheckoutEnabled { get; private set; }

    public async Task OnGetAsync([Microsoft.AspNetCore.Mvc.FromServices] IConfiguration config)
    {
        DemoCheckoutEnabled = config.GetValue<bool>("Marketplace:EnableDemoCheckout");
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = userId is null ? null : await userManager.FindByIdAsync(userId);
        if (user is not null)
        {
            DisplayName = string.IsNullOrWhiteSpace(user.DisplayName) ? (user.Email ?? "Creator") : user.DisplayName;
            Handle = string.IsNullOrWhiteSpace(user.Handle) ? "@creator" : user.Handle;
        }

        var parts = DisplayName.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        Initials = parts.Length >= 2
            ? $"{char.ToUpperInvariant(parts[0][0])}{char.ToUpperInvariant(parts[1][0])}"
            : DisplayName[..Math.Min(2, DisplayName.Length)].ToUpperInvariant();
    }
}
