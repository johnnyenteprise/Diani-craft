using System.ComponentModel.DataAnnotations;
using Loopcraft.Web.Data;
using Loopcraft.Web.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace Loopcraft.Web.Pages.Account;

public sealed class LoginModel(
    SignInManager<ApplicationUser> signInManager,
    IConfiguration configuration) : PageModel
{
    [BindProperty]
    public InputModel Input { get; set; } = new();

    [BindProperty(SupportsGet = true)]
    public string? ReturnUrl { get; set; }

    public bool ShowDemoHint => configuration.GetValue<bool>("Database:SeedDemoData");
    public string DemoEmail => DbSeeder.DemoEmail;
    public string DemoPassword => DbSeeder.DemoPassword;

    public sealed class InputModel
    {
        [Required, EmailAddress]
        public string Email { get; set; } = string.Empty;

        [Required, DataType(DataType.Password)]
        public string Password { get; set; } = string.Empty;

        public bool RememberMe { get; set; } = true;
    }

    public void OnGet() { }

    public async Task<IActionResult> OnPostAsync()
    {
        if (!ModelState.IsValid)
            return Page();

        var result = await signInManager.PasswordSignInAsync(
            Input.Email.Trim(),
            Input.Password,
            Input.RememberMe,
            lockoutOnFailure: false);

        if (result.Succeeded)
            return LocalRedirect(SafeReturnUrl(ReturnUrl));

        ModelState.AddModelError(string.Empty, "Invalid email or password.");
        return Page();
    }

    public async Task<IActionResult> OnPostDemoAsync()
    {
        if (!ShowDemoHint)
            return NotFound();

        var result = await signInManager.PasswordSignInAsync(
            DbSeeder.DemoEmail,
            DbSeeder.DemoPassword,
            isPersistent: true,
            lockoutOnFailure: false);

        if (result.Succeeded)
            return LocalRedirect(SafeReturnUrl(ReturnUrl));

        ModelState.AddModelError(string.Empty, "Demo account is not seeded.");
        return Page();
    }

    private string SafeReturnUrl(string? url)
        => !string.IsNullOrWhiteSpace(url) && Url.IsLocalUrl(url) ? url : "/Designer";
}
