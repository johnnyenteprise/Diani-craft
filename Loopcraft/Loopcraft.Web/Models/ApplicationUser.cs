using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;

namespace Loopcraft.Web.Models;

/// <summary>
/// Application user extending ASP.NET Core IdentityUser (stored in AspNetUsers).
/// </summary>
public sealed class ApplicationUser : IdentityUser
{
    [MaxLength(80)]
    public string DisplayName { get; set; } = string.Empty;

    [MaxLength(40)]
    public string Handle { get; set; } = string.Empty;

    public bool IsDemoAccount { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Pattern> Patterns { get; set; } = new List<Pattern>();
}
