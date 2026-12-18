using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;
using Loopcraft.Web.Data;
using Loopcraft.Web.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Loopcraft.Web.Pages.Account;

public sealed partial class RegisterModel(
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager,
    ApplicationDbContext db) : PageModel
{
    [BindProperty]
    public InputModel Input { get; set; } = new();

    [BindProperty(SupportsGet = true)]
    public string? ReturnUrl { get; set; }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlnum();

    public sealed class InputModel
    {
        [Required, StringLength(80, MinimumLength = 2)]
        public string DisplayName { get; set; } = string.Empty;

        [Required, EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required, StringLength(100, MinimumLength = 8), DataType(DataType.Password)]
        public string Password { get; set; } = string.Empty;

        [Required, DataType(DataType.Password), Compare(nameof(Password), ErrorMessage = "Passwords do not match.")]
        public string ConfirmPassword { get; set; } = string.Empty;
    }

    public void OnGet() { }

    public async Task<IActionResult> OnPostAsync()
    {
        if (!ModelState.IsValid)
            return Page();

        var email = Input.Email.Trim();
        var displayName = Input.DisplayName.Trim();
        var slug = NonAlnum().Replace(displayName.ToLowerInvariant(), "");
        if (string.IsNullOrEmpty(slug)) slug = "maker";
        if (slug.Length > 24) slug = slug[..24];

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            DisplayName = displayName,
            Handle = $"@{slug}",
            CreatedAtUtc = DateTime.UtcNow,
        };

        var result = await userManager.CreateAsync(user, Input.Password);
        if (!result.Succeeded)
        {
            foreach (var err in result.Errors)
                ModelState.AddModelError(string.Empty, err.Description);
            return Page();
        }

        await DbSeeder.CreateWelcomePatternAsync(db, user.Id);
        await signInManager.SignInAsync(user, isPersistent: true);
        return LocalRedirect(!string.IsNullOrWhiteSpace(ReturnUrl) && Url.IsLocalUrl(ReturnUrl) ? ReturnUrl : "/Designer");
    }
}
